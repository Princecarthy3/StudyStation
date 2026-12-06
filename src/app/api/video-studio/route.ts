import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getVideoTtsConfig } from "@/lib/video-tts";
import {
  VIDEO_PUBLIC_COLUMNS,
  ensureVideoStudioBucket,
  getVideoStorageMode,
  serializeVideoGeneration,
  type VideoGenerationRow,
} from "@/lib/video-studio-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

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

  // Best-effort: ensure bucket exists when service role is available (no-op if not).
  try {
    const { createAdminClient } = await import("@/lib/supabase/admin");
    await ensureVideoStudioBucket(createAdminClient());
  } catch {
    // ignore — GET still works for listing if table exists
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
  const videos = await Promise.all(rows.map((row) => serializeVideoGeneration(row, supabase)));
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
        comingSoon: true,
      },
    },
    { headers: { "Cache-Control": "private, no-store" } }
  );
}

export async function POST(request: Request) {
  void request;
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

  return NextResponse.json(
    {
      error:
        "Video Studio is coming soon. The render worker is not hosted in production yet. Generation is temporarily disabled.",
      comingSoon: true,
    },
    { status: 503 }
  );
}
