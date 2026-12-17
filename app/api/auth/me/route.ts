import { NextRequest, NextResponse } from "next/server";
import {
  getSessionUser,
  readBookmarks,
  readUsers,
  toSafeUser,
  writeUsers,
} from "@/lib/auth";

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ user: null, bookmarks: [] });
  }
  const bookmarks = readBookmarks().filter((b) => b.userId === user.id);
  return NextResponse.json({ user, bookmarks });
}

export async function PATCH(req: NextRequest) {
  const sessionUser = await getSessionUser();
  if (!sessionUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = (await req.json()) as {
      name?: string;
      favoriteTeam?: string;
      favoriteDriver?: string;
      favoriteCircuit?: string;
    };

    const users = readUsers();
    const idx = users.findIndex((u) => u.id === sessionUser.id);
    if (idx === -1) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    if (body.name && body.name.trim().length >= 2) {
      users[idx].name = body.name.trim();
    }
    if (body.favoriteTeam) {
      users[idx].favoriteTeam = body.favoriteTeam.trim();
    }
    if (body.favoriteDriver) {
      users[idx].favoriteDriver = body.favoriteDriver.trim();
    }
    if (body.favoriteCircuit) {
      users[idx].favoriteCircuit = body.favoriteCircuit.trim();
    }
    users[idx].profileCompleted = true;

    writeUsers(users);
    return NextResponse.json({ user: toSafeUser(users[idx]) });
  } catch {
    return NextResponse.json({ error: "Failed to update profile" }, { status: 400 });
  }
}
