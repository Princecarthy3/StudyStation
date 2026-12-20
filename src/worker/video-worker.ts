import {
  createFilebaseStoragePath,
  deleteFilebaseObject,
  FILEBASE_BUCKET,
  getFilebaseClient,
} from "@/lib/filebase";
import { createR2StoragePath, deleteR2Object, uploadR2Object } from "@/lib/r2";
import { getVideoStorageProvider } from "@/lib/video-storage-provider";
import { claimQueuedVideoJob, finalizeVideoArtifacts, markVideoJobFailed } from "@/lib/video-worker-finalization";
import "dotenv/config";
import dotenv from "dotenv";
import fs from "fs/promises";
import http from "http";
import os from "os";
import path from "path";
import crypto from "crypto";
import { execFile } from "child_process";
import { promisify } from "util";
import { existsSync } from "fs";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { Upload } from "@aws-sdk/lib-storage";
import { createReadStream } from "fs";
import { bundle } from "@remotion/bundler";
import { ensureBrowser, renderMedia, renderStill, selectComposition } from "@remotion/renderer";
import {
  computeStoryboardTimeline,
  normalizeVideoStoryboard,
  type VideoStoryboard,
} from "@/lib/video-storyboard";
import { getVideoTtsConfig, synthesizeBatchSceneNarrations } from "@/lib/video-tts";

// Load .env.local if present (Next.js convention) without overriding existing process.env
const envLocalPath = path.resolve(process.cwd(), ".env.local");
if (existsSync(envLocalPath)) {
  dotenv.config({ path: envLocalPath, override: false });
}

const VIDEO_BUCKET = "video-studio";
const WORKER_ID = process.env.VIDEO_WORKER_ID?.trim() || `remotion-worker-${os.hostname()}-${process.pid}`;
const POLL_INTERVAL_MS = 1500;
const MAX_CONCURRENT_JOBS = Math.max(1, Number(process.env.VIDEO_WORKER_CONCURRENCY || "3"));
const MAX_RELAY_VIDEOS_PER_USER = 3;
const execFileAsync = promisify(execFile);

function findFfmpegExecutable(): string | undefined {
  const envFfmpeg = process.env.FFMPEG_PATH?.trim();
  if (envFfmpeg && existsSync(envFfmpeg)) return envFfmpeg;

  const platformDir =
    process.platform === "win32"
      ? "@remotion/compositor-win32-x64-msvc"
      : process.platform === "darwin"
        ? process.arch === "arm64"
          ? "@remotion/compositor-darwin-arm64"
          : "@remotion/compositor-darwin-x64"
        : process.arch === "arm64"
          ? "@remotion/compositor-linux-arm64-musl"
          : "@remotion/compositor-linux-x64-musl";

  const binName = process.platform === "win32" ? "ffmpeg.exe" : "ffmpeg";
  const bundled = path.resolve(process.cwd(), "node_modules", platformDir, binName);
  if (existsSync(bundled)) return bundled;
  return "ffmpeg";
}

async function normalizeMp4ForMobile(mp4Path: string, hasAudio: boolean): Promise<void> {
  const ffmpegBin = findFfmpegExecutable();
  if (!ffmpegBin) return;

  const tempFastPath = `${mp4Path}.faststart.mp4`;
  const args = hasAudio
    ? [
      "-y",
      "-i",
      mp4Path,
      "-c:v",
      "copy",
      "-c:a",
      "aac",
      "-b:a",
      "128k",
      "-ac",
      "2",
      "-ar",
      "44100",
      "-movflags",
      "+faststart",
      tempFastPath,
    ]
    : ["-y", "-i", mp4Path, "-c", "copy", "-movflags", "+faststart", tempFastPath];

  try {
    await execFileAsync(ffmpegBin, args, { timeout: 60_000, windowsHide: true });
    const stat = await fs.stat(tempFastPath).catch(() => null);
    if (stat && stat.size > 10_000) {
      await fs.rename(tempFastPath, mp4Path);
    }
  } catch (err) {
    console.warn(
      `[VideoWorker] Mobile faststart remux skipped (${err instanceof Error ? err.message : String(err)})`
    );
  } finally {
    await fs.rm(tempFastPath, { force: true }).catch(() => undefined);
  }
}

type JobRecord = {
  id: string;
  user_id: string;
  title: string;
  selected_duration: "short" | "medium" | "detailed";
  storyboard: VideoStoryboard | null;
};

let cachedServeUrl: string | null = null;
let browserReady = false;
let resolvedBrowserExecutable: string | undefined = undefined;
let envWarmupPromise: Promise<{ serveUrl: string; browserExecutable?: string }> | null = null;

function detectSystemBrowserExecutable(): string | undefined {
  const configured = process.env.REMOTION_BROWSER_EXECUTABLE?.trim();
  if (configured && existsSync(configured)) {
    return configured;
  }

  const candidates =
    process.platform === "win32"
      ? [
        "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
        "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
        "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
        "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
      ]
      : process.platform === "darwin"
        ? [
          "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
          "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
        ]
        : [
          "/usr/bin/google-chrome",
          "/usr/bin/chromium",
          "/usr/bin/chromium-browser",
        ];

  return candidates.find((p) => existsSync(p));
}

