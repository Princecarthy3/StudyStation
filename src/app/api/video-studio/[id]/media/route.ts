import fs from "fs/promises";
import { createReadStream, existsSync } from "fs";
import { Readable } from "stream";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createFilebaseDownloadUrl, createFilebaseHeadUrl, getFilebaseObjectKey, isFilebaseStoragePath } from "@/lib/filebase";
import { createR2DownloadUrl, createR2HeadUrl, getR2ObjectKey, isR2StoragePath } from "@/lib/r2";
import {
  VIDEO_BUCKET,
  getLocalRenderCachePaths,
  isLocalCachePath,
} from "@/lib/video-studio-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
type RouteContext = { params: Promise<{ id: string }> };

function parseByteRange(rangeHeader: string, totalSize: number): { start: number; end: number } | null {
  const raw = rangeHeader.replace(/^bytes=/i, "").trim();
  if (!raw || totalSize <= 0) return null;
  const [startStr, endStr] = raw.split("-");

  if (!startStr && endStr) {
    const suffixLength = Number.parseInt(endStr, 10);
    if (!Number.isFinite(suffixLength) || suffixLength <= 0) return null;
    const start = Math.max(0, totalSize - suffixLength);
    return { start, end: totalSize - 1 };
  }

  const start = Number.parseInt(startStr, 10);
  if (!Number.isFinite(start) || start < 0 || start >= totalSize) return null;

  const parsedEnd = endStr ? Number.parseInt(endStr, 10) : totalSize - 1;
  const end = Number.isFinite(parsedEnd) ? Math.min(totalSize - 1, parsedEnd) : totalSize - 1;
  if (end < start) return null;

  return { start, end };
}

export async function HEAD(request: Request, context: RouteContext) {
  return handleMediaRequest(request, context, true);
}

export async function GET(request: Request, context: RouteContext) {
  return handleMediaRequest(request, context, false);
}

