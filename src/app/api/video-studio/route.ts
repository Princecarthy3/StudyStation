import crypto from "crypto";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { extractDocumentText } from "@/lib/document-extractor";
import { generateEducationalVideoLesson } from "@/lib/video-lesson-generator";
import {
  DEFAULT_GEMINI_NARRATOR_VOICE,
  getVideoTtsConfig,
  isGeminiNarratorVoice,
} from "@/lib/video-tts";
import type { VideoDurationTier, VideoSourceType } from "@/lib/video-storyboard";
import { normalizeVideoThemeId, type VideoThemeId } from "@/lib/video-themes";
import {
  DAILY_VIDEO_GENERATION_LIMIT,
  MAX_VIDEO_DOCUMENT_BYTES,
  VIDEO_BUCKET,
  VIDEO_PUBLIC_COLUMNS,
  computeVideoRequestHash,
  dispatchVideoRenderJob,
  ensureVideoStudioBucket,
  getVideoStorageMode,
  isUserVideoStudioEnabled,
  serializeVideoGeneration,
  type VideoGenerationRow,
} from "@/lib/video-studio-server";
import { canDispatchVideoJob } from "@/lib/video-worker-finalization";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ALLOWED_DOC_EXTENSIONS = new Set(["pdf", "pptx", "ppt", "docx", "doc", "txt", "md"]);
const ACTIVE_STATUSES = new Set([
  "queued",
  "analyzing",
  "creating_lesson",
  "preparing_scenes",
  "generating_narration",
  "rendering",
  "saving",
]);

function isMissingRelationError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return (
    error.code === "42P01" ||
    error.code === "PGRST205" ||
    Boolean(error.message?.includes("video_generations"))
  );
}

export async function GET() {
  let supabase;
  try {
    supabase = await createClient();
  } catch {
    return NextResponse.json(
      { error: "Video Studio is unavailable until Supabase is configured." },
      { status: 503 }
    );
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !user) {
    return NextResponse.json({ error: "Sign in to access Video Studio." }, { status: 401 });
  }

  const [videosResult, lecturesResult, coursesResult] = await Promise.all([
    supabase
      .from("video_generations")
      .select(VIDEO_PUBLIC_COLUMNS)
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(40),
    supabase
      .from("lectures")
      .select("id, title, course_id, created_at, status")
      .eq("user_id", user.id)
      .eq("status", "ready")
      .order("created_at", { ascending: false })
      .limit(60),
    supabase
      .from("courses")
      .select("id, title, code, color, archived")
      .eq("user_id", user.id)
      .eq("archived", false)
      .order("title", { ascending: true }),
  ]);

  if (videosResult.error) {
    if (isMissingRelationError(videosResult.error)) {
      return NextResponse.json(
        {
          error:
            "Video Studio database table is not created yet. Apply migration 20261203000000_video_studio.sql.",
          setupRequired: true,
        },
        { status: 503 }
      );
    }
    return NextResponse.json(
      { error: "Could not load your Video Studio library." },
      { status: 500 }
    );
  }

  const rows = (videosResult.data ?? []) as VideoGenerationRow[];
  const [videos, videoStudioEnabled] = await Promise.all([
    Promise.all(rows.map((row) => serializeVideoGeneration(row, supabase))),
    isUserVideoStudioEnabled(user.id, user.app_metadata),
  ]);
  const ttsConfig = getVideoTtsConfig();

  return NextResponse.json(
    {
      videos,
      lectures: lecturesResult.data ?? [],
      courses: coursesResult.data ?? [],
      capabilities: {
        ttsConfigured: ttsConfig.configured,
        ttsProvider: ttsConfig.provider,
        remoteWorkerConfigured: Boolean(process.env.VIDEO_WORKER_URL?.trim()),
        storageMode: getVideoStorageMode(),
        videoStudioEnabled,
      },
    },
    { headers: { "Cache-Control": "private, no-store" } }
  );
}