async function ensureRenderingEnvironment(): Promise<{
  serveUrl: string;
  browserExecutable?: string;
}> {
  if (browserReady && cachedServeUrl) {
    return { serveUrl: cachedServeUrl, browserExecutable: resolvedBrowserExecutable };
  }

  if (envWarmupPromise) {
    return envWarmupPromise;
  }

  envWarmupPromise = (async () => {
    if (!browserReady) {
      const customExe = detectSystemBrowserExecutable();
      try {
        await ensureBrowser();
        browserReady = true;
      } catch (err) {
        if (customExe) {
          console.warn(
            `[VideoWorker] Remotion browser download unavailable (${err instanceof Error ? err.message : String(err)}); using system browser: ${customExe}`
          );
          resolvedBrowserExecutable = customExe;
          browserReady = true;
        } else {
          throw err;
        }
      }
      if (!resolvedBrowserExecutable && process.env.REMOTION_BROWSER_EXECUTABLE?.trim()) {
        resolvedBrowserExecutable = process.env.REMOTION_BROWSER_EXECUTABLE.trim();
      }
    }

    if (!cachedServeUrl) {
      const entryPoint = path.resolve(process.cwd(), "src", "remotion", "index.ts");
      console.log(`[VideoWorker] Bundling Remotion entry point: ${entryPoint}`);
      cachedServeUrl = await bundle({
        entryPoint,
        webpackOverride: (config) => ({
          ...config,
          cache: false,
          resolve: {
            ...config.resolve,
            alias: {
              ...(config.resolve?.alias ?? {}),
              "@": path.resolve(process.cwd(), "src"),
            },
          },
        }),
      });
      console.log(`[VideoWorker] Remotion bundle ready.`);
    }

    return { serveUrl: cachedServeUrl, browserExecutable: resolvedBrowserExecutable };
  })();

  try {
    return await envWarmupPromise;
  } finally {
    envWarmupPromise = null;
  }
}

function inspectSupabaseKeyRole(key: string): { role?: string; ref?: string } {
  const parts = key.split(".");
  if (parts.length !== 3) return {};
  try {
    const payload = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8")) as {
      role?: unknown;
      ref?: unknown;
    };
    return {
      role: typeof payload.role === "string" ? payload.role : undefined,
      ref: typeof payload.ref === "string" ? payload.ref : undefined,
    };
  } catch {
    return {};
  }
}

function getDirectSupabaseAdmin(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !key) return null;

  if (key.startsWith("sb_publishable_")) {
    throw new Error(
      "SUPABASE_SERVICE_ROLE_KEY is set to a publishable (client) key. Update it to the Supabase service_role or sb_secret_ key."
    );
  }
  const { role, ref } = inspectSupabaseKeyRole(key);
  if (role && role !== "service_role") {
    throw new Error(
      `SUPABASE_SERVICE_ROLE_KEY has JWT role "${role}" instead of "service_role". Update the Actions secret with the Supabase service_role key.`
    );
  }
  try {
    const hostRef = new URL(url).hostname.split(".")[0];
    if (ref && hostRef && ref !== hostRef && new URL(url).hostname.endsWith(".supabase.co")) {
      throw new Error(
        `SUPABASE_SERVICE_ROLE_KEY belongs to Supabase project "${ref}", but SUPABASE_URL points to "${hostRef}".`
      );
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes("SUPABASE_SERVICE_ROLE_KEY belongs")) {
      throw err;
    }
  }

  return createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

async function callWorkerApi<T>(payload: Record<string, unknown>): Promise<T> {
  const baseUrl = (process.env.APP_URL || process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000")
    .trim()
    .replace(/\/+$/, "");
  const secret = process.env.VIDEO_WORKER_SECRET?.trim() || "";
  const response = await fetch(`${baseUrl}/api/video-studio/worker`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-video-worker-secret": secret,
    },
    body: JSON.stringify({ ...payload, workerId: WORKER_ID }),
  });
  const data = (await response.json().catch(() => null)) as T & { error?: string };
  if (!response.ok) {
    throw new Error(data?.error || `Worker API HTTP ${response.status}`);
  }
  return data;
}

async function withRetry<T>(label: string, fn: () => Promise<T>, attempts = 3): Promise<T> {
  let lastErr: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      if (i < attempts - 1) {
        const delayMs = 1500 * (i + 1);
        console.warn(`[VideoWorker] ${label} attempt ${i + 1} failed (${err instanceof Error ? err.message : String(err)}), retrying in ${delayMs}ms...`);
        await new Promise((r) => setTimeout(r, delayMs));
      }
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error(String(lastErr));
}

class JobStoreAdapter {
  private admin: SupabaseClient | null;

