import assert from "node:assert/strict";
import { register } from "node:module";
import { afterEach, beforeEach, describe, it } from "node:test";
import { pathToFileURL } from "node:url";

register(pathToFileURL(`${process.cwd()}/tests/register-loader.mjs`).href);

const { NextRequest } = await import("next/server");
const { SESSION_COOKIE_NAME, verifySessionToken } = await import("../lib/auth");
const adminLoginRoute = await import("../app/api/admin/login/route");

describe("Admin Password Unlock Security", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env.AUTH_SECRET = "test-secret-key-at-least-32-characters-long";
    process.env.ADMIN_EMAIL = "admin@f1analysis.test";
    process.env.ADMIN_DEFAULT_PASS = "TestAdminPass123!";
    delete process.env.SUPABASE_URL;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it("rejects incorrect admin password with 401 and sets no session cookie", async () => {
    const req = new NextRequest("https://f1-analysis-mu.vercel.app/api/admin/login", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": "10.1.0.1" },
      body: JSON.stringify({ password: "wrong-password" }),
    });
    const res = await adminLoginRoute.POST(req);
    assert.equal(res.status, 401);
    assert.equal(res.cookies.get(SESSION_COOKIE_NAME), undefined);
  });

  it("accepts configured admin password and issues signed HTTP-only admin cookie", async () => {
    const req = new NextRequest("https://f1-analysis-mu.vercel.app/api/admin/login", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": "10.1.0.2" },
      body: JSON.stringify({ password: "TestAdminPass123!" }),
    });
    const res = await adminLoginRoute.POST(req);
    assert.equal(res.status, 200);
    const cookie = res.cookies.get(SESSION_COOKIE_NAME)?.value;
    assert.ok(cookie);
    const payload = verifySessionToken(cookie);
    assert.equal(payload?.role, "admin");
  });
});
