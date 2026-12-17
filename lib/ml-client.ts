import { execFile } from "node:child_process";
import path from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

const DEFAULT_PROD_ML_API_URL = "https://f1-analysis-ml.onrender.com";
const DEFAULT_DEV_ML_API_URL = "http://127.0.0.1:8000";

const ML_SERVICE_DIR =
  process.env.ML_SERVICE_DIR || path.resolve(process.cwd(), "ml");

function isDeployedRuntime(): boolean {
  return (
    process.env.NODE_ENV === "production" ||
    Boolean(process.env.VERCEL) ||
    Boolean(process.env.VERCEL_ENV)
  );
}

function resolveMlApiBaseUrl(): string {
  const configured = (process.env.ML_API_URL || "").trim().replace(/\/+$/, "");
  if (configured) {
    return configured;
  }
  return isDeployedRuntime() ? DEFAULT_PROD_ML_API_URL : DEFAULT_DEV_ML_API_URL;
}

async function runPythonCli(
  scriptPath: string,
  cliArgs: string[]
): Promise<string> {
  const candidates = process.env.PYTHON_BIN
    ? [process.env.PYTHON_BIN]
    : ["python", "python3", "py"];

  let lastErr: unknown;
  for (const bin of candidates) {
    try {
      const { stdout } = await execFileAsync(bin, [scriptPath, ...cliArgs], {
        cwd: ML_SERVICE_DIR,
        maxBuffer: 10 * 1024 * 1024,
        timeout: 180_000,
      });
      return stdout;
    } catch (err) {
      lastErr = err;
      const code = (err as NodeJS.ErrnoException)?.code;
      if (code === "ENOENT") {
        continue;
      }
      throw err;
    }
  }
  throw lastErr;
}

/**
 * Calls the FastAPI ML service (Render in production via ML_API_URL, or local
 * FastAPI in development). Never spawns Python in production/Vercel runtimes.
 */
export async function callMlService<T>(
  endpoint: string,
  cliArgs: string[]
): Promise<T> {
  const baseUrl = resolveMlApiBaseUrl();
  const endpointPath = endpoint.split("?")[0];

  try {
    const res = await fetch(`${baseUrl}${endpoint}`, {
      cache: "no-store",
      signal: AbortSignal.timeout(120_000),
    });
    if (res.ok) {
      return (await res.json()) as T;
    }
    const errText = await res.text();
    console.error("[ml-client] Remote ML API returned error", {
      endpoint: endpointPath,
      status: res.status,
    });
    throw new Error(`ML API ${res.status}: ${errText}`);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const isConnectionError =
      msg.includes("fetch failed") ||
      msg.includes("ECONNREFUSED") ||
      msg.includes("ENOTFOUND") ||
      msg.includes("aborted") ||
      msg.includes("TimeoutError");

    if (!isConnectionError) {
      throw err;
    }

    // Production/Vercel serverless functions must never spawn a local Python process.
    if (isDeployedRuntime()) {
      console.error("[ml-client] ML API unreachable in deployed runtime", {
        endpoint: endpointPath,
        reason: msg,
      });
      throw new Error(
        "ML prediction service is temporarily unreachable or waking up. Please try again in a few seconds."
      );
    }

    const scriptPath = path.join(ML_SERVICE_DIR, "ml_service.py");
    const stdout = await runPythonCli(scriptPath, cliArgs);

    const trimmed = stdout.trim();
    const jsonStart = trimmed.indexOf("{");
    if (jsonStart === -1) {
      throw new Error("Invalid response from Python ML service");
    }
    return JSON.parse(trimmed.slice(jsonStart)) as T;
  }
}
