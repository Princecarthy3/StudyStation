import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { VIDEO_BUCKET, ensureVideoStudioBucket, verifyWorkerSecret } from "@/lib/video-studio-server";
import { isFilebaseStoragePath } from "@/lib/filebase";
import { isR2StoragePath } from "@/lib/r2";
import { getVideoStorageProvider } from "@/lib/video-storage-provider";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type WorkerActionBody = {
  action?: "claim" | "progress" | "upload-urls" | "complete" | "fail";
  jobId?: string;
  workerId?: string;
  status?:
    | "preparing_scenes"
    | "generating_narration"
    | "rendering"
    | "saving";
  progress?: number;
  actualDurationSeconds?: number;
  storyboard?: Record<string, unknown>;
  audioManifest?: Record<string, unknown>;
  videoStoragePath?: string;
  thumbnailStoragePath?: string;
  errorMessage?: string;
};

/**
 * Authenticated worker endpoint (protected by VIDEO_WORKER_SECRET)
 * enabling an independently hosted Remotion worker to claim queued jobs,
 * report live rendering progress, obtain signed upload URLs, and finalize videos.
 */
export async function POST(request: Request) {
  if (!verifyWorkerSecret(request)) {
    return NextResponse.json({ error: "Unauthorized worker." }, { status: 401 });
  }

  let body: WorkerActionBody;
  try {
    body = (await request.json()) as WorkerActionBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  let admin;
  try {
    admin = createAdminClient();
  } catch {
    return NextResponse.json({ error: "Supabase admin client unavailable." }, { status: 503 });
  }

  const workerId = body.workerId?.trim() || "remote-worker";

  const getClaimedJob = async () => {
    const { data } = await admin.from("video_generations").select("id, user_id, worker_id, generation_status")
      .eq("id", body.jobId).maybeSingle();
    if (!data) return { error: "Job not found.", status: 404 as const };
    if (data.worker_id !== workerId || !["preparing_scenes", "generating_narration", "rendering", "saving"].includes(data.generation_status)) {
      return { error: "Worker does not own this active job.", status: 409 as const };
    }
    return { job: data };
  };

  if (body.action === "claim") {
    let query = admin
      .from("video_generations")
      .select("*")
      .eq("generation_status", "queued")
      .order("created_at", { ascending: true })
      .limit(1);

    if (body.jobId) {
      query = admin
        .from("video_generations")
        .select("*")
        .eq("id", body.jobId)
        .eq("generation_status", "queued")
        .limit(1);
    }

    const { data: candidates, error: fetchErr } = await query;
    if (fetchErr) {
      return NextResponse.json({ error: fetchErr.message }, { status: 500 });
    }
    const candidate = candidates?.[0];
    if (!candidate) {
      return NextResponse.json({ job: null });
    }

    // Atomic conditional claim
    const { data: claimed, error: claimErr } = await admin
      .from("video_generations")
      .update({
        generation_status: "preparing_scenes",
        render_progress: 30,
        worker_id: workerId,
        updated_at: new Date().toISOString(),
      })
      .eq("id", candidate.id)
      .eq("generation_status", "queued")
      .select("*")
      .maybeSingle();

    if (claimErr) {
      return NextResponse.json({ error: claimErr.message }, { status: 500 });
    }
    return NextResponse.json({ job: claimed ?? null });
  }

  if (!body.jobId) {
    return NextResponse.json({ error: "jobId is required." }, { status: 400 });
  }

  if (body.action === "progress") {
    const ownership = await getClaimedJob();
    if (!ownership.job) return NextResponse.json({ error: ownership.error }, { status: ownership.status });
    const patch: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };
    if (body.status) patch.generation_status = body.status;
    if (typeof body.progress === "number") {
      patch.render_progress = Math.max(0, Math.min(99, Math.round(body.progress)));
    }
    if (body.storyboard) patch.storyboard = body.storyboard;

    const { error } = await admin
      .from("video_generations")
      .update(patch)
      .eq("id", body.jobId)
      .eq("worker_id", workerId)
      .in("generation_status", ["preparing_scenes", "generating_narration", "rendering", "saving"]);

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  if (body.action === "upload-urls") {
    const ownership = await getClaimedJob();
    if (!ownership.job) return NextResponse.json({ error: ownership.error }, { status: ownership.status });
    const job = ownership.job;

    await ensureVideoStudioBucket(admin);
    const videoPath = `${job.user_id}/videos/${job.id}.mp4`;
    const thumbPath = `${job.user_id}/thumbnails/${job.id}.png`;

    const storageProvider = getVideoStorageProvider();
    const directObjectStorage = storageProvider === "r2" || storageProvider === "filebase";
    const [videoResult, thumbResult] = await Promise.all([
      directObjectStorage ? Promise.resolve({ data: null, error: null }) :
        admin.storage.from(VIDEO_BUCKET).createSignedUploadUrl(videoPath, { upsert: true }),
      admin.storage.from(VIDEO_BUCKET).createSignedUploadUrl(thumbPath, { upsert: true }),
    ]);
    const videoUpload = videoResult.data;
    const vErr = videoResult.error;
    const thumbUpload = thumbResult.data;
    const tErr = thumbResult.error;

    if (vErr || tErr || (!directObjectStorage && !videoUpload) || !thumbUpload) {
      return NextResponse.json(
        { error: vErr?.message || tErr?.message || "Could not create signed upload URLs." },
        { status: 500 }
      );
    }

    return NextResponse.json({
      ...(directObjectStorage ? {} : { videoPath, videoUploadUrl: videoUpload!.signedUrl }),
      thumbPath,
      thumbUploadUrl: thumbUpload.signedUrl,
    });
  }

  if (body.action === "complete") {
    const ownership = await getClaimedJob();
    if (!ownership.job) return NextResponse.json({ error: ownership.error }, { status: ownership.status });
    const storageProvider = getVideoStorageProvider();
    const directObjectStorage = storageProvider === "r2" || storageProvider === "filebase";
    const objectKey = `${ownership.job.user_id}/videos/${ownership.job.id}.mp4`;
    const expectedVideoPath = storageProvider === "r2"
      ? `r2://${objectKey}`
      : storageProvider === "filebase"
        ? `filebase://${objectKey}`
        : objectKey;
    const expectedThumbnailPath = `${ownership.job.user_id}/thumbnails/${ownership.job.id}.png`;
    if (!body.videoStoragePath || !body.thumbnailStoragePath ||
      body.videoStoragePath !== expectedVideoPath ||
      body.thumbnailStoragePath !== expectedThumbnailPath ||
      (storageProvider === "r2" && !isR2StoragePath(body.videoStoragePath)) ||
      (storageProvider === "filebase" && !isFilebaseStoragePath(body.videoStoragePath)) ||
      (directObjectStorage && (isR2StoragePath(body.thumbnailStoragePath) || isFilebaseStoragePath(body.thumbnailStoragePath)))) {
      return NextResponse.json({ error: "Invalid completed artifact paths." }, { status: 400 });
    }
    const { error } = await admin
      .from("video_generations")
      .update({
        generation_status: "completed",
        render_progress: 100,
        actual_duration_seconds: body.actualDurationSeconds ?? null,
        storyboard: body.storyboard ?? undefined,
        audio_manifest: body.audioManifest ?? null,
        video_storage_path: body.videoStoragePath ?? null,
        thumbnail_storage_path: body.thumbnailStoragePath ?? null,
        error_message: null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", body.jobId)
      .eq("worker_id", workerId)
      .in("generation_status", ["preparing_scenes", "generating_narration", "rendering", "saving"]);

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  if (body.action === "fail") {
    const ownership = await getClaimedJob();
    if (!ownership.job) return NextResponse.json({ error: ownership.error }, { status: ownership.status });
    const { error } = await admin
      .from("video_generations")
      .update({
        generation_status: "failed",
        error_message: (body.errorMessage || "Video rendering failed.").slice(0, 500),
        updated_at: new Date().toISOString(),
      })
      .eq("id", body.jobId)
      .eq("worker_id", workerId)
      .in("generation_status", ["preparing_scenes", "generating_narration", "rendering", "saving"]);

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Unsupported worker action." }, { status: 400 });
}
