import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/admin-auth";
import { createAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized access." }, { status: 401 });
  }

  try {
    const adminClient = createAdminClient();
    const { searchParams } = new URL(request.url);
    const userIdFilter = searchParams.get("userId")?.trim() || "";
    const statusFilter = searchParams.get("status")?.trim() || "all";
    const querySearch = searchParams.get("q")?.toLowerCase().trim() || "";
    const limit = Math.min(Math.max(Number(searchParams.get("limit") || 80), 1), 200);

    let query = adminClient
      .from("video_generations")
      .select(
        "id, user_id, title, subject, source_type, source_file_name, selected_duration, actual_duration_seconds, generation_status, render_progress, model, error_message, audio_manifest, storyboard, created_at, updated_at"
      )
      .order("created_at", { ascending: false })
      .limit(limit);

    if (userIdFilter) {
      query = query.eq("user_id", userIdFilter);
    }
    if (statusFilter !== "all") {
      query = query.eq("generation_status", statusFilter);
    }

    const { data: rows, error } = await query;
    if (error) {
      if (error.code === "42P01" || error.code === "PGRST205" || error.message?.includes("video_generations")) {
        return NextResponse.json({
          total: 0,
          summary: { total: 0, completed: 0, failed: 0, processing: 0, totalMinutes: 0 },
          videos: [],
        });
      }
      throw error;
    }

    const userIds = Array.from(new Set((rows ?? []).map((r) => r.user_id).filter(Boolean)));
    const profileMap = new Map<string, { fullName: string; university: string }>();
    const emailMap = new Map<string, string>();

    if (userIds.length > 0) {
      const [profilesRes, authRes] = await Promise.all([
        adminClient.from("profiles").select("id, full_name, university").in("id", userIds),
        adminClient.auth.admin.listUsers({ page: 1, perPage: 1000 }),
      ]);
      for (const p of profilesRes.data ?? []) {
        profileMap.set(p.id, {
          fullName: p.full_name || "Student",
          university: p.university || "—",
        });
      }
      for (const u of authRes.data?.users ?? []) {
        if (u.email) emailMap.set(u.id, u.email);
      }
    }

    let videos = (rows ?? []).map((row) => {
      const student = profileMap.get(row.user_id);
      const storyboard = (row.storyboard as { themeId?: string; scenes?: unknown[] } | null) ?? null;
      const manifest = (row.audio_manifest as { provider?: string; voice?: string; synthesizedScenes?: number; totalScenes?: number } | null) ?? null;
      return {
        id: row.id,
        userId: row.user_id,
        studentName: student?.fullName || emailMap.get(row.user_id)?.split("@")[0] || "Student",
        studentEmail: emailMap.get(row.user_id) || "—",
        studentUniversity: student?.university || "—",
        title: row.title,
        subject: row.subject || null,
        sourceType: row.source_type,
        sourceFileName: row.source_file_name || null,
        selectedDuration: row.selected_duration,
        actualDurationSeconds: row.actual_duration_seconds ?? null,
        generationStatus: row.generation_status,
        renderProgress: row.render_progress ?? 0,
        themeId: storyboard?.themeId || "auto",
        sceneCount: Array.isArray(storyboard?.scenes) ? storyboard.scenes.length : 0,
        voiceProvider: manifest?.provider || null,
        voiceName: manifest?.voice || null,
        model: row.model || null,
        errorMessage: row.error_message || null,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      };
    });

    if (querySearch) {
      videos = videos.filter(
        (v) =>
          v.title.toLowerCase().includes(querySearch) ||
          (v.subject || "").toLowerCase().includes(querySearch) ||
          v.studentName.toLowerCase().includes(querySearch) ||
          v.studentEmail.toLowerCase().includes(querySearch)
      );
    }

    const completed = videos.filter((v) => v.generationStatus === "completed").length;
    const failed = videos.filter((v) => v.generationStatus === "failed").length;
    const processing = videos.length - completed - failed;
    const totalSeconds = videos.reduce((acc, v) => acc + (v.actualDurationSeconds || 0), 0);

    return NextResponse.json({
      total: videos.length,
      summary: {
        total: videos.length,
        completed,
        failed,
        processing,
        totalMinutes: Math.round((totalSeconds / 60) * 10) / 10,
      },
      videos,
    });
  } catch (err) {
    console.error("Admin fetch video generations error:", err);
    return NextResponse.json(
      { error: "Could not retrieve video generation tracking data." },
      { status: 500 }
    );
  }
}
