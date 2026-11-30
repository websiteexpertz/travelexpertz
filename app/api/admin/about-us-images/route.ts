import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { resolveAdminAuth } from "@/lib/services/notifications/admin-auth";

export const dynamic = "force-dynamic";

const COLLECTION = "about_us_media";

export async function GET() {
  try {
    const db = await getDb();
    const items = await db
      .collection(COLLECTION)
      .find({})
      .sort({ key: 1 })
      .toArray();

    const map: Record<string, { url: string; label: string; updatedAt?: Date }> = {};
    for (const item of items) {
      map[item.key] = {
        url: item.url,
        label: item.label,
        updatedAt: item.updatedAt,
      };
    }
    return NextResponse.json({ images: map });
  } catch (error) {
    console.error("[about-us-images GET]", error);
    return NextResponse.json({ images: {} }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  try {
    const auth = resolveAdminAuth(request);
    if (!auth.authorized) {
      return NextResponse.json(
        { error: auth.error || "Unauthorized" },
        { status: 401 },
      );
    }

    const body = await request.json();
    const { key, url, label } = body || {};

    if (!key || typeof key !== "string") {
      return NextResponse.json({ error: "Image key is required" }, { status: 400 });
    }
    if (!url || typeof url !== "string") {
      return NextResponse.json({ error: "Image URL is required" }, { status: 400 });
    }

    const db = await getDb();
    await db.collection(COLLECTION).updateOne(
      { key },
      {
        $set: {
          key,
          url,
          label: label || key,
          updatedBy: auth.username || auth.adminId || "admin",
          updatedAt: new Date(),
        },
        $setOnInsert: { createdAt: new Date() },
      },
      { upsert: true },
    );

    return NextResponse.json({ success: true, key, url });
  } catch (error) {
    console.error("[about-us-images PUT]", error);
    return NextResponse.json({ error: "Failed to save image" }, { status: 500 });
  }
}
