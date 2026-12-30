import "server-only";
import crypto from "crypto";
import os from "os";
import path from "path";
import { spawn } from "child_process";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { VideoStoryboard } from "@/lib/video-storyboard";
import { getVideoStorageProvider, type VideoStorageProvider } from "@/lib/video-storage-provider";
import { isFilebaseStoragePath } from "@/lib/filebase";
import { isR2StoragePath } from "@/lib/r2";
import { dispatchGitHubVideoJob } from "@/lib/github-video-worker-dispatch";
import { createAdminClient } from "@/lib/supabase/admin";
import { isVideoGenerationEnabled } from "@/lib/video-feature";

export const VIDEO_BUCKET = "video-studio";
export const MAX_VIDEO_DOCUMENT_BYTES = 25 * 1024 * 1024;
export const DAILY_VIDEO_GENERATION_LIMIT = 12;

export type VideoStorageMode = VideoStorageProvider;

export function getVideoStorageMode(): VideoStorageMode {
  return getVideoStorageProvider();
}

export function isLocalCachePath(storagePath: string | null | undefined): boolean {
  return Boolean(storagePath && storagePath.startsWith("local-cache://"));
}

export function getLocalRenderCacheDir(userId: string): string {
  const safeUserId = userId.replace(/[^a-zA-Z0-9_-]/g, "");
  return path.join(os.tmpdir(), "studystation-video-cache", safeUserId);
}

export function getLocalRenderCachePaths(userId: string, jobId: string): {
  dir: string;
  mp4Path: string;
  thumbPath: string;
} {
  const safeJobId = jobId.replace(/[^a-zA-Z0-9_-]/g, "");
  const dir = getLocalRenderCacheDir(userId);
  return {
    dir,
    mp4Path: path.join(dir, `${safeJobId}.mp4`),
    thumbPath: path.join(dir, `${safeJobId}.png`),
  };
}

export type VideoGenerationRow = {
  id: string;
  user_id: string;
  course_id: string | null;
  lecture_id: string | null;
  title: string;
  description: string | null;
  subject: string | null;
  source_type: "topic" | "document" | "lecture";
  source_content?: string | null;
  source_file_name: string | null;
  source_file_path: string | null;
  instructions: string | null;
  selected_duration: "short" | "medium" | "detailed";
  actual_duration_seconds: number | null;
  generation_status:
    | "queued"
    | "analyzing"
    | "creating_lesson"
    | "preparing_scenes"
    | "generating_narration"
    | "rendering"
    | "saving"
    | "completed"
    | "failed";
  render_progress: number;
  storyboard: VideoStoryboard | null;
  audio_manifest?: { synthesizedScenes?: number; provider?: string } | null;
  video_storage_path: string | null;
  thumbnail_storage_path: string | null;
  model: string | null;
  error_message: string | null;
  created_at: string;
  updated_at: string;
};

export type PublicVideoGeneration = {
  id: string;
  courseId: string | null;
  lectureId: string | null;
  title: string;
  description: string | null;
  subject: string | null;
  sourceType: "topic" | "document" | "lecture";
  sourceFileName: string | null;
  instructions: string | null;
  selectedDuration: "short" | "medium" | "detailed";
  actualDurationSeconds: number | null;
  generationStatus: VideoGenerationRow["generation_status"];
  renderProgress: number;
  storyboard: VideoStoryboard | null;
  videoUrl: string | null;
  downloadUrl: string | null;
  thumbnailUrl: string | null;
  hasAudio: boolean;
  model: string | null;
  errorMessage: string | null;
  createdAt: string;
  updatedAt: string;
};

export const VIDEO_PUBLIC_COLUMNS =
  "id, user_id, course_id, lecture_id, title, description, subject, source_type, source_file_name, source_file_path, instructions, selected_duration, actual_duration_seconds, generation_status, render_progress, storyboard, audio_manifest, video_storage_path, thumbnail_storage_path, model, error_message, created_at, updated_at";

export async function ensureVideoStudioBucket(admin: SupabaseClient): Promise<void> {
  const { data: buckets, error } = await admin.storage.listBuckets();
  if (error) {
    throw new Error(`Could not inspect storage buckets: ${error.message}`);
  }
  const exists = buckets?.some((b) => b.name === VIDEO_BUCKET || b.id === VIDEO_BUCKET);
  if (!exists) {
    const { error: createErr } = await admin.storage.createBucket(VIDEO_BUCKET, {
      public: false,
      fileSizeLimit: 350 * 1024 * 1024,
    });
    if (createErr && !createErr.message.toLowerCase().includes("already exists")) {
      throw new Error(`Could not create storage bucket "${VIDEO_BUCKET}": ${createErr.message}`);
    }
  }
}