  constructor() {
    this.admin = getDirectSupabaseAdmin();
    if (!this.admin && (!process.env.VIDEO_WORKER_SECRET || !(process.env.APP_URL || process.env.NEXT_PUBLIC_APP_URL))) {
      throw new Error(
        "Worker requires either (NEXT_PUBLIC_SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY) or (APP_URL + VIDEO_WORKER_SECRET)."
      );
    }
  }

  async claimNextJob(specificJobId?: string): Promise<JobRecord | null> {
    if (this.admin) {
      const claimed = await claimQueuedVideoJob<JobRecord>({
        findQueued: async () => {
          let query = this.admin!
          .from("video_generations")
          .select("id, user_id, title, selected_duration, storyboard")
          .eq("generation_status", "queued")
          .limit(1);
          if (specificJobId) query = query.eq("id", specificJobId);
          else query = query.order("created_at", { ascending: true });
          const { data, error } = await query.maybeSingle();
          if (error) throw new Error(error.message);
          return (data as JobRecord | null) ?? null;
        },
        claimIfQueued: async (jobId) => {
          const { data, error } = await this.admin!
            .from("video_generations")
            .update({
              generation_status: "preparing_scenes",
              render_progress: 30,
              worker_id: WORKER_ID,
              updated_at: new Date().toISOString(),
            })
            .eq("id", jobId)
            .eq("generation_status", "queued")
            .select("id, user_id, title, selected_duration, storyboard")
            .maybeSingle();
          if (error) throw new Error(error.message);
          return (data as JobRecord | null) ?? null;
        },
      });
      return claimed;
    }

    const res = await callWorkerApi<{ job: JobRecord | null }>({
      action: "claim",
      jobId: specificJobId,
    });
    return res.job;
  }

  async recoverStaleJobs(staleAfterMinutes = 8): Promise<number> {
    if (!this.admin) return 0;
    const cutoffIso = new Date(Date.now() - staleAfterMinutes * 60 * 1000).toISOString();
    const { data: staleRows } = await this.admin
      .from("video_generations")
      .select("id")
      .in("generation_status", ["preparing_scenes", "generating_narration", "rendering", "saving"])
      .lt("updated_at", cutoffIso)
      .limit(10);

    if (!staleRows?.length) return 0;
    const ids = staleRows.map((r) => r.id);
    await this.admin
      .from("video_generations")
      .update({
        generation_status: "queued",
        render_progress: 25,
        worker_id: null,
        error_message: null,
        updated_at: new Date().toISOString(),
      })
      .in("id", ids);
    console.warn(`[VideoWorker] Re-queued ${ids.length} stale interrupted job(s).`);
    return ids.length;
  }

  async updateProgress(
    jobId: string,
    patch: {
      status?: "preparing_scenes" | "generating_narration" | "rendering" | "saving";
      progress?: number;
      storyboard?: VideoStoryboard;
    }
  ): Promise<void> {
    if (this.admin) {
      const updateRow: Record<string, unknown> = {
        updated_at: new Date().toISOString(),
      };
      if (patch.status) updateRow.generation_status = patch.status;
      if (typeof patch.progress === "number") {
        updateRow.render_progress = Math.max(0, Math.min(99, Math.round(patch.progress)));
      }
      if (patch.storyboard) updateRow.storyboard = patch.storyboard;

      await this.admin.from("video_generations").update(updateRow).eq("id", jobId);
      return;
    }

    await callWorkerApi({
      action: "progress",
      jobId,
      status: patch.status,
      progress: patch.progress,
      storyboard: patch.storyboard as unknown as Record<string, unknown>,
    });
  }


