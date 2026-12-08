import { NextRequest, NextResponse } from "next/server";
import { searchStations } from "@/lib/railways/station-service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// Simple in-process request cache (bounded, 60s TTL)
const cache = new Map<string, { at: number; value: object }>();
const CACHE_TTL = 60_000;

/**
 * GET /api/railways/stations?q=<query>
 *
 * Station autocomplete. Uses MongoDB railway_stations collection when
 * the dataset is imported; falls back to curated popular-stations list.
 *
 * Returns up to 12 matching stations ranked by relevance.
 */
export async function GET(request: NextRequest) {
  const q = (request.nextUrl.searchParams.get("q") || "").trim();
  const limit = Math.min(20, Math.max(1, parseInt(request.nextUrl.searchParams.get("limit") || "12", 10)));

  if (q.length < 2) {
    return NextResponse.json({ stations: [], source: "empty" });
  }
  if (q.length > 60) {
    return NextResponse.json({ stations: [], source: "empty" });
  }

  const cacheKey = `${q.toLowerCase()}:${limit}`;
  const cached = cache.get(cacheKey);
  if (cached && Date.now() - cached.at < CACHE_TTL) {
    return NextResponse.json(cached.value);
  }

  try {
    const { stations, source } = await searchStations(q, limit);
    const response = { stations, source };
    if (stations.length > 0) {
      cache.set(cacheKey, { at: Date.now(), value: response });
      if (cache.size > 500) {
        const oldest = cache.keys().next().value;
        if (oldest) cache.delete(oldest);
      }
    }
    return NextResponse.json(response);
  } catch {
    return NextResponse.json({ stations: [], source: "error" }, { status: 503 });
  }
}
