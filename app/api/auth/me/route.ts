import { NextRequest, NextResponse } from "next/server";
import {
  findUserById,
  getSessionUser,
  isDatabaseError,
  readBookmarks,
  toSafeUser,
  updateUser,
} from "@/lib/auth";

export async function GET() {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ user: null, bookmarks: [] });
    }
    const bookmarks = await readBookmarks(user.id);
    return NextResponse.json({ user, bookmarks });
  } catch (err) {
    if (isDatabaseError(err)) {
      console.error("[auth-me] Database error:", err.message);
      return NextResponse.json(
        { user: null, bookmarks: [], error: "Database service unavailable." },
        { status: 503 }
      );
    }
    return NextResponse.json({ user: null, bookmarks: [] });
  }
}

export async function PATCH(req: NextRequest) {
  let sessionUser;
  try {
    sessionUser = await getSessionUser();
  } catch (err) {
    if (isDatabaseError(err)) {
      return NextResponse.json(
        { error: "Authentication service is temporarily unavailable." },
        { status: 503 }
      );
    }
    throw err;
  }

  if (!sessionUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: {
    name?: string;
    favoriteTeam?: string;
    favoriteDriver?: string;
    favoriteCircuit?: string;
  };
  try {
    body = (await req.json()) as {
      name?: string;
      favoriteTeam?: string;
      favoriteDriver?: string;
      favoriteCircuit?: string;
    };
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  try {
    const existing = await findUserById(sessionUser.id);
    if (!existing) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    const updated = await updateUser(sessionUser.id, {
      name: body.name && body.name.trim().length >= 2 ? body.name.trim() : existing.name,
      favoriteTeam:
        body.favoriteTeam !== undefined
          ? body.favoriteTeam.trim()
          : existing.favoriteTeam,
      favoriteDriver:
        body.favoriteDriver !== undefined
          ? body.favoriteDriver.trim()
          : existing.favoriteDriver,
      favoriteCircuit:
        body.favoriteCircuit !== undefined
          ? body.favoriteCircuit.trim()
          : existing.favoriteCircuit,
      profileCompleted: true,
    });

    if (!updated) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    return NextResponse.json({ user: toSafeUser(updated) });
  } catch (err) {
    if (isDatabaseError(err)) {
      console.error("[auth-me] Database error:", err.message);
      return NextResponse.json(
        { error: "Database service is temporarily unavailable." },
        { status: 503 }
      );
    }
    return NextResponse.json(
      { error: "Failed to update profile" },
      { status: 500 }
    );
  }
}
