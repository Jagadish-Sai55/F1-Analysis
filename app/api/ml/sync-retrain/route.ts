import { NextRequest, NextResponse } from "next/server";
import { getSessionUser, isDatabaseError } from "@/lib/auth";
import { callMlService } from "@/lib/ml-client";

export const maxDuration = 60;

export async function POST(req: NextRequest) {
  let user;
  try {
    user = await getSessionUser();
  } catch (err) {
    if (isDatabaseError(err)) {
      return NextResponse.json(
        { error: "Authentication service is temporarily unavailable." },
        { status: 503 }
      );
    }
    throw err;
  }
  if (!user) {
    return NextResponse.json(
      { error: "Please log in to sync and retrain models." },
      { status: 401 }
    );
  }

  const sp = req.nextUrl.searchParams;
  const year = Number(sp.get("year") || "2026");
  const roundParam = sp.get("round");
  const round = roundParam ? Number(roundParam) : null;

  if (!Number.isInteger(year) || year < 2018 || year > 2035) {
    return NextResponse.json(
      { error: "Please provide a valid year between 2018 and 2035." },
      { status: 400 }
    );
  }

  const query = new URLSearchParams({ year: String(year) });
  const cliArgs = ["sync-retrain", String(year)];

  if (round !== null && Number.isInteger(round) && round >= 1 && round <= 30) {
    query.set("round", String(round));
    cliArgs.push("--round", String(round));
  }

  try {
    const data = await callMlService(`/sync-retrain?${query.toString()}`, cliArgs);
    return NextResponse.json(data);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Sync & retrain failed" },
      { status: 500 }
    );
  }
}
