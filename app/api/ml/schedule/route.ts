import { NextRequest, NextResponse } from "next/server";
import { callMlService } from "@/lib/ml-client";

export const maxDuration = 60;

export async function GET(req: NextRequest) {
  const yearParam = req.nextUrl.searchParams.get("year") || "2026";
  const year = Number(yearParam);
  if (!Number.isInteger(year) || year < 2018 || year > 2100) {
    return NextResponse.json(
      { error: "Please provide a valid year between 2018 and 2100." },
      { status: 400 }
    );
  }

  try {
    const data = await callMlService(`/schedule?year=${year}`, [
      "schedule",
      String(year),
    ]);
    return NextResponse.json(data);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load schedule" },
      { status: 500 }
    );
  }
}
