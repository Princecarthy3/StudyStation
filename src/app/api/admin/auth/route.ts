import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { ADMIN_COOKIE_NAME } from "@/lib/admin-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Admin login portal is disabled; reject authentication status checks.
 */
export async function GET() {
  return NextResponse.json({ authenticated: false }, { status: 404 });
}

/**
 * Admin login is disabled.
 */
export async function POST() {
  return NextResponse.json(
    { error: "Admin login portal is disabled." },
    { status: 403 }
  );
}

/**
 * Clear any lingering admin session cookie cleanly.
 */
export async function DELETE() {
  const cookieStore = await cookies();
  cookieStore.delete(ADMIN_COOKIE_NAME);

  return NextResponse.json({
    ok: true,
    message: "Admin session ended.",
  });
}