  async uploadArtifactsAndComplete(params: {
    job: JobRecord;
    mp4Path: string;
    thumbPath: string;
    actualDurationSeconds: number;
    cleanStoryboard: VideoStoryboard;
    audioManifest: Record<string, unknown>;
  }): Promise<void> {
    const thumbBuffer = await fs.readFile(params.thumbPath);

    const storageMode = getVideoStorageProvider();

    // ---------------------------------------------------------
    // LOCAL CACHE MODE: Preserve existing local development flow
    // ---------------------------------------------------------
    if (this.admin && storageMode === "device-cache") {
      const safeUserId = params.job.user_id.replace(/[^a-zA-Z0-9_-]/g, "");
      const safeJobId = params.job.id.replace(/[^a-zA-Z0-9_-]/g, "");
      const cacheDir = path.join(
        os.tmpdir(),
        "studystation-video-cache",
        safeUserId
      );

      await fs.mkdir(cacheDir, { recursive: true });

      const cachedMp4Path = path.join(cacheDir, `${safeJobId}.mp4`);
      const cachedThumbPath = path.join(cacheDir, `${safeJobId}.png`);

      await Promise.all([
        fs.copyFile(params.mp4Path, cachedMp4Path),
        fs.copyFile(params.thumbPath, cachedThumbPath),
      ]);

      try {
        const entries = await fs.readdir(cacheDir);
        const mp4Files = entries.filter((f) => f.endsWith(".mp4"));

        if (mp4Files.length > 6) {
          const stats = await Promise.all(
            mp4Files.map(async (f) => ({
              f,
              mtime: (await fs.stat(path.join(cacheDir, f))).mtimeMs,
            }))
          );

          stats.sort((a, b) => b.mtime - a.mtime);

          for (const stale of stats.slice(6)) {
            const base = stale.f.replace(/\.mp4$/, "");

            await Promise.all([
              fs.rm(path.join(cacheDir, `${base}.mp4`), {
                force: true,
              }),
              fs.rm(path.join(cacheDir, `${base}.png`), {
                force: true,
              }),
            ]);
          }
        }
      } catch {
        // Non-fatal cleanup.
      }

      const { error: doneErr } = await this.admin
        .from("video_generations")
        .update({
          generation_status: "completed",
          render_progress: 100,
          actual_duration_seconds: params.actualDurationSeconds,
          storyboard: params.cleanStoryboard,
          audio_manifest: params.audioManifest,
          video_storage_path: `local-cache://${safeJobId}.mp4`,
          thumbnail_storage_path: `local-cache://${safeJobId}.png`,
          error_message: null,
          updated_at: new Date().toISOString(),
        })
        .eq("id", params.job.id);

      if (doneErr) {
        throw new Error(`Failed completing job: ${doneErr.message}`);
      }

      return;
    }

    // ---------------------------------------------------------
    // LEGACY SUPABASE MODE: Retain compatibility when explicitly
    // selected with VIDEO_STORAGE_MODE=supabase
    // ---------------------------------------------------------
    if (storageMode === "supabase") {
      const mp4Buffer = await fs.readFile(params.mp4Path);
      if (this.admin) {
        const { data: buckets } = await this.admin.storage.listBuckets();

        if (!buckets?.some((b) => b.name === VIDEO_BUCKET || b.id === VIDEO_BUCKET)) {
          await this.admin.storage.createBucket(VIDEO_BUCKET, {
            public: false,
            fileSizeLimit: 350 * 1024 * 1024,
          });
        }

        const videoPath = `${params.job.user_id}/videos/${params.job.id}.mp4`;
        const thumbnailPath = `${params.job.user_id}/thumbnails/${params.job.id}.png`;

        await withRetry("Supabase storage upload", async () => {
          const [videoResult, thumbResult] = await Promise.all([
            this.admin!.storage
              .from(VIDEO_BUCKET)
              .upload(videoPath, mp4Buffer, {
                contentType: "video/mp4",
                upsert: true,
              }),
            this.admin!.storage
              .from(VIDEO_BUCKET)
              .upload(thumbnailPath, thumbBuffer, {
                contentType: "image/png",
                upsert: true,
              }),
          ]);

          if (videoResult.error) {
            throw new Error(`Failed uploading MP4: ${videoResult.error.message}`);
          }

          if (thumbResult.error) {
            throw new Error(
              `Failed uploading thumbnail: ${thumbResult.error.message}`
            );
          }
        });

        const { error: doneErr } = await this.admin
          .from("video_generations")
          .update({
            generation_status: "completed",
            render_progress: 100,
            actual_duration_seconds: params.actualDurationSeconds,
            storyboard: params.cleanStoryboard,
            audio_manifest: params.audioManifest,
            video_storage_path: videoPath,
            thumbnail_storage_path: thumbnailPath,
            error_message: null,
            updated_at: new Date().toISOString(),
          })
          .eq("id", params.job.id);

        if (doneErr) {
          throw new Error(`Failed completing job: ${doneErr.message}`);
        }

        // Keep Supabase Storage usage bounded by keeping only the newest 3 MP4s per user
        try {
          const { data: userVideoObjects } = await this.admin.storage
            .from(VIDEO_BUCKET)
            .list(`${params.job.user_id}/videos`, {
              limit: 100,
              sortBy: { column: "created_at", order: "desc" },
            });
          const staleMp4Paths = (userVideoObjects ?? [])
            .filter((item) => item.name.endsWith(".mp4") && item.name !== `${params.job.id}.mp4`)
            .slice(Math.max(0, MAX_RELAY_VIDEOS_PER_USER - 1))
            .map((item) => `${params.job.user_id}/videos/${item.name}`);

          if (staleMp4Paths.length > 0) {
            await this.admin.storage.from(VIDEO_BUCKET).remove(staleMp4Paths);
          }
        } catch {
          /* non-fatal cleanup */
        }

        return;
      }

      // Legacy signed-URL relay mode.
      const urls = await callWorkerApi<{
        videoPath: string;
        videoUploadUrl: string;
        thumbPath: string;
        thumbUploadUrl: string;
      }>({
        action: "upload-urls",
        jobId: params.job.id,
      });

      await withRetry("Supabase signed URL upload", async () => {
        const [mp4Res, thumbRes] = await Promise.all([
          fetch(urls.videoUploadUrl, {
            method: "PUT",
            headers: { "Content-Type": "video/mp4" },
            body: mp4Buffer,
          }),
          fetch(urls.thumbUploadUrl, {
            method: "PUT",
            headers: { "Content-Type": "image/png" },
            body: thumbBuffer,
          }),
        ]);

        if (!mp4Res.ok) {
          throw new Error(`Failed uploading MP4 (${mp4Res.status})`);
        }

        if (!thumbRes.ok) {
          throw new Error(`Failed uploading thumbnail (${thumbRes.status})`);
        }
      });

      await callWorkerApi({
        action: "complete",
        jobId: params.job.id,
        actualDurationSeconds: params.actualDurationSeconds,
        storyboard: params.cleanStoryboard as unknown as Record<string, unknown>,
        audioManifest: params.audioManifest,
        videoStoragePath: urls.videoPath,
        thumbnailStoragePath: urls.thumbPath,
      });

      return;
    }

    // ---------------------------------------------------------
    // R2 is the default destination. Filebase remains selectable for existing deployments.
    // ---------------------------------------------------------
    const videoKey =
      `${params.job.user_id}/videos/${params.job.id}.mp4`;
    const objectStorageProvider = storageMode === "filebase" ? "filebase" : "r2";
    const videoStoragePath = objectStorageProvider === "r2"
      ? createR2StoragePath(videoKey)
      : createFilebaseStoragePath(videoKey);
    const cleanupVideoObject = () => objectStorageProvider === "r2"
      ? deleteR2Object(videoKey)
      : deleteFilebaseObject(videoKey);

    let thumbnailPath = `${params.job.user_id}/thumbnails/${params.job.id}.png`;
    await finalizeVideoArtifacts({
      uploadVideo: () => withRetry(`${objectStorageProvider.toUpperCase()} MP4 upload`, async () => {
        if (objectStorageProvider === "r2") {
          await uploadR2Object({ key: videoKey, body: createReadStream(params.mp4Path), contentType: "video/mp4" });
        } else {
          await new Upload({
            client: getFilebaseClient(),
            params: { Bucket: FILEBASE_BUCKET, Key: videoKey, Body: createReadStream(params.mp4Path), ContentType: "video/mp4" },
            partSize: 16 * 1024 * 1024,
            queueSize: 2,
            leavePartsOnError: false,
          }).done();
        }
      }),
      uploadThumbnail: async () => {
        if (this.admin) {
          const { data: buckets } = await this.admin.storage.listBuckets();
          if (!buckets?.some((b) => b.name === VIDEO_BUCKET || b.id === VIDEO_BUCKET)) {
            await this.admin.storage.createBucket(VIDEO_BUCKET, { public: false, fileSizeLimit: 350 * 1024 * 1024 });
          }
          await withRetry("Supabase thumbnail upload", async () => {
            const { error } = await this.admin!.storage.from(VIDEO_BUCKET).upload(thumbnailPath, thumbBuffer, {
              contentType: "image/png", upsert: true,
            });
            if (error) throw new Error(`Failed uploading thumbnail: ${error.message}`);
          });
          return;
        }

        const urls = await callWorkerApi<{ thumbPath: string; thumbUploadUrl: string }>({ action: "upload-urls", jobId: params.job.id });
        await withRetry("Supabase thumbnail signed URL upload", async () => {
          const thumbRes = await fetch(urls.thumbUploadUrl, {
            method: "PUT", headers: { "Content-Type": "image/png" }, body: thumbBuffer,
          });
          if (!thumbRes.ok) throw new Error(`Failed uploading thumbnail (${thumbRes.status})`);
        });
        thumbnailPath = urls.thumbPath;
      },
      markCompleted: async () => {
        if (this.admin) {
          const { error } = await this.admin.from("video_generations").update({
            generation_status: "completed",
            render_progress: 100,
            actual_duration_seconds: params.actualDurationSeconds,
            storyboard: params.cleanStoryboard,
            audio_manifest: params.audioManifest,
            video_storage_path: videoStoragePath,
            thumbnail_storage_path: thumbnailPath,
            error_message: null,
            updated_at: new Date().toISOString(),
          }).eq("id", params.job.id);
          if (error) throw new Error(`Failed completing job: ${error.message}`);
          return;
        }
        await callWorkerApi({
          action: "complete", jobId: params.job.id,
          actualDurationSeconds: params.actualDurationSeconds,
          storyboard: params.cleanStoryboard as unknown as Record<string, unknown>,
          audioManifest: params.audioManifest, videoStoragePath, thumbnailStoragePath: thumbnailPath,
        });
      },
      cleanupVideo: cleanupVideoObject,
    });

    console.log(
      `[VideoWorker] Uploaded MP4 to ${objectStorageProvider} and thumbnail to Supabase for job ${params.job.id}.`
    );
  }


