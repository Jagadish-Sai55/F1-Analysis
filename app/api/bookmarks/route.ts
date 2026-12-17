import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  getSessionUser,
  readBookmarks,
  readUsers,
  writeBookmarks,
  writeUsers,
  type BookmarkRecord,
} from "@/lib/auth";

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const list = readBookmarks().filter((b) => b.userId === user.id);
  return NextResponse.json({ bookmarks: list });
}

export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = (await req.json()) as Partial<BookmarkRecord>;
    const year = Number(body.year);
    const round = Number(body.round);
    if (!year || !round || !body.gpName) {
      return NextResponse.json(
        { error: "Missing prediction details." },
        { status: 400 }
      );
    }

    const all = readBookmarks();
    const existing = all.find(
      (b) => b.userId === user.id && b.year === year && b.round === round
    );
    if (existing) {
      return NextResponse.json({ bookmark: existing, alreadySaved: true });
    }

    const item: BookmarkRecord = {
      id: `bm-${crypto.randomUUID()}`,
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
      createdAt: new Date().toISOString(),
    };

    all.unshift(item);
    writeBookmarks(all);

    // Increment user's predictionsCount
    const users = readUsers();
    const uIdx = users.findIndex((u) => u.id === user.id);
    if (uIdx !== -1) {
      users[uIdx].predictionsCount = (users[uIdx].predictionsCount || 0) + 1;
      writeUsers(users);
    }

    return NextResponse.json({ bookmark: item }, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: "Failed to save bookmark." },
      { status: 400 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const id = req.nextUrl.searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Missing bookmark id" }, { status: 400 });
  }

  const all = readBookmarks();
  const next = all.filter((b) => !(b.id === id && b.userId === user.id));
  writeBookmarks(next);
  return NextResponse.json({ ok: true });
}
