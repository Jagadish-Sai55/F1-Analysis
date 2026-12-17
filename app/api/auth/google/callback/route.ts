import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  SESSION_COOKIE_NAME,
  getPublicOrigin,
  readUsers,
  signSessionToken,
  writeUsers,
} from "@/lib/auth";

export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get("code");
  const state = req.nextUrl.searchParams.get("state");
  const expectedState = req.cookies.get("f1_oauth_state")?.value;

  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const origin = getPublicOrigin(req);

  if (!code || !clientId || !clientSecret || !state || state !== expectedState) {
    return NextResponse.redirect(`${origin}/login?error=oauth_failed`);
  }

  try {
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: `${origin}/api/auth/google/callback`,
        grant_type: "authorization_code",
      }),
    });

    const tokenJson = (await tokenRes.json()) as { access_token?: string };
    if (!tokenJson.access_token) {
      return NextResponse.redirect(`${origin}/login?error=oauth_token`);
    }

    const userInfoRes = await fetch(
      "https://www.googleapis.com/oauth2/v2/userinfo",
      {
        headers: { Authorization: `Bearer ${tokenJson.access_token}` },
      }
    );
    const profile = (await userInfoRes.json()) as {
      email?: string;
      name?: string;
    };

    const email = (profile.email || "").trim().toLowerCase();
    if (!email) {
      return NextResponse.redirect(`${origin}/login?error=oauth_email`);
    }

    const users = readUsers();
    let user = users.find((u) => u.email.toLowerCase() === email);
    let needsCompletion = false;

    if (!user) {
      needsCompletion = true;
      user = {
        id: `usr-${crypto.randomUUID()}`,
        name: profile.name || email.split("@")[0],
        email,
        passwordHash: "",
        role: email === "njagadishsai@gmail.com" ? "admin" : "user",
        provider: "google",
        favoriteTeam: "",
        favoriteDriver: "",
        favoriteCircuit: "",
        memberSince: String(new Date().getFullYear()),
        profileCompleted: false,
        predictionsCount: 0,
      };
      users.push(user);
      writeUsers(users);
    } else if (!user.profileCompleted) {
      needsCompletion = true;
    }

    const token = signSessionToken(user.id, user.role, 7);
    const targetUrl = needsCompletion
      ? `${origin}/signup?complete=1`
      : `${origin}/profile`;
    const res = NextResponse.redirect(targetUrl);
    res.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 7 * 24 * 60 * 60,
    });
    res.cookies.set("f1_oauth_state", "", { maxAge: 0, path: "/" });
    return res;
  } catch {
    return NextResponse.redirect(`${origin}/login?error=oauth_exception`);
  }
}
