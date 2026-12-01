import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import {
  ADMIN_EMAIL,
  ADMIN_COOKIE_NAME,
  signAdminToken,
  verifyAdminCredentials,
  getAdminSession,
} from "@/lib/admin-auth";
import { createAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// In-memory rate limiting for admin authentication to mitigate brute-force attacks
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_WINDOW_MS = 15 * 60 * 1000; // 15 minutes

type AttemptTracker = {
  count: number;
  firstAttemptAt: number;
  lockedUntil?: number;
};

const failedAttemptsMap = new Map<string, AttemptTracker>();

function getClientIdentifier(request: Request): string {
  const forwardedFor = request.headers.get("x-forwarded-for");
  if (forwardedFor) {
    const firstIp = forwardedFor.split(",")[0]?.trim();
    if (firstIp) return firstIp;
  }
  return (
    request.headers.get("x-real-ip")?.trim() ||
    request.headers.get("cf-connecting-ip")?.trim() ||
    "internal-client"
  );
}

function checkRateLimit(ip: string): { allowed: boolean; retryAfterSeconds: number } {
  const now = Date.now();
  const record = failedAttemptsMap.get(ip);
  if (!record) return { allowed: true, retryAfterSeconds: 0 };

  // If locked, check if lockout is still active
  if (record.lockedUntil && record.lockedUntil > now) {
    const remaining = Math.ceil((record.lockedUntil - now) / 1000);
    return { allowed: false, retryAfterSeconds: remaining };
  }

  // If the previous window expired, reset
  if (now - record.firstAttemptAt > LOCKOUT_WINDOW_MS) {
    failedAttemptsMap.delete(ip);
    return { allowed: true, retryAfterSeconds: 0 };
  }

  return { allowed: true, retryAfterSeconds: 0 };
}

function recordFailedLogin(ip: string): void {
  const now = Date.now();
  const record = failedAttemptsMap.get(ip);
  if (!record || now - record.firstAttemptAt > LOCKOUT_WINDOW_MS) {
    failedAttemptsMap.set(ip, { count: 1, firstAttemptAt: now });
    return;
  }

  record.count += 1;
  if (record.count >= MAX_FAILED_ATTEMPTS) {
    record.lockedUntil = now + LOCKOUT_WINDOW_MS;
  }
}

function recordSuccessfulLogin(ip: string): void {
  failedAttemptsMap.delete(ip);
}

/**
 * Check current admin auth status
 */
export async function GET() {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ authenticated: false }, { status: 401 });
  }

  return NextResponse.json({
    authenticated: true,
    user: {
      email: session.email,
      role: session.role,
      issuedAt: session.issuedAt,
    },
  });
}

/**
 * Admin Login
 */
export async function POST(request: Request) {
  const clientIp = getClientIdentifier(request);

  // Check rate limit status
  const limitStatus = checkRateLimit(clientIp);
  if (!limitStatus.allowed) {
    const minutesLeft = Math.ceil(limitStatus.retryAfterSeconds / 60);
    return NextResponse.json(
      {
        error: `Too many failed attempts. Security lockout active. Please wait ${minutesLeft} minute${minutesLeft === 1 ? "" : "s"} before retrying.`,
      },
      {
        status: 429,
        headers: {
          "Retry-After": String(limitStatus.retryAfterSeconds),
        },
      }
    );
  }

  try {
    const body = (await request.json()) as { email?: string; password?: string };
    const email = body.email?.trim() || "";
    const password = body.password || "";

    if (!verifyAdminCredentials(email, password)) {
      recordFailedLogin(clientIp);
      // Small delay to mitigate rapid-fire brute forcing
      await new Promise((resolve) => setTimeout(resolve, 500));
      return NextResponse.json(
        { error: "Invalid admin credentials. Access denied." },
        { status: 401 }
      );
    }

    // Reset failed counter upon successful verification
    recordSuccessfulLogin(clientIp);

    // Generate signed admin session token
    const token = signAdminToken();
    const cookieStore = await cookies();

    // Set secure HttpOnly cookie
    cookieStore.set(ADMIN_COOKIE_NAME, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 7 * 24 * 60 * 60, // 7 days
    });

    // Also ensure Supabase Auth user is synchronized
    try {
      const adminClient = createAdminClient();
      const { data: users } = await adminClient.auth.admin.listUsers();
      const adminUser = users?.users?.find(
        (u) => u.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase()
      );
      if (adminUser) {
        // Ensure email is confirmed
        if (!adminUser.email_confirmed_at) {
          await adminClient.auth.admin.updateUserById(adminUser.id, {
            email_confirm: true,
          });
        }
      }
    } catch {
      // Non-blocking
    }

    return NextResponse.json({
      ok: true,
      user: {
        email: ADMIN_EMAIL,
        role: "super_admin",
      },
      message: "Admin authentication successful.",
    });
  } catch (err) {
    console.error("Admin auth error:", err);
    return NextResponse.json(
      { error: "Authentication service encountered an error." },
      { status: 500 }
    );
  }
}

/**
 * Admin Logout
 */
export async function DELETE() {
  const cookieStore = await cookies();
  cookieStore.delete(ADMIN_COOKIE_NAME);

  return NextResponse.json({
    ok: true,
    message: "Admin session ended.",
  });
}
