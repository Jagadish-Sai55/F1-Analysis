import { NextRequest, NextResponse } from "next/server";
import {
  SESSION_COOKIE_NAME,
  checkRateLimit,
  ensureConfiguredAdmin,
  findUserByEmail,
  isDatabaseError,
  normalizeEmail,
  signSessionToken,
  toSafeUser,
  verifyPassword,
} from "@/lib/auth";

export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for") || "local";
  if (!checkRateLimit(`login:${ip}`, 15, 60_000)) {
    return NextResponse.json(
      { error: "Too many login attempts. Please wait a minute." },
      { status: 429 }
    );
  }

  let body: {
    email?: string;
    password?: string;
    rememberMe?: boolean;
  };
  try {
    body = (await req.json()) as {
      email?: string;
      password?: string;
      rememberMe?: boolean;
    };
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON payload." },
      { status: 400 }
    );
  }

  const email = normalizeEmail(body.email || "");
  const password = body.password || "";
  const rememberMe = Boolean(body.rememberMe);

  if (!email || !password) {
    return NextResponse.json(
      { error: "Email and password are required." },
      { status: 400 }
    );
  }

  try {
    await ensureConfiguredAdmin();
    const user = await findUserByEmail(email);

    if (
      !user ||
      !user.passwordHash ||
      !verifyPassword(password, user.passwordHash)
    ) {
      return NextResponse.json(
        { error: "Invalid email address or password." },
        { status: 401 }
      );
    }

    const ttlDays = rememberMe ? 30 : 1;
    const token = signSessionToken(user.id, user.role, ttlDays);

    const res = NextResponse.json({ user: toSafeUser(user) });
    res.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: ttlDays * 24 * 60 * 60,
    });
    return res;
  } catch (err) {
    if (isDatabaseError(err)) {
      console.error("[auth-login] Database error:", err.message);
      return NextResponse.json(
        { error: "Authentication service is temporarily unavailable." },
        { status: 503 }
      );
    }
    console.error(
      "[auth-login] Unexpected login error:",
      err instanceof Error ? err.message : "Unknown error"
    );
    return NextResponse.json(
      { error: "Unable to complete sign in right now." },
      { status: 500 }
    );
  }
}
