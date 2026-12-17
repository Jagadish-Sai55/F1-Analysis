import { NextRequest, NextResponse } from "next/server";
import { callMlService } from "@/lib/ml-client";

export const maxDuration = 60;

export async function GET(req: NextRequest) {
  const year = Number(req.nextUrl.searchParams.get("year") || "2026");
  if (!Number.isInteger(year) || year < 2018 || year > 2035) {
    return NextResponse.json(
      { error: "Please provide a valid year between 2018 and 2035." },
      { status: 400 }
    );
  }

  try {
    const data = await callMlService(`/performance?year=${year}`, [
      "performance",
      String(year),
    ]);
    return NextResponse.json(data);
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to compute car performance",
      },
      { status: 500 }
    );
  }
}
