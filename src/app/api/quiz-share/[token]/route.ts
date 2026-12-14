import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ token: string }> };

export async function GET(_request: Request, { params }: Params) {
  const { token } = await params;
  if (!token || token.length < 12) {
    return NextResponse.json({ error: "Invalid share link." }, { status: 400 });
  }

  let admin;
  try {
    admin = createAdminClient();
  } catch {
    return NextResponse.json({ error: "Quiz sharing is temporarily unavailable." }, { status: 503 });
  }

  const { data, error } = await admin
    .from("quiz_share_links")
    .select("id, token, title, questions, is_active, play_count, created_at, topic_label, course_label, question_count")
    .eq("token", token)
    .maybeSingle();

  if (error) {
    if (error.code === "42P01" || error.message?.includes("quiz_share_links")) {
      return NextResponse.json(
        { error: "Share links are not set up yet.", setupRequired: true },
        { status: 503 }
      );
    }
    return NextResponse.json({ error: "Could not load this quiz." }, { status: 500 });
  }

  if (!data || !data.is_active) {
    return NextResponse.json({ error: "This shared quiz is unavailable or was turned off." }, { status: 404 });
  }

  const questions = Array.isArray(data.questions) ? data.questions : [];
  if (questions.length < 1) {
    return NextResponse.json({ error: "This shared quiz has no questions." }, { status: 404 });
  }

  void admin
    .from("quiz_share_links")
    .update({ play_count: (data.play_count ?? 0) + 1, updated_at: new Date().toISOString() })
    .eq("id", data.id);

  return NextResponse.json(
    {
      title: data.title,
      topic: data.topic_label || data.title,
      course: data.course_label || null,
      questionCount: data.question_count || questions.length,
      questions,
      createdAt: data.created_at,
    },
    { headers: { "Cache-Control": "private, no-store" } }
  );
}
