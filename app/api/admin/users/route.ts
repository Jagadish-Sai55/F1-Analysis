import { NextRequest, NextResponse } from "next/server";
import {
  deleteUser,
  findUserById,
  getSessionUser,
  isDatabaseError,
  readBookmarks,
  readUsers,
  toSafeUser,
} from "@/lib/auth";

export async function GET() {
  try {
    const admin = await getSessionUser();
    if (!admin || admin.role !== "admin") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const [users, bookmarks] = await Promise.all([readUsers(), readBookmarks()]);
    const countsByUser = new Map<string, number>();
    for (const b of bookmarks) {
      countsByUser.set(b.userId, (countsByUser.get(b.userId) || 0) + 1);
    }

    const enriched = users.map((u) => ({
      ...toSafeUser(u),
      savedCount: countsByUser.get(u.id) || 0,
    }));

    return NextResponse.json({ users: enriched });
  } catch (err) {
    if (isDatabaseError(err)) {
      return NextResponse.json(
        { error: "Database service is temporarily unavailable." },
        { status: 503 }
      );
    }
    return NextResponse.json(
      { error: "Failed to load users." },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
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

    const target = await findUserById(id);
    if (!target) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }
    if (target.role === "admin") {
      return NextResponse.json(
        { error: "Cannot remove an admin account." },
        { status: 400 }
      );
    }

    // Bookmarks cascade automatically via PostgreSQL foreign key ON DELETE CASCADE
    await deleteUser(id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (isDatabaseError(err)) {
      return NextResponse.json(
        { error: "Database service is temporarily unavailable." },
        { status: 503 }
      );
    }
    return NextResponse.json(
      { error: "Failed to delete user." },
      { status: 500 }
    );
  }
}
