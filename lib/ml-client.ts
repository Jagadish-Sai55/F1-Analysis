import { execFile } from "node:child_process";
import path from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

const ML_API_URL = process.env.ML_API_URL || "http://127.0.0.1:8000";
const ML_SERVICE_DIR =
  process.env.ML_SERVICE_DIR || path.resolve(process.cwd(), "ml");

/**
 * Calls the deployable FastAPI ML service (via ML_API_URL) and falls back
 * to the local Python CLI bridge in development if the FastAPI daemon is not running.
 */
export async function callMlService<T>(
  endpoint: string,
  cliArgs: string[]
): Promise<T> {
  try {
    const res = await fetch(`${ML_API_URL}${endpoint}`, {
      cache: "no-store",
      signal: AbortSignal.timeout(120_000),
    });
    if (res.ok) {
      return (await res.json()) as T;
    }
    const errText = await res.text();
    throw new Error(`ML API ${res.status}: ${errText}`);
  } catch (err) {
    // Only fall back to local python CLI when FastAPI is unreachable
    const msg = err instanceof Error ? err.message : String(err);
    const isConnectionError =
      msg.includes("fetch failed") ||
      msg.includes("ECONNREFUSED") ||
      msg.includes("ENOTFOUND");

    if (!isConnectionError && !msg.includes("aborted")) {
      throw err;
    }

    const scriptPath = path.join(ML_SERVICE_DIR, "ml_service.py");
    const pythonBin = process.env.PYTHON_BIN || "python";

    const { stdout } = await execFileAsync(pythonBin, [scriptPath, ...cliArgs], {
      cwd: ML_SERVICE_DIR,
      maxBuffer: 10 * 1024 * 1024,
      timeout: 180_000,
    });

    const trimmed = stdout.trim();
    const jsonStart = trimmed.indexOf("{");
    if (jsonStart === -1) {
      throw new Error("Invalid response from Python ML service");
    }
    return JSON.parse(trimmed.slice(jsonStart)) as T;
  }
}
