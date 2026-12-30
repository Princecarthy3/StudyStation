import fs from "fs/promises";
import { deleteFilebaseObject, getFilebaseObjectKey, isFilebaseStoragePath } from "@/lib/filebase";
import { deleteR2Object, getR2ObjectKey, isR2StoragePath } from "@/lib/r2";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { generateEducationalVideoLesson } from "@/lib/video-lesson-generator";
import { normalizeVideoThemeId, type VideoThemeId } from "@/lib/video-themes";
import { DEFAULT_GEMINI_NARRATOR_VOICE, isGeminiNarratorVoice } from "@/lib/video-narrator-voices";
import {
  VIDEO_BUCKET,
  VIDEO_PUBLIC_COLUMNS,
  dispatchVideoRenderJob,
  getLocalRenderCachePaths,
  isLocalCachePath,
  isUserVideoStudioEnabled,
  serializeVideoGeneration,
  type VideoGenerationRow,
} from "@/lib/video-studio-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
type RouteContext = { params: Promise<{ id: string }> };

async function getOwnedVideo(id: string) {
  if (!uuidPattern.test(id)) {
    return { response: NextResponse.json({ error: "Video lesson not found." }, { status: 404 }) } as const;
  }

  let supabase;
  try {
    supabase = await createClient();
  } catch {
    return { response: NextResponse.json({ error: "Video Studio is not configured." }, { status: 503 }) } as const;
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !user) {
    return { response: NextResponse.json({ error: "Sign in to access this video." }, { status: 401 }) } as const;
  }

  const { data: video, error } = await supabase
    .from("video_generations")
    .select(VIDEO_PUBLIC_COLUMNS)
    .eq("id", id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (error) {
    return { response: NextResponse.json({ error: "Could not load video lesson." }, { status: 500 }) } as const;
  }
  if (!video) {
    return { response: NextResponse.json({ error: "Video lesson not found." }, { status: 404 }) } as const;
  }

  return { supabase, user, video: video as VideoGenerationRow } as const;
}

export async function GET(_request: Request, context: RouteContext) {
  const { id } = await context.params;
  const result = await getOwnedVideo(id);
  if ("response" in result) return result.response;

  const serialized = await serializeVideoGeneration(result.video, result.supabase);
  return NextResponse.json(
    { video: serialized },
    { headers: { "Cache-Control": "private, no-store" } }
  );
}

export async function POST(request: Request, context: RouteContext) {
  const { id } = await context.params;
  const result = await getOwnedVideo(id);
  if ("response" in result) return result.response;

  const allowed = await isUserVideoStudioEnabled(result.user.id, result.user.app_metadata);
  if (!allowed) {
    return NextResponse.json(
      {
        error: "Video Studio is currently disabled for your account. Ask an admin to grant you early access.",
        accessRequired: true,
      },
      { status: 403 }
    );
  }

  let body: { action?: unknown; themeId?: unknown; narratorVoice?: unknown } = {};
  try {
    body = (await request.json()) as { action?: unknown; themeId?: unknown; narratorVoice?: unknown };
  } catch {
    /* default to regenerate */
  }
  const action =
    body.action === "retry-render" || body.action === "apply-theme" ? body.action : "regenerate";
  const requestedThemeId: VideoThemeId | undefined =
    typeof body.themeId === "string" && body.themeId.trim()
      ? normalizeVideoThemeId(body.themeId)
      : undefined;
  let admin;
  try {
    admin = createAdminClient();
  } catch {
    return NextResponse.json({ error: "Server configuration missing." }, { status: 503 });
  }

  const { data: fullRow } = await admin
    .from("video_generations")
    .select("*")
    .eq("id", id)
    .eq("user_id", result.user.id)
    .single();

  if (!fullRow) {
    return NextResponse.json({ error: "Video lesson not found." }, { status: 404 });
  }

  const storyboardRecord = (fullRow.storyboard as Record<string, unknown> | null) ?? null;
  const audioManifest = fullRow.audio_manifest as { voice?: unknown } | null;
  const savedNarratorVoice =
    (isGeminiNarratorVoice(storyboardRecord?.narratorVoice) && storyboardRecord.narratorVoice) ||
    (isGeminiNarratorVoice(audioManifest?.voice) && audioManifest.voice) ||
    DEFAULT_GEMINI_NARRATOR_VOICE;
  const selectedNarratorVoice = isGeminiNarratorVoice(body.narratorVoice)
    ? body.narratorVoice
    : savedNarratorVoice;

  // If retry-render / apply-theme and storyboard already exists, update themeId if requested and re-queue without re-running AI lesson generation
  if ((action === "retry-render" || action === "apply-theme") && fullRow.storyboard) {
    const nextStoryboard = requestedThemeId
      ? { ...storyboardRecord, themeId: requestedThemeId, narratorVoice: selectedNarratorVoice }
      : { ...storyboardRecord, narratorVoice: selectedNarratorVoice };

    const { data: updated, error: updateErr } = await admin
      .from("video_generations")
      .update({
        storyboard: nextStoryboard,
        generation_status: "queued",
        render_progress: 25,
        error_message: null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", id)
      .eq("user_id", result.user.id)
      .select(VIDEO_PUBLIC_COLUMNS)
      .single();

    if (updateErr || !updated) {
      return NextResponse.json({ error: "Could not re-queue video render." }, { status: 500 });
    }

    await dispatchVideoRenderJob(id);
    return NextResponse.json({
      video: await serializeVideoGeneration(updated as VideoGenerationRow, result.supabase),
    });
  }

  // Full regenerate: generate a fresh AI lesson storyboard and re-queue rendering
  try {
    await admin
      .from("video_generations")
      .update({
        generation_status: "creating_lesson",
        render_progress: 18,
        error_message: null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", id)
      .eq("user_id", result.user.id);

    const currentThemeId = (fullRow.storyboard as { themeId?: VideoThemeId } | null)?.themeId;
    const lesson = await generateEducationalVideoLesson({
      sourceType: fullRow.source_type,
      topicOrTitle: fullRow.title,
      sourceContent: fullRow.source_type === "topic" ? undefined : fullRow.source_content || undefined,
      instructions: fullRow.instructions || undefined,
      durationTier: fullRow.selected_duration,
      themeId: requestedThemeId ?? currentThemeId ?? "auto",
    });
    const lessonStoryboard = { ...lesson.storyboard, narratorVoice: selectedNarratorVoice };

    const { data: queuedRow, error: updateErr } = await admin
      .from("video_generations")
      .update({
        title: lesson.storyboard.title.slice(0, 190),
        description: lesson.storyboard.description,
        subject: lesson.storyboard.subject,
        actual_duration_seconds: lessonStoryboard.estimatedDurationSeconds,
        storyboard: lessonStoryboard,
        model: lesson.model,
        generation_status: "queued",
        render_progress: 25,
        error_message: null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", id)
      .eq("user_id", result.user.id)
      .select(VIDEO_PUBLIC_COLUMNS)
      .single();

    if (updateErr || !queuedRow) {
      throw new Error("Could not update storyboard for regeneration.");
    }

    await dispatchVideoRenderJob(id);
    return NextResponse.json({
      video: await serializeVideoGeneration(queuedRow as VideoGenerationRow, result.supabase),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Could not regenerate video lesson.";
    await admin
      .from("video_generations")
      .update({
        generation_status: "failed",
        error_message: message.slice(0, 500),
        updated_at: new Date().toISOString(),
      })
      .eq("id", id)
      .eq("user_id", result.user.id);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  const { id } = await context.params;
  const result = await getOwnedVideo(id);
  if ("response" in result) return result.response;

  let admin;
  try {
    admin = createAdminClient();
  } catch {
    return NextResponse.json({ error: "Server deletion requires SUPABASE_SERVICE_ROLE_KEY." }, { status: 503 });
  }

  const videoPath = result.video.video_storage_path;
  try {
    if (videoPath && isR2StoragePath(videoPath)) {
      const key = getR2ObjectKey(videoPath);
      if (key !== `${result.user.id}/videos/${id}.mp4`) throw new Error("Invalid R2 video path.");
      await deleteR2Object(key);
    } else if (videoPath && isFilebaseStoragePath(videoPath)) {
      const key = getFilebaseObjectKey(videoPath);
      if (key !== `${result.user.id}/videos/${id}.mp4`) throw new Error("Invalid Filebase video path.");
      await deleteFilebaseObject(key);
    } else if (videoPath && !isLocalCachePath(videoPath)) {
      const { error } = await admin.storage.from(VIDEO_BUCKET).remove([videoPath]);
      if (error) throw new Error(error.message);
    }
    const supabasePaths = [
      result.video.thumbnail_storage_path,
      result.video.source_file_path,
    ].filter((p): p is string =>
      Boolean(p) && !isLocalCachePath(p) && !isFilebaseStoragePath(p) && !isR2StoragePath(p)
    );
    if (supabasePaths.length) {
      const { error } = await admin.storage.from(VIDEO_BUCKET).remove(supabasePaths);
      if (error) throw new Error(error.message);
    }
  } catch (err) {
    console.error("[VideoStudio] Storage cleanup failed; preserving database row:", err);
    return NextResponse.json({ error: "Could not remove stored video files." }, { status: 502 });
  }

  const localPaths = getLocalRenderCachePaths(result.user.id, id);
  await Promise.all([
    fs.rm(localPaths.mp4Path, { force: true }).catch(() => undefined),
    fs.rm(localPaths.thumbPath, { force: true }).catch(() => undefined),
  ]);

  const { error } = await admin
    .from("video_generations")
    .delete()
    .eq("id", id)
    .eq("user_id", result.user.id);

  if (error) {
    return NextResponse.json({ error: "Could not delete this video." }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
