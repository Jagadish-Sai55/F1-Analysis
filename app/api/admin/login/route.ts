import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  SESSION_COOKIE_NAME,
  checkRateLimit,
  ensureConfiguredAdmin,
  getAdminConfig,
  isDatabaseError,
  signSessionToken,
  toSafeUser,
  verifyPassword,
} from "@/lib/auth";
import { DatabaseConfigurationError } from "@/lib/supabase";

function timingSafeStringEqual(a: string, b: string): boolean {
  const hashA = crypto.createHash("sha256").update(a, "utf8").digest();
  const hashB = crypto.createHash("sha256").update(b, "utf8").digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  if (!checkRateLimit(`admin-login:${ip}`, 8, 60_000)) {
    return NextResponse.json(
      { error: "Too many attempts. Please wait a minute and try again." },
      { status: 429 }
    );
  }

  let body: { password?: string };
  try {
    body = (await req.json()) as { password?: string };
  } catch {
    return NextResponse.json(
      { error: "Invalid request payload." },
      { status: 400 }
    );
  }

  const password = typeof body.password === "string" ? body.password : "";
  if (!password) {
    return NextResponse.json(
      { error: "Password is required." },
      { status: 400 }
    );
  }

  const { defaultPass, email, name } = getAdminConfig();

  try {
    const adminUser = await ensureConfiguredAdmin();
    let authorized = false;

    if (adminUser?.passwordHash) {
      authorized = verifyPassword(password, adminUser.passwordHash);
    } else if (defaultPass) {
      authorized = timingSafeStringEqual(password, defaultPass);
    } else {
      return NextResponse.json(
        { error: "Admin password is not configured on the server." },
        { status: 503 }
      );
    }

    if (!authorized || !adminUser) {
      return NextResponse.json(
        { error: "Invalid password." },
        { status: 401 }
      );
    }

    const token = signSessionToken(adminUser.id, "admin", 1);
    const res = NextResponse.json({ ok: true, user: toSafeUser(adminUser) });
    res.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 24 * 60 * 60,
    });
    return res;
  } catch (err) {
    if (err instanceof DatabaseConfigurationError) {
      // Allow admin access via server env ADMIN_DEFAULT_PASS if Supabase is not configured yet
      if (!defaultPass) {
        return NextResponse.json(
          { error: "Admin password is not configured on the server." },
          { status: 503 }
        );
      }
      if (!timingSafeStringEqual(password, defaultPass)) {
        return NextResponse.json(
          { error: "Invalid password." },
          { status: 401 }
        );
      }
      const token = signSessionToken("admin-env", "admin", 1);
      const res = NextResponse.json({
        ok: true,
        user: {
          id: "admin-env",
          name,
          email: email || "admin@local",
          role: "admin" as const,
          provider: "credentials" as const,
          favoriteTeam: "",
          favoriteDriver: "",
          favoriteCircuit: "",
          memberSince: String(new Date().getFullYear()),
          profileCompleted: true,
          predictionsCount: 0,
        },
      });
      res.cookies.set(SESSION_COOKIE_NAME, token, {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: 24 * 60 * 60,
      });
      return res;
    }

    if (isDatabaseError(err)) {
      return NextResponse.json(
        { error: "Authentication database is temporarily unavailable." },
        { status: 503 }
      );
    }

    console.error("[admin-login] Unexpected error:", err);
    return NextResponse.json(
      { error: "Unable to verify admin password." },
      { status: 500 }
    );
  }
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
  return res;
}