  async markFailed(jobId: string, errorMessage: string): Promise<void> {
    if (this.admin) {
      await this.admin
        .from("video_generations")
        .update({
          generation_status: "failed",
          error_message: errorMessage.slice(0, 500),
          updated_at: new Date().toISOString(),
        })
        .eq("id", jobId);
      return;
    }
    await callWorkerApi({
      action: "fail",
      jobId,
      errorMessage,
    }).catch(() => undefined);
  }
}

async function startEphemeralAudioServer(
  audioMap: Map<string, { buffer: Buffer; mimeType: string }>
): Promise<{ baseUrl: string; close: () => Promise<void> }> {
  const server = http.createServer((req, res) => {
    const fileName = (req.url || "").replace(/^\/+/, "").split("?")[0];
    const entry = audioMap.get(fileName);
    if (!entry) {
      res.writeHead(404);
      res.end("Not found");
      return;
    }

    const { buffer, mimeType } = entry;
    const rangeHeader = req.headers.range;
    if (rangeHeader && rangeHeader.startsWith("bytes=")) {
      const [startStr, endStr] = rangeHeader.replace("bytes=", "").split("-");
      const start = Math.max(0, Number.parseInt(startStr, 10) || 0);
      const end = endStr ? Math.min(buffer.length - 1, Number.parseInt(endStr, 10)) : buffer.length - 1;
      const chunk = buffer.subarray(start, end + 1);
      res.writeHead(206, {
        "Content-Type": mimeType,
        "Content-Length": chunk.length,
        "Content-Range": `bytes ${start}-${end}/${buffer.length}`,
        "Accept-Ranges": "bytes",
        "Cache-Control": "no-store",
      });
      res.end(chunk);
      return;
    }

    res.writeHead(200, {
      "Content-Type": mimeType,
      "Content-Length": buffer.length,
      "Accept-Ranges": "bytes",
      "Cache-Control": "no-store",
    });
    res.end(buffer);
  });

  await new Promise<void>((resolve) => {
    server.listen(0, "127.0.0.1", () => resolve());
  });
  const address = server.address();
  const port = typeof address === "object" && address ? address.port : 0;

  return {
    baseUrl: `http://127.0.0.1:${port}`,
    close: () =>
      new Promise<void>((resolve) => {
        server.close(() => resolve());
      }),
  };
}

