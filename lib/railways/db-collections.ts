/**
 * Railway collection accessors — isolated from all other business collections.
 * All railway-specific MongoDB operations go through these helpers.
 */
import { Collection, Db } from "mongodb";
import { getDb } from "@/lib/db";

const RAILWAY_DB = process.env.RAILWAY_MONGODB_DB || process.env.MONGODB_DB || "travelexpertz";

export const COLL = {
  STATIONS:     "railway_stations",
  TRAINS:       "railway_trains",
  SCHEDULES:    "railway_schedules",
  VERSIONS:     "railway_data_versions",
  IMPORT_LOGS:  "railway_import_logs",
} as const;

export async function getRailwayDb(): Promise<Db> {
  return getDb(RAILWAY_DB);
}

const VERSIONED = new Set<string>([COLL.STATIONS, COLL.TRAINS, COLL.SCHEDULES]);
export const DATASET_POINTER = "active-dataset";

export async function railwayDatasetStorage() {
  const db = await getRailwayDb();
  const pointer = await db.collection<{ versionId: string; activeVersion: string }>(COLL.VERSIONS)
    .findOne({ versionId: DATASET_POINTER });
  const activeVersion = pointer?.activeVersion;
  return {
    activeVersion,
    collection<T extends object>(name: string) {
      return db.collection<T>(activeVersion && VERSIONED.has(name) ? `${name}__${activeVersion}` : name);
    },
  };
}

export async function getRailwayCollection<T extends object>(
  name: string
): Promise<Collection<T>> {
  if (VERSIONED.has(name)) return (await railwayDatasetStorage()).collection<T>(name);
  return (await getRailwayDb()).collection<T>(name);
}

/** Create all required indexes. Safe to call multiple times (idempotent). */
export async function ensureRailwayIndexes(): Promise<void> {
  const db = await getRailwayDb();

  // railway_stations
  const stations = db.collection(COLL.STATIONS);
  await stations.createIndex({ stationCode: 1 }, { unique: true, background: true });
  await stations.createIndex({ stationNameNorm: 1 }, { background: true });
  await stations.createIndex({ cityNorm: 1 }, { background: true });
  await stations.createIndex({ "aliases": 1 }, { background: true });
  await stations.createIndex(
    { stationCode: "text", stationNameNorm: "text", cityNorm: "text" },
    { name: "station_text_search", background: true }
  );

  // railway_trains
  const trains = db.collection(COLL.TRAINS);
  await trains.createIndex({ trainNumber: 1 }, { unique: true, background: true });
  await trains.createIndex({ trainNameNorm: 1 }, { background: true });
  await trains.createIndex({ originStationCode: 1 }, { background: true });
  await trains.createIndex({ destinationStationCode: 1 }, { background: true });
  await trains.createIndex({ trainType: 1 }, { background: true });
  await trains.createIndex({ "stationCodes": 1 }, { background: true });

  // railway_schedules
  const schedules = db.collection(COLL.SCHEDULES);
  await schedules.createIndex({ trainNumber: 1 }, { unique: true, background: true });
  await schedules.createIndex({ "stops.stationCode": 1 }, { background: true });

  // railway_data_versions
  const versions = db.collection(COLL.VERSIONS);
  await versions.createIndex({ versionId: 1 }, { unique: true, background: true });
  await versions.createIndex({ activationStatus: 1 }, { background: true });
  await versions.createIndex({ importStatus: 1 }, { background: true });
}
