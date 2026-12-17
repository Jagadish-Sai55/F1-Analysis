import { NextRequest, NextResponse } from "next/server";
import { callMlService } from "@/lib/ml-client";

export const maxDuration = 60;

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const year = Number(sp.get("year") || "2026");
  const round = Number(sp.get("round") || "1");

  if (!Number.isInteger(year) || year < 2018 || year > 2100) {
    return NextResponse.json(
      { error: "Please provide a valid year between 2018 and 2100." },
      { status: 400 }
    );
  }
  if (!Number.isInteger(round) || round < 1 || round > 30) {
    return NextResponse.json(
      { error: "Please provide a valid round number." },
      { status: 400 }
    );
  }

  const query = new URLSearchParams({
    year: String(year),
    round: String(round),
  });
  const cliArgs = ["predict", String(year), String(round)];

  const weatherKeys = [
    ["air_temp", "--air-temp"],
    ["track_temp", "--track-temp"],
    ["humidity", "--humidity"],
    ["wind_speed", "--wind-speed"],
    ["rainfall", "--rainfall"],
  ] as const;

  for (const [param, flag] of weatherKeys) {
    const val = sp.get(param);
    if (val !== null && val !== "" && !Number.isNaN(Number(val))) {
      query.set(param, val);
      cliArgs.push(flag, val);
    }
  }

  try {
    const data = await callMlService(`/predict?${query.toString()}`, cliArgs);
    return NextResponse.json(data);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Prediction failed" },
      { status: 500 }
    );
  }
}
