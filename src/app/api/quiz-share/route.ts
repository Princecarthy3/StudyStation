import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { randomBytes } from "crypto";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type QuizQuestion = {
  question: string;
  choices: string[];
  correctIndex: number;
  explanation: string;
  type?: string;
  sampleAnswer?: string;
  keyPoints?: string[];
};

function isQuizOutput(value: unknown): value is { title?: string; questions: QuizQuestion[] } {
  if (!value || typeof value !== "object") return false;
  const o = value as { questions?: unknown };
  if (!Array.isArray(o.questions) || o.questions.length < 1) return false;
  return o.questions.every((q) => {
    if (!q || typeof q !== "object") return false;
    const item = q as QuizQuestion;
    if (typeof item.question !== "string" || typeof item.explanation !== "string") return false;
    if (item.type === "short_answer") {
      return typeof item.sampleAnswer === "string" && item.sampleAnswer.trim().length > 0;
    }
    return (
      Array.isArray(item.choices) &&
      item.choices.length >= 2 &&
      Number.isInteger(item.correctIndex)
    );
  });
}

function makeToken() {
  return randomBytes(18).toString("base64url");
}

export async function POST(request: Request) {
  let supabase;
  try {
    supabase = await createClient();
  } catch {
    return NextResponse.json({ error: "Auth is not configured." }, { status: 503 });
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Sign in to share a quiz." }, { status: 401 });
  }

  const body = (await request.json().catch(() => null)) as { generationId?: string } | null;
  const generationId = body?.generationId?.trim();
  if (!generationId) {
    return NextResponse.json({ error: "generationId is required." }, { status: 400 });
  }

  const { data: generation, error } = await supabase
    .from("ai_generations")
    .select("id, owner_id, task, status, output, input_metadata, course_id, lecture_id")
    .eq("id", generationId)
    .eq("owner_id", user.id)
    .maybeSingle();

  if (error || !generation) {
    return NextResponse.json({ error: "Quiz generation not found." }, { status: 404 });
  }

  const meta = (generation.input_metadata ?? {}) as {
    action?: string;
    lectureTitle?: string;
    courseTitle?: string;
    courseCode?: string;
  };
  const isQuiz =
    generation.task === "quiz" ||
    meta.action === "quiz" ||
    (generation.output && typeof generation.output === "object" && "questions" in (generation.output as object));

  if (!isQuiz || !isQuizOutput(generation.output)) {
    return NextResponse.json({ error: "Only completed practice quizzes can be shared." }, { status: 400 });
  }

  const title =
    (typeof generation.output.title === "string" && generation.output.title.trim()) ||
    meta.lectureTitle ||
    "Practice Quiz";
  const topicLabel = (meta.lectureTitle || title).trim();
  let courseLabel =
    [meta.courseCode, meta.courseTitle].filter((part) => typeof part === "string" && part.trim()).join(" · ") ||
    "";

  // Resolve course name from courses table when available
  if (!courseLabel && generation.course_id) {
    const { data: course } = await supabase
      .from("courses")
      .select("title, code")
      .eq("id", generation.course_id)
      .maybeSingle();
    if (course) {
      courseLabel = [course.code, course.title].filter((part) => typeof part === "string" && part.trim()).join(" · ");
    }
  }

  const questionCount = generation.output.questions.length;

  // Reuse an existing active share for the same generation when possible
  const { data: existing } = await supabase
    .from("quiz_share_links")
    .select("id, token, title, play_count, created_at, topic_label, course_label, question_count")
    .eq("owner_id", user.id)
    .eq("generation_id", generationId)
    .eq("is_active", true)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (existing?.token) {
    // Best-effort backfill of topic/course for older shares
    if (!(existing as { topic_label?: string }).topic_label || !(existing as { course_label?: string }).course_label) {
      void supabase
        .from("quiz_share_links")
        .update({
          topic_label: topicLabel,
          course_label: courseLabel || null,
          question_count: questionCount,
          updated_at: new Date().toISOString(),
        })
        .eq("id", existing.id);
    }
    const origin = new URL(request.url).origin;
    return NextResponse.json({
      token: existing.token,
      url: `${origin}/q/${existing.token}`,
      title: existing.title,
      topic: (existing as { topic_label?: string }).topic_label || topicLabel,
      course: (existing as { course_label?: string }).course_label || courseLabel || null,
      playCount: existing.play_count ?? 0,
      reused: true,
    });
  }

  let admin;
  try {
    admin = createAdminClient();
  } catch {
    return NextResponse.json({ error: "Server is not configured to create share links." }, { status: 503 });
  }

  const token = makeToken();
  const { data: created, error: insertError } = await admin
    .from("quiz_share_links")
    .insert({
      token,
      owner_id: user.id,
      generation_id: generationId,
      title,
      questions: generation.output.questions,
      is_active: true,
    })
    .select("id, token, title, play_count, created_at, topic_label, course_label, question_count")
    .single();

  if (insertError || !created) {
    console.error("quiz_share_links insert failed", insertError);
    return NextResponse.json(
      {
        error:
          insertError?.message?.includes("quiz_share_links") || insertError?.code === "42P01"
            ? "Share links are not set up yet. Apply migration 20261214000000_quiz_share_links.sql in Supabase."
            : "Could not create share link.",
        setupRequired: insertError?.code === "42P01",
      },
      { status: 503 }
    );
  }

  const origin = new URL(request.url).origin;
  return NextResponse.json({
    token: created.token,
    url: `${origin}/q/${created.token}`,
    title: created.title,
    topic: created.topic_label || topicLabel,
    course: created.course_label || courseLabel || null,
    playCount: created.play_count ?? 0,
    reused: false,
  });
}
