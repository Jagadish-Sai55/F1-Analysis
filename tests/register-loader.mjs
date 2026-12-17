import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const ROOT = process.cwd();

export async function resolve(specifier, context, nextResolve) {
  if (specifier === "next/headers") {
    return {
      shortCircuit: true,
      url: pathToFileURL(path.join(ROOT, "tests", "mock-next-headers.mjs")).href,
    };
  }

  if (specifier === "next/server") {
    const serverPath = path.join(ROOT, "node_modules", "next", "server.js");
    return {
      shortCircuit: true,
      url: pathToFileURL(serverPath).href,
    };
  }

  if (specifier.startsWith("@/")) {
    const rel = specifier.slice(2);
    const candidates = [
      path.join(ROOT, `${rel}.ts`),
      path.join(ROOT, `${rel}.tsx`),
      path.join(ROOT, rel, "index.ts"),
      path.join(ROOT, rel),
    ];
    for (const c of candidates) {
      if (fs.existsSync(c) && fs.statSync(c).isFile()) {
        return { shortCircuit: true, url: pathToFileURL(c).href };
      }
    }
  }

  if (
    (specifier.startsWith("./") || specifier.startsWith("../")) &&
    context.parentURL?.startsWith("file://")
  ) {
    const rawPath = decodeURIComponent(new URL(context.parentURL).pathname);
    const parentDir = path.dirname(rawPath);
    // Fix Windows leading slash in pathname (/D:/...)
    const normalizedDir =
      process.platform === "win32" && parentDir.startsWith("/")
        ? parentDir.slice(1)
        : parentDir;
    const base = path.resolve(normalizedDir, specifier);
    for (const ext of ["", ".ts", ".tsx", ".mjs", ".js"]) {
      const full = `${base}${ext}`;
      if (fs.existsSync(full) && fs.statSync(full).isFile()) {
        return { shortCircuit: true, url: pathToFileURL(full).href };
      }
    }
  }

  return nextResolve(specifier, context);
}