export async function POST(request: Request) {
  let supabase;
  try {
    supabase = await createClient();
  } catch {
    return NextResponse.json(
      { error: "Video Studio is unavailable until Supabase is configured." },
      { status: 503 }
    );
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !user) {
    return NextResponse.json({ error: "Sign in to generate educational videos." }, { status: 401 });
  }

  const allowed = await isUserVideoStudioEnabled(user.id, user.app_metadata);
  if (!allowed) {
    return NextResponse.json(
      {
        error: "Video Studio is currently disabled for your account. Ask an admin to grant you early access.",
        accessRequired: true,
      },
      { status: 403 }
    );
  }

  let admin;
  try {
    admin = createAdminClient();
  } catch {
    return NextResponse.json(
      { error: "Server video job storage requires SUPABASE_SERVICE_ROLE_KEY." },
      { status: 503 }
    );
  }

  // Parse either multipart/form-data (for file upload) or JSON (for topic / existing lecture)
  const contentType = request.headers.get("content-type") || "";
  let sourceType: VideoSourceType = "topic";
  let topic = "";
  let instructions = "";
  let selectedDuration: VideoDurationTier = "short";
  let themeId: VideoThemeId | "auto" = "auto";
  let narratorVoice = DEFAULT_GEMINI_NARRATOR_VOICE;
  let courseId: string | null = null;
  let lectureId: string | null = null;
  let uploadedFile: File | null = null;
  let forceRegenerate = false;

  if (contentType.includes("multipart/form-data")) {
    let formData: FormData;
    try {
      formData = await request.formData();
    } catch {
      return NextResponse.json({ error: "Invalid file upload payload." }, { status: 400 });
    }
    const rawSourceType = String(formData.get("sourceType") || "document");
    sourceType =
      rawSourceType === "document" || rawSourceType === "lecture" ? rawSourceType : "topic";
    topic = String(formData.get("topic") || "").trim();
    instructions = String(formData.get("instructions") || "").trim();
    const dur = String(formData.get("selectedDuration") || "short");
    selectedDuration = dur === "medium" || dur === "detailed" ? dur : "short";
    const rawTheme = String(formData.get("themeId") || "auto").trim().toLowerCase();
    themeId = rawTheme === "auto" || !rawTheme ? "auto" : normalizeVideoThemeId(rawTheme);
    const requestedVoice = String(formData.get("narratorVoice") || "");
    narratorVoice = isGeminiNarratorVoice(requestedVoice) ? requestedVoice : DEFAULT_GEMINI_NARRATOR_VOICE;
    const rawCourseId = String(formData.get("courseId") || "").trim();
    courseId = uuidPattern.test(rawCourseId) ? rawCourseId : null;
    const rawLectureId = String(formData.get("lectureId") || "").trim();
    lectureId = uuidPattern.test(rawLectureId) ? rawLectureId : null;
    forceRegenerate = String(formData.get("forceRegenerate") || "") === "true";
    const fileEntry = formData.get("file");
    if (fileEntry instanceof File && fileEntry.size > 0) {
      uploadedFile = fileEntry;
      sourceType = "document";
    }
  } else {
    let body: Record<string, unknown>;
    try {
      body = (await request.json()) as Record<string, unknown>;
    } catch {
      return NextResponse.json({ error: "Invalid JSON request body." }, { status: 400 });
    }
    const rawSourceType = typeof body.sourceType === "string" ? body.sourceType : "topic";
    if (rawSourceType !== "topic" && rawSourceType !== "lecture") {
      return NextResponse.json(
        { error: "Select a valid generation mode (topic, lecture, or document upload)." },
        { status: 400 }
      );
    }
    sourceType = rawSourceType;
    topic = typeof body.topic === "string" ? body.topic.trim() : "";
    instructions = typeof body.instructions === "string" ? body.instructions.trim() : "";
    const dur = typeof body.selectedDuration === "string" ? body.selectedDuration : "short";
    selectedDuration = dur === "medium" || dur === "detailed" ? dur : "short";
    const rawTheme = typeof body.themeId === "string" ? body.themeId.trim().toLowerCase() : "auto";
    themeId = rawTheme === "auto" || !rawTheme ? "auto" : normalizeVideoThemeId(rawTheme);
    narratorVoice = isGeminiNarratorVoice(body.narratorVoice)
      ? body.narratorVoice
      : DEFAULT_GEMINI_NARRATOR_VOICE;
    courseId = typeof body.courseId === "string" && uuidPattern.test(body.courseId) ? body.courseId : null;
    lectureId =
      typeof body.lectureId === "string" && uuidPattern.test(body.lectureId) ? body.lectureId : null;
    forceRegenerate = body.forceRegenerate === true;
  }

  if (instructions.length > 600) {
    return NextResponse.json(
      { error: "Keep optional learning instructions under 600 characters." },
      { status: 400 }
    );
  }

  if (courseId) {
    const { data: ownedCourse } = await supabase
      .from("courses")
      .select("id")
      .eq("id", courseId)
      .eq("user_id", user.id)
      .maybeSingle();
    if (!ownedCourse) {
      return NextResponse.json({ error: "Selected course was not found." }, { status: 404 });
    }
  }

  // Validate source mode inputs
  let sourceTitle = topic;
  let sourceText = "";
  let fileBuffer: Buffer | null = null;
  let fileName: string | null = null;
  let fileExt = "";
  let requestSourceKey = topic;

  if (sourceType === "topic") {
    if (topic.length < 3 || topic.length > 240) {
      return NextResponse.json(
        { error: "Enter a topic between 3 and 240 characters." },
        { status: 400 }
      );
    }
  } else if (sourceType === "document") {
    if (!uploadedFile) {
      return NextResponse.json(
        { error: "Upload a PDF, PowerPoint (.pptx), Word (.docx), or text file." },
        { status: 400 }
      );
    }
    if (uploadedFile.size > MAX_VIDEO_DOCUMENT_BYTES) {
      return NextResponse.json(
        { error: "Uploaded documents must be 25 MB or smaller." },
        { status: 413 }
      );
    }

    fileName = uploadedFile.name.trim().replace(/[\\/\u0000-\u001f]/g, "_").slice(0, 180) || "study-material";
    fileExt = fileName.includes(".") ? fileName.split(".").pop()?.toLowerCase() || "" : "";
    if (!ALLOWED_DOC_EXTENSIONS.has(fileExt)) {
      return NextResponse.json(
        { error: "Supported formats: PDF, PowerPoint (.pptx), Word (.docx), and TXT/Markdown." },
        { status: 400 }
      );
    }

    fileBuffer = Buffer.from(await uploadedFile.arrayBuffer());
    const fileDigest = crypto.createHash("sha256").update(fileBuffer).digest("hex");
    requestSourceKey = `doc:${fileDigest}:${topic}`;
    if (!sourceTitle) {
      sourceTitle = fileName.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim().slice(0, 140) || "Uploaded Lesson";
    }
  } else if (sourceType === "lecture") {
    if (!lectureId) {
      return NextResponse.json({ error: "Choose one of your saved lectures." }, { status: 400 });
    }
    const { data: lecture, error: lecError } = await supabase
      .from("lectures")
      .select("id, title, transcript, course_id")
      .eq("id", lectureId)
      .eq("user_id", user.id)
      .maybeSingle();
    if (lecError || !lecture) {
      return NextResponse.json({ error: "Lecture not found." }, { status: 404 });
    }
    if (!lecture.transcript || lecture.transcript.trim().length < 20) {
      return NextResponse.json(
        { error: "This lecture does not have enough extracted content yet." },
        { status: 422 }
      );
    }
    sourceTitle = topic || lecture.title;
    sourceText = lecture.transcript;
    courseId = courseId ?? lecture.course_id;
    requestSourceKey = `lecture:${lecture.id}:${topic}`;
  }

  // Enforce per-user 24-hour generation limit
  const dayAgoIso = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const { count: recentCount, error: countError } = await admin
    .from("video_generations")
    .select("id", { count: "exact", head: true })
    .eq("user_id", user.id)
    .gte("created_at", dayAgoIso);

  if (countError) {
    if (isMissingRelationError(countError)) {
      return NextResponse.json(
        {
          error:
            "Video Studio database table is not created yet. Apply migration 20261203000000_video_studio.sql.",
        },
        { status: 503 }
      );
    }
    return NextResponse.json({ error: "Could not verify your generation quota." }, { status: 500 });
  }

  if ((recentCount ?? 0) >= DAILY_VIDEO_GENERATION_LIMIT) {
    return NextResponse.json(
      {
        error: `Daily limit of ${DAILY_VIDEO_GENERATION_LIMIT} video lessons reached. Please try again later.`,
      },
      { status: 429 }
    );
  }

  // Duplicate request prevention (same user + source + instructions + duration)
  const requestHash = computeVideoRequestHash({
    userId: user.id,
    sourceType,
    sourceKey: requestSourceKey,
    instructions,
    selectedDuration,
    narratorVoice,
  });

  if (!forceRegenerate) {
    const { data: existingDup } = await admin
      .from("video_generations")
      .select(VIDEO_PUBLIC_COLUMNS)
      .eq("user_id", user.id)
      .eq("request_hash", requestHash)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (existingDup) {
      const dupRow = existingDup as VideoGenerationRow;
      const ageMs = Date.now() - new Date(dupRow.created_at).getTime();
      if (ACTIVE_STATUSES.has(dupRow.generation_status) || (dupRow.generation_status === "completed" && ageMs < 10 * 60 * 1000)) {
        const serialized = await serializeVideoGeneration(dupRow, supabase);
        return NextResponse.json({ video: serialized, deduplicated: true }, { status: 200 });
      }
    }
  }

  const storageMode = getVideoStorageMode();

  // Only ensure private bucket when cloud bucket storage is explicitly enabled
  if (storageMode !== "device-cache") {
    try {
      await ensureVideoStudioBucket(admin);
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : "Video storage unavailable." },
        { status: 503 }
      );
    }
  }

  // Create initial record in analyzing state
  const { data: createdJob, error: insertError } = await admin
    .from("video_generations")
    .insert({
      user_id: user.id,
      course_id: courseId,
      lecture_id: lectureId,
      title: sourceTitle.slice(0, 190),
      source_type: sourceType,
      source_content: sourceType === "topic" ? topic : null,
      source_file_name: fileName,
      instructions: instructions || null,
      selected_duration: selectedDuration,
      generation_status: "analyzing",
      render_progress: 5,
      request_hash: requestHash,
    })
    .select(VIDEO_PUBLIC_COLUMNS)
    .single();

  if (insertError || !createdJob) {
    console.error("Failed to create video generation job", insertError);
    return NextResponse.json(
      { error: "Could not start the video generation job." },
      { status: 500 }
    );
  }

  const jobId = createdJob.id as string;

  try {
    let sourceFilePath: string | null = null;

    if (sourceType === "document" && fileBuffer && fileName) {
      const extracted = await extractDocumentText(fileBuffer, fileName, uploadedFile?.type);
      sourceText = extracted.text;

      if (storageMode !== "device-cache") {
        sourceFilePath = `${user.id}/sources/${jobId}${fileExt ? `.${fileExt}` : ""}`;
        await admin.storage.from(VIDEO_BUCKET).upload(sourceFilePath, fileBuffer, {
          contentType: uploadedFile?.type || "application/octet-stream",
          upsert: true,
        });
      }
    }

    // Update status to creating_lesson
    await admin
      .from("video_generations")
      .update({
        generation_status: "creating_lesson",
        render_progress: 18,
        source_file_path: sourceFilePath,
        source_content: (sourceText || topic).slice(0, 200_000),
        updated_at: new Date().toISOString(),
      })
      .eq("id", jobId)
      .eq("user_id", user.id);

    let courseContext = "";
    if (courseId) {
      const { data: courseRow } = await supabase
        .from("courses")
        .select("code, title")
        .eq("id", courseId)
        .eq("user_id", user.id)
        .maybeSingle();
      if (courseRow) {
        courseContext = `${courseRow.code} · ${courseRow.title}`;
      }
    }

    const lesson = await generateEducationalVideoLesson({
      sourceType,
      topicOrTitle: sourceTitle,
      sourceContent: sourceText || undefined,
      instructions: instructions || undefined,
      durationTier: selectedDuration,
      themeId,
      courseContext,
    });

    // Save storyboard and mark queued for Remotion worker
    const { data: queuedRow, error: updateError } = await admin
      .from("video_generations")
      .update({
        title: lesson.storyboard.title.slice(0, 190),
        description: lesson.storyboard.description,
        subject: lesson.storyboard.subject,
        actual_duration_seconds: lesson.storyboard.estimatedDurationSeconds,
        storyboard: { ...lesson.storyboard, narratorVoice },
        model: lesson.model,
        generation_status: "queued",
        render_progress: 25,
        updated_at: new Date().toISOString(),
      })
      .eq("id", jobId)
      .eq("user_id", user.id)
      .select(VIDEO_PUBLIC_COLUMNS)
      .single();

    if (updateError || !queuedRow) {
      throw new Error("Could not save the generated lesson storyboard.");
    }

    if (!canDispatchVideoJob((queuedRow as VideoGenerationRow).user_id, user.id)) {
      throw new Error("You are not authorized to dispatch this video job.");
    }

    // Dispatch to remote worker webhook or local dev background worker
    await dispatchVideoRenderJob(jobId);

    const serialized = await serializeVideoGeneration(queuedRow as VideoGenerationRow, supabase);
    return NextResponse.json({ video: serialized }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Lesson generation failed.";
    await admin
      .from("video_generations")
      .update({
        generation_status: "failed",
        error_message: message.slice(0, 500),
        updated_at: new Date().toISOString(),
      })
      .eq("id", jobId)
      .eq("user_id", user.id);

    return NextResponse.json({ error: message, jobId }, { status: 500 });
  }
}