async function handleMediaRequest(request: Request, context: RouteContext, headOnly: boolean) {
  const { id } = await context.params;
  if (!uuidPattern.test(id)) {
    return NextResponse.json({ error: "Video not found." }, { status: 404 });
  }

  let supabase;
  try {
    supabase = await createClient();
  } catch {
    return NextResponse.json({ error: "Video Studio is not configured." }, { status: 503 });
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !user) {
    return NextResponse.json({ error: "Sign in to watch or download this video." }, { status: 401 });
  }

  const { data: video, error } = await supabase
    .from("video_generations")
    .select("id, user_id, title, video_storage_path, thumbnail_storage_path, generation_status")
    .eq("id", id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (error || !video) {
    return NextResponse.json({ error: "Video not found." }, { status: 404 });
  }

  if (video.generation_status !== "completed" || !video.video_storage_path) {
    return NextResponse.json({ error: "Video rendering is not finished yet." }, { status: 409 });
  }

  const url = new URL(request.url);
  const isThumb = url.searchParams.get("thumb") === "1";
  const isDownload = url.searchParams.get("download") === "1";
  const safeFilename = `${video.title.replace(/[^a-zA-Z0-9_-]+/g, "-").slice(0, 60) || "studystation-lesson"}.mp4`;

  const targetStoragePath = isThumb ? video.thumbnail_storage_path : video.video_storage_path;

  // Thumbnails remain in Supabase Storage; never pass provider marker paths to Supabase signing.
  if (isThumb && (isFilebaseStoragePath(targetStoragePath) || isR2StoragePath(targetStoragePath))) {
    return NextResponse.json({ error: "Video thumbnail could not be accessed." }, { status: 404 });
  }

  if (!isThumb && isFilebaseStoragePath(targetStoragePath)) {
    try {
      const key = getFilebaseObjectKey(targetStoragePath);
      const signedUrl = headOnly
        ? await createFilebaseHeadUrl(key, { download: isDownload, filename: safeFilename })
        : await createFilebaseDownloadUrl({ key, download: isDownload, filename: safeFilename });
      return NextResponse.redirect(signedUrl, 302);
    } catch (err) {
      console.error("[VideoStudio] Filebase media signing failed:", err);
      return NextResponse.json({ error: "Video file could not be accessed." }, { status: 404 });
    }
  }

  if (!isThumb && isR2StoragePath(targetStoragePath)) {
    try {
      const key = getR2ObjectKey(targetStoragePath);
      if (key !== `${user.id}/videos/${id}.mp4`) {
        return NextResponse.json({ error: "Video file could not be accessed." }, { status: 404 });
      }
      const signedUrl = headOnly
        ? await createR2HeadUrl(key)
        : await createR2DownloadUrl({ key, download: isDownload, filename: safeFilename });
      return NextResponse.redirect(signedUrl, 302);
    } catch (err) {
      console.error("[VideoStudio] R2 media signing failed:", err);
      return NextResponse.json({ error: "Video file could not be accessed." }, { status: 404 });
    }
  }

  if (isLocalCachePath(targetStoragePath)) {
    const { mp4Path, thumbPath } = getLocalRenderCachePaths(user.id, id);
    const filePath = isThumb ? thumbPath : mp4Path;
    if (!existsSync(filePath)) {
      return NextResponse.json(
        { error: "Rendered file is no longer in temporary server cache.", expired: true },
        { status: 404 }
      );
    }

    const stat = await fs.stat(filePath);
    const totalSize = stat.size;
    const contentType = isThumb ? "image/png" : "video/mp4";

    if (isThumb) {
      const buf = await fs.readFile(filePath);
      return new Response(buf, {
        status: 200,
        headers: {
          "Content-Type": contentType,
          "Content-Length": String(buf.length),
          "Cache-Control": "private, max-age=3600",
        },
      });
    }

    const baseHeaders: Record<string, string> = {
      "Content-Type": contentType,
      "Accept-Ranges": "bytes",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    };
    if (isDownload) {
      baseHeaders["Content-Disposition"] = `attachment; filename="${safeFilename}"`;
    }

    if (headOnly) {
      return new Response(null, {
        status: 200,
        headers: {
          ...baseHeaders,
          "Content-Length": String(totalSize),
        },
      });
    }

    const rangeHeader = request.headers.get("range");
    if (rangeHeader && /^bytes=/i.test(rangeHeader)) {
      const parsed = parseByteRange(rangeHeader, totalSize);
      if (!parsed) {
        return new Response(null, {
          status: 416,
          headers: {
            "Content-Range": `bytes */${totalSize}`,
          },
        });
      }
      const { start, end } = parsed;
      const chunkSize = end - start + 1;
      const nodeStream = createReadStream(filePath, { start, end });
      const webStream = Readable.toWeb(nodeStream) as ReadableStream<Uint8Array>;

      return new Response(webStream, {
        status: 206,
        headers: {
          ...baseHeaders,
          "Content-Length": String(chunkSize),
          "Content-Range": `bytes ${start}-${end}/${totalSize}`,
        },
      });
    }

    const nodeStream = createReadStream(filePath);
    const webStream = Readable.toWeb(nodeStream) as ReadableStream<Uint8Array>;
    return new Response(webStream, {
      status: 200,
      headers: {
        ...baseHeaders,
        "Content-Length": String(totalSize),
      },
    });
  }

  // Legacy Supabase Storage signed URL fallback (only used if a row was previously stored in bucket)
  const storagePath = targetStoragePath || video.video_storage_path;
  let signedUrl: string | null = null;
  const { data: userSigned } = await supabase.storage
    .from(VIDEO_BUCKET)
    .createSignedUrl(storagePath, 3600, isDownload && !isThumb ? { download: safeFilename } : undefined);
  signedUrl = userSigned?.signedUrl ?? null;

  if (!signedUrl) {
    try {
      const admin = createAdminClient();
      const { data: adminSigned } = await admin.storage
        .from(VIDEO_BUCKET)
        .createSignedUrl(storagePath, 3600, isDownload && !isThumb ? { download: safeFilename } : undefined);
      signedUrl = adminSigned?.signedUrl ?? null;
    } catch {
      /* ignore */
    }
  }

  if (!signedUrl) {
    return NextResponse.json({ error: "Video file could not be accessed." }, { status: 404 });
  }

  if (headOnly) {
    try {
      const head = await fetch(signedUrl, { method: "HEAD", cache: "no-store" });
      const headers = new Headers();
      for (const name of ["content-type", "content-length", "content-disposition", "accept-ranges", "last-modified", "etag"]) {
        const value = head.headers.get(name);
        if (value) headers.set(name, value);
      }
      headers.set("Cache-Control", "private, no-store");
      return new Response(null, { status: head.status, headers });
    } catch {
      return NextResponse.json({ error: "Video file could not be accessed." }, { status: 502 });
    }
  }

  return NextResponse.redirect(signedUrl, 302);
}

/**
 * Deletes the temporary server-side render files once the client confirms it cached the MP4 locally in IndexedDB.
 */
export async function DELETE(_request: Request, context: RouteContext) {
  const { id } = await context.params;
  if (!uuidPattern.test(id)) {
    return NextResponse.json({ error: "Video not found." }, { status: 404 });
  }

  let supabase;
  try {
    supabase = await createClient();
  } catch {
    return NextResponse.json({ error: "Unavailable" }, { status: 503 });
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { mp4Path, thumbPath } = getLocalRenderCachePaths(user.id, id);
  await Promise.all([
    fs.rm(mp4Path, { force: true }).catch(() => undefined),
    fs.rm(thumbPath, { force: true }).catch(() => undefined),
  ]);

  return NextResponse.json({ purged: true });
}
