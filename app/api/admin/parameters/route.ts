import fs from "node:fs";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { getSessionUser, isDatabaseError } from "@/lib/auth";
import { callMlService } from "@/lib/ml-client";

const ML_DATA_DIR = path.join(process.cwd(), "ml", "data");

const ALLOWED_FILES = [
  "pu_manufacturers.csv",
  "regulations_pu.csv",
  "circuit_metadata.csv",
  "driver_overrides.csv",
  "team_rebrands.csv",
  "calendar_overrides.csv",
] as const;

type AllowedFile = (typeof ALLOWED_FILES)[number];

function isAllowedFile(name: string): name is AllowedFile {
  return (ALLOWED_FILES as readonly string[]).includes(name);
}

export async function GET() {
  try {
    const admin = await getSessionUser();
    if (!admin || admin.role !== "admin") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const files: Record<string, string> = {};
    for (const fname of ALLOWED_FILES) {
      const fpath = path.join(ML_DATA_DIR, fname);
      files[fname] = fs.existsSync(fpath) ? fs.readFileSync(fpath, "utf-8") : "";
    }

    return NextResponse.json({ files });
  } catch (err) {
    if (isDatabaseError(err)) {
      return NextResponse.json(
        { error: "Authentication service is temporarily unavailable." },
        { status: 503 }
      );
    }
    return NextResponse.json(
      { error: "Failed to load parameters." },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const admin = await getSessionUser();
    if (!admin || admin.role !== "admin") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const body = (await req.json()) as {
      fileName?: string;
      content?: string;
      retrain?: boolean;
      year?: number;
    };

    const fileName = body.fileName || "";
    const content = body.content ?? "";

    if (!isAllowedFile(fileName)) {
      return NextResponse.json(
        { error: "Invalid parameter file name." },
        { status: 400 }
      );
    }

    const fpath = path.join(ML_DATA_DIR, fileName);
    try {
      fs.writeFileSync(fpath, content, "utf-8");
    } catch (fsErr) {
      const code = (fsErr as NodeJS.ErrnoException)?.code;
      if (code === "EROFS" || code === "EACCES" || code === "EPERM" || process.env.VERCEL === "1") {
        return NextResponse.json(
          {
            error:
              "ML CSV parameter files are read-only in Vercel serverless deployments. Update ml/data/*.csv in the repository or on the Render ML service.",
          },
          { status: 501 }
        );
      }
      throw fsErr;
    }

    let retrainResult = null;
    if (body.retrain) {
      const yr = Number(body.year || 2026);
      retrainResult = await callMlService(`/sync-retrain?year=${yr}`, [
        "sync-retrain",
        String(yr),
      ]);
    }

    return NextResponse.json({ ok: true, fileName, retrainResult });
  } catch (err) {
    if (isDatabaseError(err)) {
      return NextResponse.json(
        { error: "Authentication service is temporarily unavailable." },
        { status: 503 }
      );
    }
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to save parameters",
      },
      { status: 500 }
    );
  }
}
