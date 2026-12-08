import { stationCode, stationCodeVariants } from "./station-codes";
/**
 * Station autocomplete and lookup using the railway_stations collection.
 * Falls back to the curated POPULAR_STATIONS_UNIQUE when MongoDB is unavailable.
 */
import type { RailwayStation } from "./railway-types";
import { POPULAR_STATIONS_UNIQUE } from "./railway-stations";

const POPULAR_CODES = new Set(POPULAR_STATIONS_UNIQUE.map((s) => s.code));
import { getRailwayCollection, COLL } from "./db-collections";
import type { RailwayStationDoc } from "./railway-db-types";

function docToStation(doc: RailwayStationDoc): RailwayStation {
  return {
    code: stationCode(doc.stationCode) ?? doc.stationCode,
    name: doc.stationName,
    city: doc.city || undefined,
    state: doc.state || undefined,
  };
}

function localFallback(q: string, limit: number): RailwayStation[] {
  const needle = q.toLowerCase();
  return POPULAR_STATIONS_UNIQUE.filter(
    (s) =>
      s.code.toLowerCase().includes(needle) ||
      s.name.toLowerCase().includes(needle) ||
      (s.city || "").toLowerCase().includes(needle) ||
      (s.state || "").toLowerCase().includes(needle)
  ).slice(0, limit);
}

/** Search stations from MongoDB, with curated-list fallback. */
export async function searchStations(
  query: string,
  limit = 12
): Promise<{ stations: RailwayStation[]; source: "mongodb" | "fallback" }> {
  const q = query.trim();
  if (q.length < 2) return { stations: [], source: "fallback" };

  try {
    const coll = await getRailwayCollection<RailwayStationDoc>(COLL.STATIONS);
    const needle = q.toLowerCase();

    // Try exact code match first
    const exact = await coll.findOne({ stationCode: { $in: stationCodeVariants(q) }, isActive: { $ne: false } });
    const exactStation = exact ? docToStation(exact) : null;

    // Prefix/contains search on normalized fields — fetch extra candidates
    // so relevance ranking below has room to reorder them.
    const regex = new RegExp(needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    const results = await coll
      .find({
        isActive: { $ne: false },
        $or: [
          { stationCode: regex },
          { stationNameNorm: regex },
          { cityNorm: regex },
          { aliases: needle },
        ],
      })
      .limit(Math.max(limit * 4, 40))
      .toArray();

    // Relevance score. Word-boundary end matches ("new delhi" for "delhi")
    // outrank prefix matches ("delhi cantt"), which outrank incidental
    // substring hits — so major stations surface first for city queries.
    const wordEnd = (v: string) => v === needle || v.endsWith(` ${needle}`);
    const score = (d: RailwayStationDoc): number => {
      const name = (d.stationNameNorm || "").toLowerCase();
      const city = (d.cityNorm || "").toLowerCase();
      const code = (d.stationCode || "").toLowerCase();
      let s = 0;
      if (name === needle) s += 200;
      else if (wordEnd(name)) s += 120;
      else if (name.startsWith(needle)) s += 80;
      else if (name.includes(needle)) s += 40;
      if (code === needle) s += 150;
      else if (code.startsWith(needle)) s += 30;
      if (city === needle) s += 100;
      else if (wordEnd(city)) s += 90;
      else if (city.startsWith(needle)) s += 40;
      else if (city.includes(needle)) s += 15;
      if ((d.aliases || []).some((a) => String(a).toLowerCase() === needle)) s += 110;
      // Small boost for curated major stations on ambiguous queries.
      if (POPULAR_CODES.has(d.stationCode)) s += 25;
      return s;
    };

    results.sort((a, b) => score(b) - score(a));

    const all: RailwayStation[] = [];
    if (exactStation) all.push(exactStation);
    for (const doc of results) {
      const station = docToStation(doc);
      if (!all.some(result => result.code === station.code)) all.push(station);
    }
    return { stations: all.slice(0, limit), source: "mongodb" };
  } catch {
    // DB unavailable — fall through to curated list
  }

  return { stations: localFallback(q, limit), source: "fallback" };
}

/** Look up a single station by code. */
export async function getStationByCode(code: string): Promise<RailwayStation | null> {
  const upper = code.toUpperCase();
  try {
    const coll = await getRailwayCollection<RailwayStationDoc>(COLL.STATIONS);
    const doc = await coll.findOne({ stationCode: { $in: stationCodeVariants(upper) }, isActive: { $ne: false } });
    if (doc) return docToStation(doc);
  } catch { /* fall through */ }
  return POPULAR_STATIONS_UNIQUE.find((s) => s.code === upper) ?? null;
}
