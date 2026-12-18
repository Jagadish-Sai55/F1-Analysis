import { NextRequest, NextResponse } from "next/server";
import {
  DuplicateEmailError,
  SESSION_COOKIE_NAME,
  createUser,
  ensureConfiguredAdmin,
  findUserByEmail,
  getPublicOrigin,
  isConfiguredAdminEmail,
  isDatabaseError,
  normalizeEmail,
  signSessionToken,
  updateUser,
} from "@/lib/auth";

function redirectWithClearedState(url: string): NextResponse {
  const res = NextResponse.redirect(url);
  res.cookies.set("f1_oauth_state", "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 0,
    path: "/",
  });
  return res;
}

export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get("code");
  const state = req.nextUrl.searchParams.get("state");
  const oauthError = req.nextUrl.searchParams.get("error");
  const expectedState = req.cookies.get("f1_oauth_state")?.value;

  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const origin = getPublicOrigin(req);

  if (!clientId || !clientSecret) {
    console.error("[oauth-google] Missing GOOGLE_CLIENT_ID or GOOGLE_CLIENT_SECRET");
    return redirectWithClearedState(`${origin}/login?error=google_not_configured`);
  }

  if (oauthError) {
    console.error("[oauth-google] Provider returned error:", oauthError);
    return redirectWithClearedState(`${origin}/login?error=oauth_failed`);
  }

  if (!code || !state || !expectedState || state !== expectedState) {
    console.error("[oauth-google] Invalid or missing OAuth state/code");
    return redirectWithClearedState(`${origin}/login?error=oauth_failed`);
  }

  try {
    const redirectUri = `${origin}/api/auth/google/callback`;
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: "authorization_code",
      }),
    });

    const tokenJson = (await tokenRes.json().catch(() => ({}))) as {
      access_token?: string;
      error?: string;
    };

    if (!tokenRes.ok || !tokenJson.access_token) {
      console.error("[oauth-google] Token exchange failed", {
        status: tokenRes.status,
        error: tokenJson.error || "no_access_token",
      });
      return redirectWithClearedState(`${origin}/login?error=oauth_token`);
    }

    const userInfoRes = await fetch(
      "https://www.googleapis.com/oauth2/v2/userinfo",
      {
        headers: { Authorization: `Bearer ${tokenJson.access_token}` },
      }
    );

    if (!userInfoRes.ok) {
      console.error("[oauth-google] Userinfo request failed", {
        status: userInfoRes.status,
      });
      return redirectWithClearedState(`${origin}/login?error=oauth_email`);
    }

    const profile = (await userInfoRes.json().catch(() => ({}))) as {
      email?: string;
      verified_email?: boolean;
      name?: string;
    };

    const email = normalizeEmail(profile.email || "");
    if (!email || profile.verified_email === false) {
      console.error("[oauth-google] Missing or unverified email from Google profile");
      return redirectWithClearedState(`${origin}/login?error=oauth_email`);
    }

    await ensureConfiguredAdmin();
    let user = await findUserByEmail(email);
    let needsCompletion = false;

    if (!user) {
      needsCompletion = true;
      const role = isConfiguredAdminEmail(email) ? "admin" : "user";
      try {
        user = await createUser({
          name: (profile.name || "").trim() || email.split("@")[0],
          email,
          passwordHash: null,
          role,
          provider: "google",
          favoriteTeam: "",
          favoriteDriver: "",
          favoriteCircuit: "",
          memberSince: String(new Date().getFullYear()),
          profileCompleted: false,
          predictionsCount: 0,
        });
      } catch (err) {
        if (err instanceof DuplicateEmailError) {
          user = await findUserByEmail(email);
          if (!user) throw err;
          needsCompletion = !user.profileCompleted;
        } else {
          throw err;
        }
      }
    } else {
      // Preserve existing user's role & profile, and safely promote configured admin if needed
      if (isConfiguredAdminEmail(email) && user.role !== "admin") {
        user = (await updateUser(user.id, { role: "admin" })) || user;
      }
      if (!user.profileCompleted) {
        needsCompletion = true;
      }
    }

    const token = signSessionToken(user.id, user.role, 7);
    const targetUrl = needsCompletion
      ? `${origin}/signup?complete=1`
      : `${origin}/profile`;

    const res = redirectWithClearedState(targetUrl);
    res.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 7 * 24 * 60 * 60,
    });
    return res;
  } catch (err) {
    if (isDatabaseError(err)) {
      console.error("[oauth-google] Database error during OAuth callback:", err);
      return redirectWithClearedState(`${origin}/login?error=oauth_db`);
    }
    console.error(
      "[oauth-google] Unexpected callback error:",
      err instanceof Error ? err.message : "Unknown error"
    );
    return redirectWithClearedState(`${origin}/login?error=oauth_exception`);
  }
}