async function processJob(store: JobStoreAdapter, job: JobRecord, concurrentCount = 1): Promise<boolean> {
  console.log(`[VideoWorker] Starting job ${job.id} ("${job.title}")`);
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), `studystation-video-${job.id}-`));
  const mp4Path = path.join(tmpDir, `${job.id}.mp4`);
  const thumbPath = path.join(tmpDir, `${job.id}.png`);
  let closeAudioServer: (() => Promise<void>) | null = null;

  try {
    if (!job.storyboard) {
      throw new Error("Storyboard missing for queued video job.");
    }

    const baseStoryboard = normalizeVideoStoryboard(job.storyboard, {
      topicOrTitle: job.title,
      durationTier: job.selected_duration || "short",
    });

    // Step 1: Narration generation (if TTS provider is configured)
    await store.updateProgress(job.id, {
      status: "generating_narration",
      progress: 35,
    });

    const jobStartMs = Date.now();
    const narratorVoice = job.storyboard.narratorVoice;
    const ttsConfig = getVideoTtsConfig(narratorVoice);
    const audioBuffers = new Map<string, { buffer: Buffer; mimeType: string }>();
    const warnings: string[] = [];
    const renderScenes = [...baseStoryboard.scenes];

    let activeAudioProvider: string = ttsConfig.provider;
    let activeAudioVoice: string = ttsConfig.voiceName;

    if (ttsConfig.configured) {
      const ttsStartMs = Date.now();
      console.log(`[VideoWorker] Synthesizing TTS narration (${ttsConfig.provider}: ${ttsConfig.voiceName})...`);
      const results = await synthesizeBatchSceneNarrations(
        renderScenes.map((scene) => scene.narration),
        narratorVoice
      );
      for (let idx = 0; idx < results.length; idx++) {
        const synth = results[idx];
        const scene = renderScenes[idx];
        if (synth.warning) warnings.push(`Scene ${idx + 1}: ${synth.warning}`);
        if (synth.audio) {
          activeAudioProvider = synth.audio.provider;
          if (synth.audio.voiceName) {
            activeAudioVoice = synth.audio.voiceName;
          } else if (synth.audio.provider === "system") {
            activeAudioVoice = process.env.VIDEO_TTS_VOICE?.trim() || "Microsoft Zira Desktop";
          }
          const filename = `scene-${idx}-${synth.hash}.${synth.audio.extension}`;
          audioBuffers.set(filename, {
            buffer: synth.audio.buffer,
            mimeType: synth.audio.mimeType,
          });
          const syncedSeconds = Math.max(
            scene.durationSeconds,
            Math.ceil(synth.audio.durationSeconds + 0.4)
          );
          renderScenes[idx] = {
            ...scene,
            durationSeconds: syncedSeconds,
            audioDurationSeconds: Math.ceil(synth.audio.durationSeconds + 0.4),
            audioSrc: filename,
          };
        }
      }
      console.log(
        `[VideoWorker] Synthesized audio for ${audioBuffers.size}/${renderScenes.length} scenes in ${((Date.now() - ttsStartMs) / 1000).toFixed(1)}s.`
      );
    } else {
      console.log("[VideoWorker] No TTS key configured; rendering animated lesson with synchronized captions.");
    }

    let renderStoryboard: VideoStoryboard = {
      ...baseStoryboard,
      scenes: renderScenes,
    };

    if (audioBuffers.size > 0) {
      const audioServer = await startEphemeralAudioServer(audioBuffers);
      closeAudioServer = audioServer.close;
      renderStoryboard = {
        ...renderStoryboard,
        scenes: renderStoryboard.scenes.map((scene) =>
          scene.audioSrc ? { ...scene, audioSrc: `${audioServer.baseUrl}/${scene.audioSrc}` } : scene
        ),
      };
    }

    const timeline = computeStoryboardTimeline(renderStoryboard);
    renderStoryboard.estimatedDurationSeconds = timeline.totalDurationSeconds;

    // Step 2: Bundle + Render with Remotion
    await store.updateProgress(job.id, {
      status: "rendering",
      progress: 45,
    });

    const renderStartMs = Date.now();
    const { serveUrl, browserExecutable } = await ensureRenderingEnvironment();
    const composition = await selectComposition({
      serveUrl,
      id: "EducationalLesson",
      inputProps: { storyboard: renderStoryboard },
      browserExecutable,
      timeoutInMilliseconds: 60000,
    });

    const autoConcurrency = concurrentCount > 1 ? 1 : os.cpus().length >= 4 ? 2 : 1;
    const renderConcurrency = Number(process.env.REMOTION_CONCURRENCY || String(autoConcurrency));
    // Native 1280x720 crisp HQ preset: full composition resolution with high JPEG quality (95) & CRF 17
    const renderScale = Number(process.env.REMOTION_RENDER_SCALE || "1");

    let lastReportedProgress = 45;
    await renderMedia({
      composition,
      serveUrl,
      codec: "h264",
      audioCodec: audioBuffers.size > 0 ? "aac" : undefined,
      imageFormat: "jpeg",
      jpegQuality: 95,
      pixelFormat: "yuv420p",
      crf: 17,
      x264Preset: "veryfast",
      scale: Number.isFinite(renderScale) && renderScale > 0 && renderScale <= 1.5 ? renderScale : 1,
      outputLocation: mp4Path,
      inputProps: { storyboard: renderStoryboard },
      browserExecutable,
      concurrency: renderConcurrency,
      chromiumOptions: {
        gl: "angle",
        disableWebSecurity: true,
      },
      timeoutInMilliseconds: 60000,
      onProgress: ({ progress }) => {
        const mapped = Math.min(91, Math.round(45 + progress * 46));
        if (mapped - lastReportedProgress >= 6) {
          lastReportedProgress = mapped;
          void store.updateProgress(job.id, { status: "rendering", progress: mapped }).catch(() => undefined);
        }
      },
    });
    console.log(
      `[VideoWorker] MP4 render finished in ${((Date.now() - renderStartMs) / 1000).toFixed(1)}s.`
    );
    await normalizeMp4ForMobile(mp4Path, audioBuffers.size > 0);

    // Strip audioSrc for thumbnail still so Chromium doesn't load audio streams just for 1 frame
    const stillStoryboard: VideoStoryboard = {
      ...renderStoryboard,
      scenes: renderStoryboard.scenes.map((s) => {
        const copy = { ...s };
        delete copy.audioSrc;
        return copy;
      }),
    };
    const stillFrame = Math.min(45, Math.max(0, composition.durationInFrames - 1));
    await renderStill({
      composition,
      serveUrl,
      output: thumbPath,
      frame: stillFrame,
      imageFormat: "png",
      scale: 0.75,
      inputProps: { storyboard: stillStoryboard },
      browserExecutable,
      timeoutInMilliseconds: 60000,
    });

    // Step 3: Upload artifacts and finalize
    const uploadStartMs = Date.now();
    await store.updateProgress(job.id, { status: "saving", progress: 94 });

    // Strip internal localhost audio URLs before storing storyboard in database
    const cleanStoryboard: VideoStoryboard = {
      ...renderStoryboard,
      scenes: renderStoryboard.scenes.map((scene) => {
        const clean = { ...scene };
        delete clean.audioSrc;
        return clean;
      }),
    };

    await store.uploadArtifactsAndComplete({
      job,
      mp4Path,
      thumbPath,
      actualDurationSeconds: timeline.totalDurationSeconds,
      cleanStoryboard,
      audioManifest: {
        provider: activeAudioProvider,
        voice: activeAudioVoice,
        synthesizedScenes: audioBuffers.size,
        totalScenes: renderStoryboard.scenes.length,
        warnings,
      },
    });

    console.log(
      `[VideoWorker] Completed job ${job.id} (${timeline.totalDurationSeconds}s MP4, upload ${((Date.now() - uploadStartMs) / 1000).toFixed(1)}s, total ${((Date.now() - jobStartMs) / 1000).toFixed(1)}s)`
    );
    return true;
  } catch (err) {
    const message = await markVideoJobFailed(err, (errorMessage) => store.markFailed(job.id, errorMessage));
    console.error(`[VideoWorker] Failed job ${job.id}:`, message);
    return false;
  } finally {
    if (closeAudioServer) {
      await closeAudioServer().catch(() => undefined);
    }
    await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => undefined);
  }
}

