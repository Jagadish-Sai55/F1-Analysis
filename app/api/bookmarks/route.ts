import { NextRequest, NextResponse } from "next/server";
import {
  DuplicateBookmarkError,
  createBookmark,
  deleteBookmark,
  findBookmark,
  getSessionUser,
  incrementPredictionsCount,
  isDatabaseError,
  readBookmarks,
  type BookmarkRecord,
} from "@/lib/auth";

export async function GET() {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const bookmarks = await readBookmarks(user.id);
    return NextResponse.json({ bookmarks });
  } catch (err) {
    if (isDatabaseError(err)) {
      return NextResponse.json(
        { error: "Database service is temporarily unavailable." },
        { status: 503 }
      );
    }
    return NextResponse.json(
      { error: "Failed to fetch bookmarks." },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  let user;
  try {
    user = await getSessionUser();
  } catch (err) {
    if (isDatabaseError(err)) {
      return NextResponse.json(
        { error: "Database service is temporarily unavailable." },
        { status: 503 }
      );
    }
    throw err;
  }

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: Partial<BookmarkRecord>;
  try {
    body = (await req.json()) as Partial<BookmarkRecord>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const year = Number(body.year);
  const round = Number(body.round);
  if (!Number.isInteger(year) || !Number.isInteger(round) || !body.gpName) {
    return NextResponse.json(
      { error: "Missing prediction details." },
      { status: 400 }
    );
  }

  try {
    const existing = await findBookmark(user.id, year, round);
    if (existing) {
      return NextResponse.json({ bookmark: existing, alreadySaved: true });
    }

    const item = await createBookmark({
      userId: user.id,
      year,
      round,
      gpName: String(body.gpName),
      location: String(body.location || ""),
      eventDate: String(body.eventDate || ""),
      p1Driver: String(body.p1Driver || ""),
      p1Team: String(body.p1Team || ""),
      p1LapTime: String(body.p1LapTime || ""),
      q1LapTime: String(body.q1LapTime || ""),
      winProbPct: Number(body.winProbPct || 0),
    });

    await incrementPredictionsCount(user.id);
    return NextResponse.json({ bookmark: item }, { status: 201 });
  } catch (err) {
    if (err instanceof DuplicateBookmarkError) {
      const existing = await findBookmark(user.id, year, round);
      return NextResponse.json({ bookmark: existing, alreadySaved: true });
    }
    if (isDatabaseError(err)) {
      return NextResponse.json(
        { error: "Database service is temporarily unavailable." },
        { status: 503 }
      );
    }
    return NextResponse.json(
      { error: "Failed to save bookmark." },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  let user;
  try {
    user = await getSessionUser();
  } catch (err) {
    if (isDatabaseError(err)) {
      return NextResponse.json(
        { error: "Database service is temporarily unavailable." },
        { status: 503 }
      );
    }
    throw err;
  }

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const id = req.nextUrl.searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Missing bookmark id" }, { status: 400 });
  }

  try {
    await deleteBookmark(id, user.id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (isDatabaseError(err)) {
      return NextResponse.json(
        { error: "Database service is temporarily unavailable." },
        { status: 503 }
      );
    }
    return NextResponse.json(
      { error: "Failed to delete bookmark." },
      { status: 500 }
    );
  }
}
