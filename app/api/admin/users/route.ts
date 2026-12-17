import { NextRequest, NextResponse } from "next/server";
import {
  getSessionUser,
  readBookmarks,
  readUsers,
  toSafeUser,
  writeBookmarks,
  writeUsers,
} from "@/lib/auth";

export async function GET() {
  const admin = await getSessionUser();
  if (!admin || admin.role !== "admin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const users = readUsers();
  const bookmarks = readBookmarks();

  const enriched = users.map((u) => ({
    ...toSafeUser(u),
    savedCount: bookmarks.filter((b) => b.userId === u.id).length,
  }));

  return NextResponse.json({ users: enriched });
}

export async function DELETE(req: NextRequest) {
  const admin = await getSessionUser();
  if (!admin || admin.role !== "admin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const id = req.nextUrl.searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Missing user id" }, { status: 400 });
  }
  if (id === admin.id) {
    return NextResponse.json(
      { error: "Cannot remove the active admin account." },
      { status: 400 }
    );
  }

  const users = readUsers();
  const target = users.find((u) => u.id === id);
  if (!target) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }
  if (target.role === "admin") {
    return NextResponse.json(
      { error: "Cannot remove an admin account." },
      { status: 400 }
    );
  }

  writeUsers(users.filter((u) => u.id !== id));
  const bookmarks = readBookmarks();
  writeBookmarks(bookmarks.filter((b) => b.userId !== id));

  return NextResponse.json({ ok: true });
}
