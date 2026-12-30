import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/admin-auth";
import { createAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isMissingVideoAccessColumn(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  return (
    error.code === "42703" ||
    error.code === "PGRST204" ||
    Boolean(error.message?.includes("video_studio_enabled"))
  );
}

export async function GET(request: Request) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized access." }, { status: 401 });
  }

  try {
    const adminClient = createAdminClient();
    const { searchParams } = new URL(request.url);
    const query = searchParams.get("q")?.toLowerCase().trim() || "";
    const filter = searchParams.get("filter") || "all"; // all | onboarded | pending | video-enabled

    let videoStudioMigrationRequired = false;
    const baseProfileCols =
      "id, full_name, university, degree, country_code, country_name, academic_level, current_semester, onboarding_complete, onboarding_step, created_at, updated_at";

    // Fetch profiles, auth users, lecture counts, and video counts in parallel
    const [initialProfilesRes, authUsersRes, lecturesRes, videosRes] = await Promise.all([
      adminClient
        .from("profiles")
        .select(`${baseProfileCols}, video_studio_enabled`)
        .order("created_at", { ascending: false }),
      adminClient.auth.admin.listUsers({ page: 1, perPage: 1000 }),
      adminClient.from("lectures").select("id, user_id"),
      adminClient.from("video_generations").select("id, user_id, generation_status"),
    ]);

    let profiles: Array<Record<string, unknown>> = (initialProfilesRes.data ?? []) as Array<Record<string, unknown>>;
    if (initialProfilesRes.error && isMissingVideoAccessColumn(initialProfilesRes.error)) {
      const fallbackProfilesRes = await adminClient
        .from("profiles")
        .select(baseProfileCols)
        .order("created_at", { ascending: false });
      profiles = (fallbackProfilesRes.data ?? []) as Array<Record<string, unknown>>;
    }

    // Map lecture counts by user
    const lectureCounts = new Map<string, number>();
    if (lecturesRes.data) {
      for (const l of lecturesRes.data) {
        lectureCounts.set(l.user_id, (lectureCounts.get(l.user_id) || 0) + 1);
      }
    }

    // Map video counts by user
    const videoCounts = new Map<string, number>();
    const completedVideoCounts = new Map<string, number>();
    if (!videosRes.error && videosRes.data) {
      for (const v of videosRes.data) {
        videoCounts.set(v.user_id, (videoCounts.get(v.user_id) || 0) + 1);
        if (v.generation_status === "completed") {
          completedVideoCounts.set(v.user_id, (completedVideoCounts.get(v.user_id) || 0) + 1);
        }
      }
    }

    // Map profiles by ID
    const profilesMap = new Map(profiles.map((p) => [String(p.id), p]));
    const handledProfileIds = new Set<string>();

    const authUsers = authUsersRes.data?.users ?? [];
    type StudentRecord = {
      id: string;
      fullName: string;
      email: string;
      university: string;
      degree: string;
      academicLevel: string;
      countryName: string;
      countryCode: string | null;
      currentSemester: string | null;
      onboardingComplete: boolean;
      workspaceTourCompleted: boolean;
      videoStudioEnabled: boolean;
      lecturesCount: number;
      videosCount: number;
      completedVideosCount: number;
      lastSignIn: string | null;
      emailConfirmed: boolean;
      createdAt: string;
      updatedAt: string;
    };

    const studentList: StudentRecord[] = [];

    // 1. Process all auth accounts
    for (const authUser of authUsers) {
      handledProfileIds.add(authUser.id);
      const profile = profilesMap.get(authUser.id);

      if (profile) {
        const authVideoFlag = (authUser.app_metadata as { video_studio_enabled?: unknown } | undefined)?.video_studio_enabled;
        studentList.push({
          id: String(profile.id),
          fullName:
            (typeof profile.full_name === "string" && profile.full_name) ||
            authUser.user_metadata?.full_name ||
            authUser.user_metadata?.name ||
            "Student",
          email: authUser.email || "No email",
          university: (typeof profile.university === "string" && profile.university) || "Not specified",
          degree: (typeof profile.degree === "string" && profile.degree) || "Not specified",
          academicLevel: (typeof profile.academic_level === "string" && profile.academic_level) || "Not specified",
          countryName: (typeof profile.country_name === "string" && profile.country_name) || "Unknown",
          countryCode: typeof profile.country_code === "string" ? profile.country_code : null,
          currentSemester: typeof profile.current_semester === "string" ? profile.current_semester : null,
          onboardingComplete: Boolean(profile.onboarding_complete),
          workspaceTourCompleted: Boolean(profile.onboarding_complete),
          videoStudioEnabled:
            typeof authVideoFlag === "boolean"
              ? authVideoFlag
              : Boolean(profile.video_studio_enabled),
          lecturesCount: lectureCounts.get(String(profile.id)) || 0,
          videosCount: videoCounts.get(String(profile.id)) || 0,
          completedVideosCount: completedVideoCounts.get(String(profile.id)) || 0,
          lastSignIn: authUser.last_sign_in_at || null,
          emailConfirmed: Boolean(authUser.email_confirmed_at),
          createdAt: String(profile.created_at || authUser.created_at),
          updatedAt: String(profile.updated_at || authUser.created_at),
        });
      } else {
        const authVideoFlag = (authUser.app_metadata as { video_studio_enabled?: unknown } | undefined)?.video_studio_enabled;
        // Registered auth account without a profile row yet
        studentList.push({
          id: authUser.id,
          fullName: authUser.user_metadata?.full_name || authUser.user_metadata?.name || authUser.email?.split("@")[0] || "New Student",
          email: authUser.email || "No email",
          university: "Pending Setup",
          degree: "—",
          academicLevel: "—",
          countryName: "—",
          countryCode: null,
          currentSemester: null,
          onboardingComplete: false,
          workspaceTourCompleted: false,
          videoStudioEnabled: Boolean(authVideoFlag),
          lecturesCount: lectureCounts.get(authUser.id) || 0,
          videosCount: videoCounts.get(authUser.id) || 0,
          completedVideosCount: completedVideoCounts.get(authUser.id) || 0,
          lastSignIn: authUser.last_sign_in_at || null,
          emailConfirmed: Boolean(authUser.email_confirmed_at),
          createdAt: authUser.created_at,
          updatedAt: authUser.created_at,
        });
      }
    }

    // 2. Include any profile rows that might not be in auth list
    for (const profile of profiles) {
      const profileId = String(profile.id);
      if (!handledProfileIds.has(profileId)) {
        studentList.push({
          id: profileId,
          fullName: (typeof profile.full_name === "string" && profile.full_name) || "Student",
          email: "No linked auth email",
          university: (typeof profile.university === "string" && profile.university) || "Not specified",
          degree: (typeof profile.degree === "string" && profile.degree) || "Not specified",
          academicLevel: (typeof profile.academic_level === "string" && profile.academic_level) || "Not specified",
          countryName: (typeof profile.country_name === "string" && profile.country_name) || "Unknown",
          countryCode: typeof profile.country_code === "string" ? profile.country_code : null,
          currentSemester: typeof profile.current_semester === "string" ? profile.current_semester : null,
          onboardingComplete: Boolean(profile.onboarding_complete),
          workspaceTourCompleted: Boolean(profile.onboarding_complete),
          videoStudioEnabled: Boolean(profile.video_studio_enabled),
          lecturesCount: lectureCounts.get(profileId) || 0,
          videosCount: videoCounts.get(profileId) || 0,
          completedVideosCount: completedVideoCounts.get(profileId) || 0,
          lastSignIn: null,
          emailConfirmed: false,
          createdAt: String(profile.created_at || new Date().toISOString()),
          updatedAt: String(profile.updated_at || new Date().toISOString()),
        });
      }
    }

    const videoEnabledCount = studentList.filter((u) => u.videoStudioEnabled).length;

    // Sort by created date descending
    let users = studentList.sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );

    // Apply filtering
    if (filter === "onboarded") {
      users = users.filter((u) => u.onboardingComplete);
    } else if (filter === "pending") {
      users = users.filter((u) => !u.onboardingComplete);
    } else if (filter === "video-enabled") {
      users = users.filter((u) => u.videoStudioEnabled);
    }

    // Apply search query
    if (query) {
      users = users.filter(
        (u) =>
          u.fullName.toLowerCase().includes(query) ||
          u.email.toLowerCase().includes(query) ||
          u.university.toLowerCase().includes(query) ||
          u.countryName.toLowerCase().includes(query)
      );
    }

    return NextResponse.json({
      total: users.length,
      videoEnabledCount,
      videoStudioMigrationRequired,
      users,
    });
  } catch (err) {
    console.error("Admin fetch users failed:", err);
    return NextResponse.json(
      { error: "Could not retrieve student accounts." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized access." }, { status: 401 });
  }

  let body: { userId?: unknown; videoStudioEnabled?: unknown };
  try {
    body = (await request.json()) as { userId?: unknown; videoStudioEnabled?: unknown };
  } catch {
    return NextResponse.json({ error: "Invalid JSON request body." }, { status: 400 });
  }

  if (typeof body.userId !== "string" || !uuidPattern.test(body.userId.trim())) {
    return NextResponse.json({ error: "Valid userId is required." }, { status: 400 });
  }
  if (typeof body.videoStudioEnabled !== "boolean") {
    return NextResponse.json({ error: "videoStudioEnabled must be true or false." }, { status: 400 });
  }

  const userId = body.userId.trim();
  const enabled = body.videoStudioEnabled;

  try {
    const adminClient = createAdminClient();
    const { data: authRes, error: authErr } = await adminClient.auth.admin.getUserById(userId);
    if (authErr || !authRes?.user) {
      return NextResponse.json({ error: "Student account not found." }, { status: 404 });
    }

    const currentAppMeta = (authRes.user.app_metadata ?? {}) as Record<string, unknown>;
    const { error: authUpdateErr } = await adminClient.auth.admin.updateUserById(userId, {
      app_metadata: {
        ...currentAppMeta,
        video_studio_enabled: enabled,
      },
    });
    if (authUpdateErr) {
      return NextResponse.json({ error: "Could not save Video Studio access permission." }, { status: 500 });
    }

    // Best-effort sync to profiles.video_studio_enabled if the column migration has been applied.
    const { data: existingProfile, error: lookupError } = await adminClient
      .from("profiles")
      .select("id")
      .eq("id", userId)
      .maybeSingle();

    if (!lookupError) {
      if (existingProfile) {
        const { error: updateError } = await adminClient
          .from("profiles")
          .update({
            video_studio_enabled: enabled,
            updated_at: new Date().toISOString(),
          })
          .eq("id", userId);

        if (updateError && !isMissingVideoAccessColumn(updateError)) {
          console.warn("Profile video_studio_enabled sync warning:", updateError.message);
        }
      } else {
        const fallbackName =
          String(
            authRes.user.user_metadata?.full_name ||
              authRes.user.user_metadata?.name ||
              authRes.user.email?.split("@")[0] ||
              "Student"
          ).trim() || "Student";

        const { error: insertError } = await adminClient.from("profiles").insert({
          id: userId,
          full_name: fallbackName,
          timezone: "UTC",
          video_studio_enabled: enabled,
        });

        if (insertError && !isMissingVideoAccessColumn(insertError)) {
          console.warn("Profile creation video_studio_enabled sync warning:", insertError.message);
        }
      }
    }

    return NextResponse.json({
      success: true,
      userId,
      videoStudioEnabled: enabled,
    });
  } catch (err) {
    console.error("Admin toggle video access failed:", err);
    return NextResponse.json(
      { error: "Could not update Video Studio access." },
      { status: 500 }
    );
  }
}
