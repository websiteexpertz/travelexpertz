import { NextRequest, NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getDb } from "@/lib/db";
import { getUserFromRequest } from "@/lib/middleware/auth";

export const dynamic = "force-dynamic";

/**
 * GET /api/user/sessions — list active refresh tokens (sessions) for the
 * authenticated traveller. Refresh tokens are stored as SHA-256 hashes in
 * refresh_tokens.tokenHash; the raw token is never stored or returned.
 */
export async function GET(request: NextRequest) {
  try {
    const user = getUserFromRequest(request);
    if (!user) {
      return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    }

    const db = await getDb();
    const sessions = await db
      .collection("refresh_tokens")
      .find({
        userId: new ObjectId(user.userId),
        expiresAt: { $gt: new Date() },
      })
      .sort({ createdAt: -1 })
      .limit(20)
      .toArray();

    return NextResponse.json({
      sessions: sessions.map((s: any, i: number) => ({
        id: s._id.toString(),
        device: s.device || "Unknown device",
        browser: s.browser || "",
        ipAddress: s.ipAddress || "",
        location: s.location || "",
        createdAt: s.createdAt,
        lastUsedAt: s.lastUsedAt || s.createdAt,
        isCurrent: i === 0, // most recently created is treated as current
      })),
    });
  } catch (error) {
    console.error("Sessions list error:", error);
    return NextResponse.json({ error: "Failed to load sessions" }, { status: 500 });
  }
}

/** DELETE /api/user/sessions — body { id } revokes one session; { all: true } revokes all others. */
export async function DELETE(request: NextRequest) {
  try {
    const user = getUserFromRequest(request);
    if (!user) {
      return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    }

    const body = await request.json().catch(() => ({}));
    const db = await getDb();
    const filter: Record<string, unknown> = { userId: new ObjectId(user.userId) };

    if (body.all === true) {
      await db.collection("refresh_tokens").deleteMany(filter);
      return NextResponse.json({ success: true, message: "All sessions signed out" });
    }

    const id = String(body.id || "");
    if (!id || !ObjectId.isValid(id)) {
      return NextResponse.json({ error: "Invalid session id" }, { status: 400 });
    }
    filter._id = new ObjectId(id);
    const result = await db.collection("refresh_tokens").deleteOne(filter);
    if (result.deletedCount === 0) {
      return NextResponse.json({ error: "Session not found" }, { status: 404 });
    }
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Session revoke error:", error);
    return NextResponse.json({ error: "Failed to revoke session" }, { status: 500 });
  }
}
