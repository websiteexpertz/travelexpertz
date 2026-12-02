/* eslint-disable @typescript-eslint/no-explicit-any */
import { NextRequest, NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getDb } from "@/lib/db";
import { requireAdmin } from "@/lib/admin-auth";
import {
  DEALS_COLLECTION,
  computeDealStatus,
  ensureDealIndexes,
  type DealDocument,
} from "@/lib/services/deals";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const authError = requireAdmin(req);
  if (authError) return authError;

  try {
    const db = await getDb();
    await ensureDealIndexes(db);

    const deals = await db
      .collection<DealDocument>(DEALS_COLLECTION)
      .find({})
      .sort({ updatedAt: -1, createdAt: -1 })
      .toArray();

    // Hydrate property and owner names
    const propertyIds = Array.from(
      new Set(deals.map((d) => String(d.propertyId)).filter((id) => ObjectId.isValid(id))),
    ).map((id) => new ObjectId(id));

    const ownerIds = Array.from(
      new Set(deals.map((d) => String(d.ownerId)).filter((id) => ObjectId.isValid(id))),
    ).map((id) => new ObjectId(id));

    const [ownerProps, hotels, homestays, owners, users] = await Promise.all([
      propertyIds.length
        ? db.collection("ownerproperties").find({ _id: { $in: propertyIds } }).toArray()
        : [],
      propertyIds.length
        ? db.collection("hotels").find({ _id: { $in: propertyIds } }).toArray()
        : [],
      propertyIds.length
        ? db.collection("homestays").find({ _id: { $in: propertyIds } }).toArray()
        : [],
      ownerIds.length
        ? db.collection("propertyowners").find({ _id: { $in: ownerIds } }).toArray()
        : [],
      ownerIds.length
        ? db.collection("users").find({ _id: { $in: ownerIds } }).toArray()
        : [],
    ]);

    const propMap = new Map<string, any>();
    [...ownerProps, ...hotels, ...homestays].forEach((p) => {
      propMap.set(String(p._id), p);
    });

    const ownerMap = new Map<string, any>();
    [...owners, ...users].forEach((o) => {
      ownerMap.set(String(o._id), o);
    });

    const now = new Date();
    const stats = {
      total: deals.length,
      active: 0,
      scheduled: 0,
      paused: 0,
      expired: 0,
      disabled: 0,
      draft: 0,
    };

    const enriched = deals.map((d) => {
      const status = computeDealStatus(d, now);
      if (status === "active") stats.active++;
      else if (status === "scheduled") stats.scheduled++;
      else if (status === "paused") stats.paused++;
      else if (status === "expired") stats.expired++;
      else if (status === "disabled") stats.disabled++;
      else if (status === "draft") stats.draft++;

      const prop = propMap.get(String(d.propertyId));
      const owner = ownerMap.get(String(d.ownerId));

      return {
        ...d,
        _id: String(d._id),
        propertyId: String(d.propertyId),
        ownerId: String(d.ownerId),
        computedStatus: status,
        propertyName:
          prop?.name || prop?.propertyName || prop?.hotelName || prop?.title || "Unknown Property",
        propertyLocation:
          prop?.location || [prop?.city, prop?.state].filter(Boolean).join(", ") || "",
        ownerName: owner?.ownerName || owner?.name || owner?.email || "Property Owner",
        ownerEmail: owner?.email || "",
      };
    });

    return NextResponse.json({ success: true, stats, deals: enriched });
  } catch (error: any) {
    console.error("[Admin Deals GET] Error:", error);
    return NextResponse.json(
      { error: error.message || "Failed to load deals" },
      { status: 500 },
    );
  }
}
