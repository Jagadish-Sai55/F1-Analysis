import assert from "node:assert/strict";
import { register } from "node:module";
import { afterEach, describe, it } from "node:test";
import { pathToFileURL } from "node:url";

register(pathToFileURL(`${process.cwd()}/tests/register-loader.mjs`).href);

const { callMlService } = await import("../lib/ml-client");

describe("ML Client Production Behavior", () => {
  const originalFetch = globalThis.fetch;
  const originalEnv = { ...process.env };

  afterEach(() => {
    globalThis.fetch = originalFetch;
    process.env = { ...originalEnv };
  });

  it("calls ML_API_URL in production and returns parsed JSON", async () => {
    (process.env as Record<string, string | undefined>).NODE_ENV = "production";
    process.env.ML_API_URL = "https://f1-analysis-ml.onrender.com";

    let calledUrl = "";
    globalThis.fetch = (async (input: string | URL | Request) => {
      calledUrl = String(input);
      return new Response(JSON.stringify({ gpName: "Australian Grand Prix" }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    }) as typeof fetch;

    const data = await callMlService<{ gpName: string }>(
      "/predict?year=2026&round=1",
      ["predict", "2026", "1"]
    );
    assert.equal(
      calledUrl,
      "https://f1-analysis-ml.onrender.com/predict?year=2026&round=1"
    );
    assert.equal(data.gpName, "Australian Grand Prix");
  });

  it("never spawns python in production when ML API is unreachable", async () => {
    (process.env as Record<string, string | undefined>).NODE_ENV = "production";
    process.env.VERCEL = "1";
    process.env.ML_API_URL = "https://f1-analysis-ml.onrender.com";

    globalThis.fetch = (async () => {
      throw new Error("fetch failed");
    }) as typeof fetch;

    await assert.rejects(
      () => callMlService("/predict?year=2026&round=1", ["predict", "2026", "1"]),
      /temporarily unreachable/i
    );
  });
});