export async function serializeVideoGeneration(
  row: VideoGenerationRow,
  supabaseOrAdmin: SupabaseClient
): Promise<PublicVideoGeneration> {
  let thumbnailUrl: string | null = null;

  if (row.generation_status === "completed" && row.thumbnail_storage_path) {
    if (isLocalCachePath(row.thumbnail_storage_path)) {
      thumbnailUrl = `/api/video-studio/${row.id}/media?thumb=1`;
    } else if (
      !isFilebaseStoragePath(row.thumbnail_storage_path) &&
      !isR2StoragePath(row.thumbnail_storage_path)
    ) {
      const { data: signedThumb } = await supabaseOrAdmin.storage
        .from(VIDEO_BUCKET)
        .createSignedUrl(row.thumbnail_storage_path, 3600);
      thumbnailUrl = signedThumb?.signedUrl ?? null;
    }
  }

  const hasVideo = row.generation_status === "completed" && Boolean(row.video_storage_path);

  return {
    id: row.id,
    courseId: row.course_id,
    lectureId: row.lecture_id,
    title: row.title,
    description: row.description,
    subject: row.subject,
    sourceType: row.source_type,
    sourceFileName: row.source_file_name,
    instructions: row.instructions,
    selectedDuration: row.selected_duration,
    actualDurationSeconds:
      row.actual_duration_seconds ?? row.storyboard?.estimatedDurationSeconds ?? null,
    generationStatus: row.generation_status,
    renderProgress: row.render_progress ?? 0,
    storyboard: row.storyboard ?? null,
    videoUrl: hasVideo ? `/api/video-studio/${row.id}/media` : null,
    downloadUrl: hasVideo ? `/api/video-studio/${row.id}/media?download=1` : null,
    thumbnailUrl,
    hasAudio: Boolean(
      row.audio_manifest && Number(row.audio_manifest.synthesizedScenes || 0) > 0
    ),
    model: row.model,
    errorMessage: row.error_message,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function computeVideoRequestHash(parts: {
  userId: string;
  sourceType: string;
  sourceKey: string;
  instructions: string;
  selectedDuration: string;
  narratorVoice?: string;
}): string {
  return crypto
    .createHash("sha256")
    .update(
      JSON.stringify([
        parts.userId,
        parts.sourceType,
        parts.sourceKey.trim().toLowerCase(),
        parts.instructions.trim().toLowerCase(),
        parts.selectedDuration,
        parts.narratorVoice ?? "",
      ])
    )
    .digest("hex");
}

export function verifyWorkerSecret(request: Request): boolean {
  const expected = process.env.VIDEO_WORKER_SECRET?.trim();
  if (!expected) {
    return false;
  }

  const provided =
    request.headers.get("x-video-worker-secret")?.trim() ||
    request.headers.get("authorization")?.replace(/^Bearer\s+/i, "").trim() ||
    "";

  if (!provided) return false;
  const a = crypto.createHash("sha256").update(provided).digest();
  const b = crypto.createHash("sha256").update(expected).digest();
  return crypto.timingSafeEqual(a, b);
}

/**
 * Triggers either an external Remotion worker webhook (`VIDEO_WORKER_URL`)
 * or, in local Node development, spawns a detached local worker run for this job.
 */
export async function dispatchVideoRenderJob(jobId: string): Promise<void> {
  if (await dispatchGitHubVideoJob(jobId, {
    token: process.env.GITHUB_ACTIONS_TOKEN,
    repository: process.env.GITHUB_REPOSITORY,
    workflow: process.env.GITHUB_VIDEO_WORKFLOW,
    ref: process.env.GITHUB_VIDEO_REF,
  })) return;

  const cloudProject = process.env.GOOGLE_CLOUD_PROJECT?.trim();
  const cloudRegion = process.env.CLOUD_RUN_REGION?.trim();
  const cloudJob = process.env.CLOUD_RUN_JOB?.trim();
  if (cloudProject && cloudRegion && cloudJob) {
    try {
      const { GoogleAuth } = await import("google-auth-library");
      const auth = new GoogleAuth({
        scopes: ["https://www.googleapis.com/auth/cloud-platform"],
        ...(process.env.GOOGLE_SERVICE_ACCOUNT_KEY
          ? { credentials: JSON.parse(process.env.GOOGLE_SERVICE_ACCOUNT_KEY) }
          : {}),
      });
      const client = await auth.getClient();
      const response = await client.request({
        url: `https://run.googleapis.com/v2/projects/${encodeURIComponent(cloudProject)}/locations/${encodeURIComponent(cloudRegion)}/jobs/${encodeURIComponent(cloudJob)}:run`,
        method: "POST",
        data: { overrides: { containerOverrides: [{ args: [`--job=${jobId}`] }] } },
      });
      if (response.status < 200 || response.status >= 300) {
        throw new Error(`Cloud Run Jobs API returned HTTP ${response.status}`);
      }
      return;
    } catch (err) {
      throw new Error(`Cloud Run job dispatch failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  const workerUrl = process.env.VIDEO_WORKER_URL?.trim();
  const workerSecret = process.env.VIDEO_WORKER_SECRET?.trim();

  if (workerUrl) {
    try {
      const response = await fetch(`${workerUrl.replace(/\/+$/, "")}/render`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(workerSecret ? { "x-video-worker-secret": workerSecret } : {}),
        },
        body: JSON.stringify({ jobId }),
        signal: AbortSignal.timeout(4000),
      });
      if (!response.ok) throw new Error(`Remote worker returned HTTP ${response.status}`);
    } catch (err) {
      console.error(
        `[VideoStudio] Could not notify remote worker at ${workerUrl}: ${err instanceof Error ? err.message : String(err)}`
      );
    }
    return;
  }

  // Local Node fallback: automatically spawn a single-job worker if not disabled
  const canSpawnLocally =
    !process.env.VERCEL &&
    process.env.VIDEO_AUTO_SPAWN_WORKER !== "false";

  if (!canSpawnLocally) {
    if (process.env.VERCEL) {
      throw new Error("Video worker dispatch is not configured. Set GITHUB_ACTIONS_TOKEN in the server environment.");
    }
    return;
  }

  try {
    const workerScript = path.resolve(process.cwd(), "src", "worker", "video-worker.ts");
    const tsxBin = path.resolve(
      process.cwd(),
      "node_modules",
      ".bin",
      process.platform === "win32" ? "tsx.cmd" : "tsx"
    );

    const child = spawn(tsxBin, [workerScript, `--job=${jobId}`], {
      cwd: process.cwd(),
      detached: true,
      stdio: "ignore",
      shell: process.platform === "win32",
      env: process.env,
    });
    child.unref();
  } catch (err) {
    console.warn(
      `[VideoStudio] Auto-spawn worker skipped: ${err instanceof Error ? err.message : String(err)}`
    );
  }
}

/**
 * Checks whether a specific user has been granted Video Studio access.
 * Checks Supabase Auth admin-only app_metadata (always available) and profiles.video_studio_enabled.
 * Defaults to false if absent.
 */
export async function isUserVideoStudioEnabled(
  userId: string,
  appMetadata?: Record<string, unknown> | null
): Promise<boolean> {
  if (process.env.NEXT_PUBLIC_VIDEO_GENERATION_ENABLED === "false") {
    return false;
  }

  try {
    const admin = createAdminClient();
    let meta = appMetadata;
    if (!meta || typeof meta.video_studio_enabled !== "boolean") {
      const { data: authData } = await admin.auth.admin.getUserById(userId);
      meta = (authData?.user?.app_metadata as Record<string, unknown> | undefined) ?? null;
    }

    if (typeof meta?.video_studio_enabled === "boolean") {
      return isVideoGenerationEnabled(meta.video_studio_enabled);
    }

    const { data, error } = await admin
      .from("profiles")
      .select("video_studio_enabled")
      .eq("id", userId)
      .maybeSingle();

    if (error) {
      return false;
    }

    return isVideoGenerationEnabled(
      Boolean((data as { video_studio_enabled?: boolean | null } | null)?.video_studio_enabled)
    );
  } catch {
    return typeof appMetadata?.video_studio_enabled === "boolean"
      ? isVideoGenerationEnabled(appMetadata.video_studio_enabled)
      : false;
  }
}
