import { NextRequest, NextResponse } from "next/server";
import {
  DuplicateEmailError,
  SESSION_COOKIE_NAME,
  checkRateLimit,
  createUser,
  findUserByEmail,
  hashPassword,
  isDatabaseError,
  normalizeEmail,
  signSessionToken,
  toSafeUser,
} from "@/lib/auth";

export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for") || "local";
  if (!checkRateLimit(`signup:${ip}`, 10, 60_000)) {
    return NextResponse.json(
      { error: "Too many signup attempts. Please wait a minute." },
      { status: 429 }
    );
  }

  let body: {
    name?: string;
    email?: string;
    password?: string;
    favoriteTeam?: string;
    favoriteDriver?: string;
    favoriteCircuit?: string;
  };
  try {
    body = (await req.json()) as {
      name?: string;
      email?: string;
      password?: string;
      favoriteTeam?: string;
      favoriteDriver?: string;
      favoriteCircuit?: string;
    };
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON payload." },
      { status: 400 }
    );
  }

  const name = (body.name || "").trim();
  const email = normalizeEmail(body.email || "");
  const password = body.password || "";
  const favoriteTeam = (body.favoriteTeam || "McLaren Formula 1 Team").trim();
  const favoriteDriver = (body.favoriteDriver || "Lando Norris").trim();
  const favoriteCircuit = (
    body.favoriteCircuit || "Monza Circuit (Autodromo Nazionale Monza)"
  ).trim();

  if (!name || name.length < 2) {
    return NextResponse.json(
      { error: "Please enter your full name." },
      { status: 400 }
    );
  }
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json(
      { error: "Please enter a valid email address." },
      { status: 400 }
    );
  }
  if (password.length < 6) {
    return NextResponse.json(
      { error: "Password must be at least 6 characters." },
      { status: 400 }
    );
  }

  try {
    const existing = await findUserByEmail(email);
    if (existing) {
      return NextResponse.json(
        { error: "An account with this email already exists." },
        { status: 409 }
      );
    }

    const newUser = await createUser({
      name,
      email,
      passwordHash: hashPassword(password),
      role: "user", // Never trust client-supplied role
      provider: "credentials",
      favoriteTeam,
      favoriteDriver,
      favoriteCircuit,
      memberSince: String(new Date().getFullYear()),
      profileCompleted: true,
      predictionsCount: 0,
    });

    const token = signSessionToken(newUser.id, newUser.role, 7);
    const res = NextResponse.json({ user: toSafeUser(newUser) }, { status: 201 });
    res.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 7 * 24 * 60 * 60,
    });
    return res;
  } catch (err) {
    if (err instanceof DuplicateEmailError) {
      return NextResponse.json(
        { error: "An account with this email already exists." },
        { status: 409 }
      );
    }
    if (isDatabaseError(err)) {
      console.error("[auth-signup] Database error:", err.message);
      return NextResponse.json(
        { error: "Registration service is temporarily unavailable." },
        { status: 503 }
      );
    }
    console.error(
      "[auth-signup] Unexpected error:",
      err instanceof Error ? err.message : "Unknown error"
    );
    return NextResponse.json(
      { error: "Unable to create account right now." },
      { status: 500 }
    );
  }
}
