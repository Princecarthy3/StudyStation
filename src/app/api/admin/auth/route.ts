import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { ADMIN_COOKIE_NAME } from "@/lib/admin-auth";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Standalone admin login endpoint is disabled; admin access is granted via main app sign-in.
 */
export async function GET() {
  return NextResponse.json({ authenticated: false }, { status: 404 });
}

export async function POST() {
  return NextResponse.json(
    { error: "Standalone admin login is disabled. Sign in from the app login page." },
    { status: 403 }
  );
}

/**
 * Admin Logout
 */
export async function DELETE() {
  const cookieStore = await cookies();
  cookieStore.delete(ADMIN_COOKIE_NAME);

  try {
    const supabase = await createClient();
    await supabase.auth.signOut();
  } catch {
    /* non-blocking */
  }

  return NextResponse.json({
    ok: true,
    message: "Admin session ended.",
  });
}
