/**
 * Dataset version management — staging, activation, rollback.
 */
import { getRailwayCollection, railwayDatasetStorage, COLL } from "./db-collections";
import type { RailwayDataVersionDoc, RailwayTrainDoc } from "./railway-db-types";

export async function getActiveVersion(): Promise<RailwayDataVersionDoc | null> {
  try {
    const coll = await getRailwayCollection<RailwayDataVersionDoc>(COLL.VERSIONS);
    const { activeVersion } = await railwayDatasetStorage();
    if (activeVersion) return await coll.findOne({ versionId: activeVersion, importStatus: "complete" });
    const active = await coll.findOne({ activationStatus: "active" });
    if (active || !/^railway_dev_/.test(process.env.RAILWAY_MONGODB_DB ?? "")) return active;
    return await coll.findOne({ activationStatus: "staging", importStatus: "complete", validationStatus: "valid" });
  } catch {
    return null;
  }
}

export async function getStagingVersion(versionId: string): Promise<RailwayDataVersionDoc | null> {
  try {
    const coll = await getRailwayCollection<RailwayDataVersionDoc>(COLL.VERSIONS);
    return await coll.findOne({ versionId });
  } catch {
    return null;
  }
}

export async function getDatasetCapabilities(): Promise<{
  datasetEnabled: boolean;
  stationSearchEnabled: boolean;
  trainSearchEnabled: boolean;
  routeSearchEnabled: boolean;
  scheduleEnabled: boolean;
  dataVersion: string | null;
  sourceUpdatedAt: string | null;
  disclaimer: string;
}> {
  const version = await getActiveVersion();
  const enabled = !!version && version.importStatus === "complete";
  return {
    datasetEnabled: enabled,
    stationSearchEnabled: enabled && version.stationCount > 0,
    trainSearchEnabled: enabled && version.trainCount > 0,
    routeSearchEnabled: enabled && version.stationCount > 0 && version.trainCount > 0 && version.scheduleCount > 0,
    scheduleEnabled: enabled && version.scheduleCount > 0,
    dataVersion: version?.versionId ?? null,
    sourceUpdatedAt: version?.sourceUpdatedAt ?? null,
    disclaimer: "Train listings are based on scheduled timetable information. Please verify current train operations, fares and seat availability on official railway services before booking.",
  };
}

export async function hasVerifiedRailwayClasses(): Promise<boolean> {
  try {
    const trains = await getRailwayCollection<RailwayTrainDoc>(COLL.TRAINS);
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", dateStyle: "short" }).format(new Date());
    return Boolean(await trains.findOne({
      classesVerified: true, "availableClasses.0": { $exists: true }, isActive: { $ne: false },
      $or: [
        { classSource: { $exists: false } },
        { "classSource.effectiveFrom": { $lte: today }, "classSource.effectiveThrough": { $gte: today } },
      ],
    }, { projection: { _id: 1 } }));
  } catch {
    return false;
  }
}
