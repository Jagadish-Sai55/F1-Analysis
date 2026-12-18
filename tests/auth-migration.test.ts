import assert from "node:assert/strict";
import { register } from "node:module";
import { afterEach, beforeEach, describe, it } from "node:test";
import { pathToFileURL } from "node:url";

register(pathToFileURL(`${process.cwd()}/tests/register-loader.mjs`).href);

const { NextRequest } = await import("next/server");
const { __setMockCookies } = (await import("next/headers")) as unknown as {
  __setMockCookies: (entries: Record<string, string>) => void;
};
const { setSupabaseClientForTesting } = await import("../lib/supabase");
const {
  SESSION_COOKIE_NAME,
  signSessionToken,
  verifySessionToken,
  hashPassword,
} = await import("../lib/auth");
const { createMockSupabase } = await import("./mock-supabase");

const signupRoute = await import("../app/api/auth/signup/route");
const loginRoute = await import("../app/api/auth/login/route");
const meRoute = await import("../app/api/auth/me/route");
const googleCallbackRoute = await import("../app/api/auth/google/callback/route");
const bookmarksRoute = await import("../app/api/bookmarks/route");
const adminUsersRoute = await import("../app/api/admin/users/route");

function makeJsonReq(
  url: string,
  method: string,
  body?: unknown,
  ip = "10.0.0.1"
): InstanceType<typeof NextRequest> {
  return new NextRequest(url, {
    method,
    headers: {
      "content-type": "application/json",
      "x-forwarded-for": ip,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

describe("F1 Analysis Authentication & Database Migration", () => {
  let mockDb: ReturnType<typeof createMockSupabase>;
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    process.env.APP_URL = "https://f1-analysis-mu.vercel.app";
    process.env.AUTH_SECRET = "test-secret-key-at-least-32-characters-long";
    process.env.GOOGLE_CLIENT_ID = "test-google-client-id";
    process.env.GOOGLE_CLIENT_SECRET = "test-google-client-secret";
    process.env.ADMIN_EMAIL = "admin@f1analysis.test";
    process.env.ADMIN_DEFAULT_PASS = "AdminPass123!";
    process.env.ADMIN_NAME = "Race Control Admin";

    mockDb = createMockSupabase();
    setSupabaseClientForTesting(mockDb.client);
    __setMockCookies({});
  });

  afterEach(() => {
    setSupabaseClientForTesting(null);
    globalThis.fetch = originalFetch;
    __setMockCookies({});
  });

  it("1 & 2. New user signup succeeds and duplicate signup is rejected (409)", async () => {
    const res1 = await signupRoute.POST(
      makeJsonReq(
        "https://f1-analysis-mu.vercel.app/api/auth/signup",
        "POST",
        {
          name: "Charles Leclerc",
          email: "Charles@Ferrari.com",
          password: "password123",
          role: "admin", // must be ignored
          favoriteTeam: "Scuderia Ferrari HP",
          favoriteDriver: "Charles Leclerc",
          favoriteCircuit: "Circuit de Monaco",
        },
        "10.0.1.1"
      )
    );
    assert.equal(res1.status, 201);
    const data1 = await res1.json();
    assert.equal(data1.user.email, "charles@ferrari.com");
    assert.equal(data1.user.role, "user");
    assert.equal(data1.user.passwordHash, undefined);
    assert.ok(res1.cookies.get(SESSION_COOKIE_NAME)?.value);

    const res2 = await signupRoute.POST(
      makeJsonReq(
        "https://f1-analysis-mu.vercel.app/api/auth/signup",
        "POST",
        {
          name: "Charles Duplicate",
          email: "charles@ferrari.com",
          password: "password123",
        },
        "10.0.1.2"
      )
    );
    assert.equal(res2.status, 409);
  });

  it("3 & 4. Correct password login succeeds and incorrect password login returns 401", async () => {
    await signupRoute.POST(
      makeJsonReq(
        "https://f1-analysis-mu.vercel.app/api/auth/signup",
        "POST",
        {
          name: "Lando Norris",
          email: "lando@mclaren.com",
          password: "secret-lap-time",
        },
        "10.0.2.1"
      )
    );

    const okRes = await loginRoute.POST(
      makeJsonReq(
        "https://f1-analysis-mu.vercel.app/api/auth/login",
        "POST",
        {
          email: "LANDO@mclaren.com",
          password: "secret-lap-time",
          rememberMe: true,
        },
        "10.0.2.2"
      )
    );
    assert.equal(okRes.status, 200);
    const okData = await okRes.json();
    assert.equal(okData.user.email, "lando@mclaren.com");
    assert.equal(okData.user.passwordHash, undefined);
    assert.ok(okRes.cookies.get(SESSION_COOKIE_NAME)?.value);

    const badRes = await loginRoute.POST(
      makeJsonReq(
        "https://f1-analysis-mu.vercel.app/api/auth/login",
        "POST",
        {
          email: "lando@mclaren.com",
          password: "wrong-password",
        },
        "10.0.2.3"
      )
    );
    assert.equal(badRes.status, 401);
  });

  it("5. Admin login initializes configured admin idempotently without overwriting password", async () => {
    const res1 = await loginRoute.POST(
      makeJsonReq(
        "https://f1-analysis-mu.vercel.app/api/auth/login",
        "POST",
        {
          email: "ADMIN@f1analysis.test",
          password: "AdminPass123!",
        },
        "10.0.3.1"
      )
    );
    assert.equal(res1.status, 200);
    const data1 = await res1.json();
    assert.equal(data1.user.role, "admin");
    assert.equal(mockDb.state.users.length, 1);

    // Simulate admin password changed in DB; repeated login with old default must NOT reset it
    mockDb.state.users[0].password_hash = hashPassword("RotatedAdminPass999!");
    const res2 = await loginRoute.POST(
      makeJsonReq(
        "https://f1-analysis-mu.vercel.app/api/auth/login",
        "POST",
        {
          email: "admin@f1analysis.test",
          password: "AdminPass123!",
        },
        "10.0.3.2"
      )
    );
    assert.equal(res2.status, 401);
    assert.equal(mockDb.state.users.length, 1);
  });

  it("6 & 7. Admin role authorization allows admins and denies normal users (even with tampered token)", async () => {
    await signupRoute.POST(
      makeJsonReq(
        "https://f1-analysis-mu.vercel.app/api/auth/signup",
        "POST",
        {
          name: "Normal User",
          email: "normal@f1.test",
          password: "password123",
        },
        "10.0.4.1"
      )
    );
    const normalUserId = String(mockDb.state.users[0].id);

    // Even if a token claims role: "admin", DB role is "user" so admin route must deny
    const forgedRoleToken = signSessionToken(normalUserId, "admin", 1);
    __setMockCookies({ [SESSION_COOKIE_NAME]: forgedRoleToken });
    const deniedRes = await adminUsersRoute.GET();
    assert.equal(deniedRes.status, 403);

    // Real admin login succeeds on admin route
    await loginRoute.POST(
      makeJsonReq(
        "https://f1-analysis-mu.vercel.app/api/auth/login",
        "POST",
        {
          email: "admin@f1analysis.test",
          password: "AdminPass123!",
        },
        "10.0.4.2"
      )
    );
    const adminRow = mockDb.state.users.find((u) => u.role === "admin");
    assert.ok(adminRow);
    const adminToken = signSessionToken(String(adminRow.id), "admin", 1);
    __setMockCookies({ [SESSION_COOKIE_NAME]: adminToken });

    const allowedRes = await adminUsersRoute.GET();
    assert.equal(allowedRes.status, 200);
    const allowedData = await allowedRes.json();
    assert.equal(allowedData.users.length, 2);
    for (const u of allowedData.users) {
      assert.equal(u.passwordHash, undefined);
    }
  });

  it("8. Google OAuth rejects invalid or missing state", async () => {
    const req = new NextRequest(
      "https://f1-analysis-mu.vercel.app/api/auth/google/callback?code=abc&state=wrong",
      {
        headers: { cookie: "f1_oauth_state=expected-state" },
      }
    );
    const res = await googleCallbackRoute.GET(req);
    assert.equal(res.status, 307);
    assert.match(res.headers.get("location") || "", /error=oauth_failed/);
  });

  it("9, 10 & 11. Google OAuth creates account, logs in existing account, and completes profile", async () => {
    globalThis.fetch = (async (input: string | URL | Request) => {
      const url = String(input);
      if (url.includes("oauth2.googleapis.com/token")) {
        return new Response(JSON.stringify({ access_token: "mock-access-token" }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      if (url.includes("googleapis.com/oauth2/v2/userinfo")) {
        return new Response(
          JSON.stringify({
            email: "Oscar.Piastri@McLaren.com",
            verified_email: true,
            name: "Oscar Piastri",
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }
      throw new Error(`Unexpected fetch: ${url}`);
    }) as typeof fetch;

    // First Google login -> creates user & redirects to /signup?complete=1
    const req1 = new NextRequest(
      "https://f1-analysis-mu.vercel.app/api/auth/google/callback?code=auth-code&state=state-123",
      { headers: { cookie: "f1_oauth_state=state-123" } }
    );
    const res1 = await googleCallbackRoute.GET(req1);
    assert.equal(res1.status, 307);
    assert.equal(
      res1.headers.get("location"),
      "https://f1-analysis-mu.vercel.app/signup?complete=1"
    );
    const sessionToken = res1.cookies.get(SESSION_COOKIE_NAME)?.value;
    assert.ok(sessionToken);
    assert.equal(
      mockDb.state.users.filter((u) => u.email === "oscar.piastri@mclaren.com")
        .length,
      1
    );

    // Complete profile via PATCH /api/auth/me
    __setMockCookies({ [SESSION_COOKIE_NAME]: sessionToken });
    const patchRes = await meRoute.PATCH(
      makeJsonReq("https://f1-analysis-mu.vercel.app/api/auth/me", "PATCH", {
        name: "Oscar Piastri",
        favoriteTeam: "McLaren Formula 1 Team",
        favoriteDriver: "Oscar Piastri",
        favoriteCircuit: "Albert Park (Melbourne)",
      })
    );
    assert.equal(patchRes.status, 200);
    const patchData = await patchRes.json();
    assert.equal(patchData.user.profileCompleted, true);
    assert.equal(patchData.user.favoriteTeam, "McLaren Formula 1 Team");

    // Second Google login -> reuses same account, no duplicate, redirects to /profile
    const req2 = new NextRequest(
      "https://f1-analysis-mu.vercel.app/api/auth/google/callback?code=auth-code-2&state=state-456",
      { headers: { cookie: "f1_oauth_state=state-456" } }
    );
    const res2 = await googleCallbackRoute.GET(req2);
    assert.equal(res2.status, 307);
    assert.equal(
      res2.headers.get("location"),
      "https://f1-analysis-mu.vercel.app/profile"
    );
    assert.equal(
      mockDb.state.users.filter((u) => u.email === "oscar.piastri@mclaren.com")
        .length,
      1
    );
  });

  it("12. Expired session token is rejected", async () => {
    const expiredToken = signSessionToken("00000000-0000-0000-0000-000000000001", "user", -1);
    assert.equal(verifySessionToken(expiredToken), null);

    __setMockCookies({ [SESSION_COOKIE_NAME]: expiredToken });
    const res = await meRoute.GET();
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.user, null);
  });

  it("13, 14 & 15. Bookmark creation, listing, and user-scoped deletion", async () => {
    await signupRoute.POST(
      makeJsonReq(
        "https://f1-analysis-mu.vercel.app/api/auth/signup",
        "POST",
        { name: "Max", email: "max@redbull.com", password: "password123" },
        "10.0.5.1"
      )
    );
    const maxId = String(mockDb.state.users[0].id);
    const maxToken = signSessionToken(maxId, "user", 1);
    __setMockCookies({ [SESSION_COOKIE_NAME]: maxToken });

    // Create bookmark
    const createRes = await bookmarksRoute.POST(
      makeJsonReq("https://f1-analysis-mu.vercel.app/api/bookmarks", "POST", {
        year: 2026,
        round: 1,
        gpName: "Australian Grand Prix",
        location: "Melbourne",
        eventDate: "2026-03-08",
        p1Driver: "Lando Norris",
        p1Team: "McLaren",
        p1LapTime: "1:15.123",
        q1LapTime: "1:14.900",
        winProbPct: 42.5,
      })
    );
    assert.equal(createRes.status, 201);
    const created = await createRes.json();
    assert.equal(created.bookmark.gpName, "Australian Grand Prix");
    assert.equal(mockDb.state.users[0].predictions_count, 1);

    // List bookmarks
    const listRes = await bookmarksRoute.GET();
    assert.equal(listRes.status, 200);
    const listed = await listRes.json();
    assert.equal(listed.bookmarks.length, 1);

    // Another user cannot delete Max's bookmark
    await signupRoute.POST(
      makeJsonReq(
        "https://f1-analysis-mu.vercel.app/api/auth/signup",
        "POST",
        { name: "Other", email: "other@f1.test", password: "password123" },
        "10.0.5.2"
      )
    );
    const otherId = String(mockDb.state.users[1].id);
    __setMockCookies({ [SESSION_COOKIE_NAME]: signSessionToken(otherId, "user", 1) });
    await bookmarksRoute.DELETE(
      new NextRequest(
        `https://f1-analysis-mu.vercel.app/api/bookmarks?id=${created.bookmark.id}`,
        { method: "DELETE" }
      )
    );
    assert.equal(mockDb.state.bookmarks.length, 1);

    // Owner deletes bookmark
    __setMockCookies({ [SESSION_COOKIE_NAME]: maxToken });
    const delRes = await bookmarksRoute.DELETE(
      new NextRequest(
        `https://f1-analysis-mu.vercel.app/api/bookmarks?id=${created.bookmark.id}`,
        { method: "DELETE" }
      )
    );
    assert.equal(delRes.status, 200);
    assert.equal(mockDb.state.bookmarks.length, 0);
  });

  it("16. Deleting a user cascades and removes associated bookmarks", async () => {
    await signupRoute.POST(
      makeJsonReq(
        "https://f1-analysis-mu.vercel.app/api/auth/signup",
        "POST",
        { name: "Target User", email: "target@f1.test", password: "password123" },
        "10.0.6.1"
      )
    );
    const targetId = String(mockDb.state.users[0].id);

    __setMockCookies({ [SESSION_COOKIE_NAME]: signSessionToken(targetId, "user", 1) });
    await bookmarksRoute.POST(
      makeJsonReq("https://f1-analysis-mu.vercel.app/api/bookmarks", "POST", {
        year: 2026,
        round: 5,
        gpName: "Monaco Grand Prix",
      })
    );
    assert.equal(mockDb.state.bookmarks.length, 1);

    // Log in as admin & delete target user
    await loginRoute.POST(
      makeJsonReq(
        "https://f1-analysis-mu.vercel.app/api/auth/login",
        "POST",
        { email: "admin@f1analysis.test", password: "AdminPass123!" },
        "10.0.6.2"
      )
    );
    const adminRow = mockDb.state.users.find((u) => u.role === "admin");
    assert.ok(adminRow);
    __setMockCookies({
      [SESSION_COOKIE_NAME]: signSessionToken(String(adminRow.id), "admin", 1),
    });

    const delUserRes = await adminUsersRoute.DELETE(
      new NextRequest(
        `https://f1-analysis-mu.vercel.app/api/admin/users?id=${targetId}`,
        { method: "DELETE" }
      )
    );
    assert.equal(delUserRes.status, 200);
    assert.equal(mockDb.state.users.some((u) => u.id === targetId), false);
    assert.equal(mockDb.state.bookmarks.length, 0);
  });

  it("17. Database unavailable returns 503 with safe error instead of silent fallback", async () => {
    mockDb.state.unavailable = true;

    const loginRes = await loginRoute.POST(
      makeJsonReq(
        "https://f1-analysis-mu.vercel.app/api/auth/login",
        "POST",
        { email: "anyone@f1.test", password: "password123" },
        "10.0.7.1"
      )
    );
    assert.equal(loginRes.status, 503);
    const body = await loginRes.json();
    assert.match(body.error, /temporarily unavailable/i);
  });
});
