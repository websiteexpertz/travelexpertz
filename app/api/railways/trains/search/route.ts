import { NextRequest, NextResponse } from "next/server";
import {
  isRailwayApiConfigured,
  searchRailwayTrains,
} from "@/lib/railways/railway-api";
import { getRailwayCollection, COLL } from "@/lib/railways/db-collections";
import type { RailwayTrainDoc } from "@/lib/railways/railway-db-types";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Escape user input before using it inside a MongoDB $regex. */
function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * GET /api/railways/trains/search?q=<train name or number>
 * Train autocomplete for the live-tracking page.
 *
 * Data sources are merged so every train in the imported timetable
 * dataset is findable, with the live provider adding anything extra:
 *   1. MongoDB railway_trains collection (full timetable dataset)
 *   2. Railway Engine API (when configured)
 */
export async function GET(request: NextRequest) {
  const q = (request.nextUrl.searchParams.get("q") || "").trim();
  if (q.length < 2) {
    return NextResponse.json({ trains: [], providerConfigured: isRailwayApiConfigured() });
  }

  const isNumber = /^\d{4,6}$/.test(q);
  const providerConfigured = isRailwayApiConfigured();
  const seen = new Set<string>();
  const merged: any[] = [];

  const push = (t: any) => {
    const num = String(t.trainNumber || t.number || "").trim();
    if (!num || seen.has(num)) return;
    seen.add(num);
    merged.push({
      trainNumber: num,
      trainName: t.trainName || t.name || "",
      trainType: t.trainType || t.type || undefined,
    });
  };

  // 1. MongoDB timetable dataset — the complete train directory.
  let mongoOk = false;
  try {
    const trainsColl = await getRailwayCollection<RailwayTrainDoc>(COLL.TRAINS);
    const filter = isNumber
      ? { trainNumber: q }
      : { trainNameNorm: { $regex: escapeRegex(q.toLowerCase()), $options: "i" } };

    const docs = await trainsColl
      .find(filter, { projection: { trainNumber: 1, trainName: 1, trainType: 1 } })
      .limit(12)
      .toArray();
    mongoOk = true;
    for (const d of docs) {
      push({ trainNumber: d.trainNumber, trainName: d.trainName, trainType: d.trainType });
    }
  } catch (err) {
    console.error("[/api/railways/trains/search] mongo fallback failed:", err);
  }

  // 2. Live provider — merge any additional trains it knows about.
  if (providerConfigured && merged.length < 12) {
    const res = await searchRailwayTrains(q, 12);
    if (res.ok && res.data) {
      for (const t of res.data) {
        push({ trainNumber: t.number, trainName: t.name });
      }
    }
  }

  return NextResponse.json({
    ok: true,
    trains: merged.slice(0, 12),
    providerConfigured,
    source: mongoOk ? "mongodb" : "railway-engine",
  });
}