function verifyWebhookHeader(req: http.IncomingMessage): boolean {
  const expected = process.env.VIDEO_WORKER_SECRET?.trim();
  if (!expected) return true; // Local dev without secret
  const provided = String(req.headers["x-video-worker-secret"] || "");
  if (!provided) return false;
  const a = crypto.createHash("sha256").update(provided).digest();
  const b = crypto.createHash("sha256").update(expected).digest();
  return crypto.timingSafeEqual(a, b);
}

async function main() {
  const args = process.argv.slice(2);
  const once = args.includes("--once");
  const specificJobArg = args.find((a) => a.startsWith("--job="));
  const specificJobId = specificJobArg ? specificJobArg.split("=")[1] : undefined;

  const store = new JobStoreAdapter();

  if (once || specificJobId) {
    await store.recoverStaleJobs();
    const job = await store.claimNextJob(specificJobId);
    if (!job) {
      console.log("[VideoWorker] No matching queued jobs found.");
      if (specificJobId) process.exitCode = 1;
      return;
    }
    const succeeded = await processJob(store, job);
    if (!succeeded) process.exitCode = 1;
    return;
  }

  console.log(
    `[VideoWorker] Listening for queued StudyStation video jobs (${WORKER_ID}, max ${MAX_CONCURRENT_JOBS} parallel renders)...`
  );
  // Warm Remotion bundle once at startup so the first user video job doesn't wait on Webpack bundling.
  void ensureRenderingEnvironment().catch((err) => {
    console.warn("[VideoWorker] Background bundle warmup skipped:", err instanceof Error ? err.message : String(err));
  });

  const activeJobs = new Map<string, Promise<void>>();
  let claiming = false;

  const launchJob = (job: JobRecord) => {
    const projectedConcurrent = activeJobs.size + 1;
    const run = processJob(store, job, projectedConcurrent)
      .catch((err) => {
        console.error(`[VideoWorker] Unhandled error in job ${job.id}:`, err);
      }).then(() => undefined)
      .finally(() => {
        activeJobs.delete(job.id);
        // Immediately check if another queued job was waiting for a slot
        void tick();
      });
    activeJobs.set(job.id, run);
  };

  const tick = async (targetJobId?: string) => {
    if (claiming) return;
    claiming = true;
    try {
      while (activeJobs.size < MAX_CONCURRENT_JOBS) {
        const job = await store.claimNextJob(targetJobId);
        targetJobId = undefined;
        if (!job) break;
        if (activeJobs.has(job.id)) continue;
        launchJob(job);
      }
    } catch (err) {
      console.error("[VideoWorker] Poll error:", err instanceof Error ? err.message : String(err));
    } finally {
      claiming = false;
    }
  };

  // Optional HTTP trigger server for external worker deployments (Render/Railway/Fly/VPS)
  const port = Number(process.env.VIDEO_WORKER_PORT || process.env.PORT || "0");
  if (port > 0) {
    const server = http.createServer((req, res) => {
      if (req.method === "GET" && req.url === "/health") {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ ok: true, workerId: WORKER_ID }));
        return;
      }
      if (req.method === "POST" && req.url === "/render") {
        if (!verifyWebhookHeader(req)) {
          res.writeHead(401, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ error: "Unauthorized" }));
          return;
        }
        let raw = "";
        req.on("data", (chunk) => {
          raw += chunk;
        });
        req.on("end", () => {
          let jobId: string | undefined;
          try {
            jobId = (JSON.parse(raw) as { jobId?: string }).jobId;
          } catch {
            /* ignore */
          }
          res.writeHead(202, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ accepted: true }));
          void tick(jobId);
        });
        return;
      }
      res.writeHead(404);
      res.end();
    });
    server.listen(port, () => {
      console.log(`[VideoWorker] Webhook listener active on port ${port}`);
    });
  }

  await store.recoverStaleJobs().catch(() => undefined);
  await tick();
  setInterval(() => {
    void tick();
  }, POLL_INTERVAL_MS);
  setInterval(() => {
    void store.recoverStaleJobs().catch(() => undefined);
  }, 120_000);
}

main().catch((err) => {
  console.error("[VideoWorker] Fatal startup error:", err);
  process.exit(1);
});
