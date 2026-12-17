import { execFile } from "node:child_process";
import path from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

const ML_SERVICE_DIR =
  process.env.ML_SERVICE_DIR || path.resolve(process.cwd(), "ml");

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
 * Calls the deployable FastAPI ML service (via ML_API_URL) and falls back
 * to the local Python CLI bridge in local development if FastAPI is not running.
 */
export async function callMlService<T>(
  endpoint: string,
  cliArgs: string[]
): Promise<T> {
  const configuredUrl = (process.env.ML_API_URL || "").trim().replace(/\/+$/, "");
  const isVercel = process.env.VERCEL === "1";

  if (isVercel && !configuredUrl) {
    throw new Error(
      "ML_API_URL is not configured in Vercel environment variables."
    );
  }

  const baseUrl = configuredUrl || "http://127.0.0.1:8000";

  try {
    const res = await fetch(`${baseUrl}${endpoint}`, {
      cache: "no-store",
      signal: AbortSignal.timeout(120_000),
    });
    if (res.ok) {
      return (await res.json()) as T;
    }
    const errText = await res.text();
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

    // Vercel serverless functions do not have Python installed; never spawn python there.
    if (isVercel) {
      throw new Error(
        "ML API is temporarily unreachable or waking up. Please try again in a few seconds."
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
