#!/usr/bin/env ts-node
/**
 * Railway data import utility.
 *
 * Downloads the prasenjit-27/Indian-Railway-Data dataset (MIT licensed),
 * validates it, and imports it into MongoDB railway-specific collections.
 *
 * Usage:
 *   node scripts/import-railway-data.ts --dry-run
 *   node scripts/import-railway-data.ts
 *   node scripts/import-railway-data.ts --activate
 *
 * IMPORTANT:
 * - Never runs destructive operations on existing business collections.
 * - Always stages data under a new version ID before activating.
 * - Requires explicit --activate flag to make data live.
 * - Dry-run performs all parsing/validation without writing to DB.
 */

import * as fs from "fs";
import * as path from "path";
import * as https from "https";
import * as crypto from "crypto";
import { MongoClient, ServerApiVersion } from "mongodb";

// --- Configuration ---

const STATIONS_URL = "https://raw.githubusercontent.com/prasenjit-27/Indian-Railway-Data/main/stations.json";
const TRAINS_URL   = "https://raw.githubusercontent.com/prasenjit-27/Indian-Railway-Data/main/trains.json";
const SOURCE_NAME  = "prasenjit-27/Indian-Railway-Data";
const SOURCE_URL   = "https://github.com/prasenjit-27/Indian-Railway-Data";
const LICENSE      = "MIT";
const BATCH_SIZE   = 500;

const args = process.argv.slice(2);
const DRY_RUN  = args.includes("--dry-run");
const ACTIVATE = args.includes("--activate");
const VERBOSE  = args.includes("--verbose");
const useVersion = args.find(arg => arg.startsWith("--use-version="))?.split("=")[1];
const DATASET_VERSION_ID = args.find(arg => arg.startsWith("--version="))?.split("=")[1] ?? "prasenjit27-staged";
const VERSION_PATTERN = /^[a-z0-9][a-z0-9-]{0,45}$/;
const POINTER = "active-dataset";

// --- Types ---
interface StationRaw {
  code: string; name: string; state: string;
  zone: string; address: string;
  coordinates?: { latitude: number; longitude: number };
}
interface TrainRaw {
  trainNumber: string; trainName: string; type: string;
  source: { code: string; name: string };
  destination: { code: string; name: string };
  runningDays: Record<string, boolean>;
  overallDistanceKm?: number;
  completeOrderedRoute: Array<{
    sequence: number; stationCode: string; stationName: string;
    arrivalTime: string | null; departureTime: string | null;
    journeyDay: number; distance: number;
  }>;
}

// --- MongoDB helpers ---
function isolatedTarget() {
  const uri = process.env.RAILWAY_IMPORT_MONGODB_URI;
  const database = process.env.RAILWAY_IMPORT_MONGODB_DB;
  if (!uri || !database || !/^railway_dev_[a-z0-9_]+$/.test(database)) {
    throw new Error("Set RAILWAY_IMPORT_MONGODB_URI and an isolated railway_dev_* database for timetable writes.");
  }
  return { uri, database };
}

// --- Download helper ---
function downloadJson<T>(url: string): Promise<T> {
  return new Promise((resolve, reject) => {
    console.log(`  Downloading ${url.split("/").slice(-1)[0]}...`);
    const req = https.get(url, { timeout: 120000 }, (res) => {
      if (res.statusCode !== 200) {
        reject(new Error(`HTTP ${res.statusCode} from ${url}`));
        return;
      }
      const chunks: Buffer[] = [];
      res.on("data", (c: Buffer) => chunks.push(c));
      res.on("end", () => {
        try {
          const text = Buffer.concat(chunks).toString("utf8");
          resolve(JSON.parse(text) as T);
        } catch (e) { reject(e); }
      });
    });
    req.on("timeout", () => { req.destroy(); reject(new Error("Download timed out")); });
    req.on("error", reject);
  });
}

// --- Category helpers ---
function normalizeCategory(type: string): string {
  const m: Record<string,string> = {
    Raj:"Rajdhani",Shtb:"Shatabdi",JShtb:"Jan Shatabdi",Drnt:"Duronto",
    GR:"Garib Rath",SKr:"Sampark Kranti",SF:"Superfast",Exp:"Express",
    Express:"Express",Mail:"Mail",Pass:"Passenger",MEMU:"MEMU",DEMU:"DEMU",
    Hyd:"Humsafar",Del:"Double Decker",Toy:"Toy Train",
  };
  return m[type] || type;
}
function timeToMins(t: string | null): number | null {
  if (!t) return null;
  const p = t.split(":").map(Number);
  return (p[0]||0)*60+(p[1]||0);
}
function formatTime(t: string | null): string | null {
  if (!t) return null;
  const p = t.split(":");
  return `${(p[0]||"00").padStart(2,"0")}:${(p[1]||"00").padStart(2,"0")}`;
}

// --- Main import ---
async function main() {
  // Load .env.local
  try {
    const envPath = path.join(process.cwd(), ".env.local");
    if (fs.existsSync(envPath)) {
      const lines = fs.readFileSync(envPath, "utf8").split("\n");
      for (const line of lines) {
        const m = line.match(/^([^#=\s]+)\s*=\s*(.*)$/);
        if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
      }
    }
  } catch {}

  if (!VERSION_PATTERN.test(DATASET_VERSION_ID) || DATASET_VERSION_ID === POINTER ||
      (useVersion && (!VERSION_PATTERN.test(useVersion) || useVersion === POINTER))) {
    throw new Error("Invalid railway dataset version.");
  }
  const target = DRY_RUN ? null : isolatedTarget();
  if (useVersion) {
    if (!target) throw new Error("Selecting an active version requires a development database.");
    const client = new MongoClient(target.uri);
    try {
      const versions = client.db(target.database).collection("railway_data_versions");
      await selectVersion(versions, useVersion);
    } finally { await client.close(); }
    return;
  }

  console.log("=== Railway Data Import ===");
  console.log(`Mode: ${DRY_RUN ? "DRY RUN (no writes)" : "LIVE"}`);
  console.log(`Dataset: ${SOURCE_NAME}`);
  console.log(`License: ${LICENSE}`);
  console.log(`Version ID: ${DATASET_VERSION_ID}`);
  if (DRY_RUN) console.log("\n⚠️  Dry run: validating data only, no DB writes.\n");

  // Download datasets
  console.log("\n[1] Downloading datasets...");
  let stationsRaw: StationRaw[];
  let trainsRaw: TrainRaw[];
  try {
    [stationsRaw, trainsRaw] = await Promise.all([
      downloadJson<StationRaw[]>(STATIONS_URL),
      downloadJson<TrainRaw[]>(TRAINS_URL),
    ]);
    console.log(`  Stations: ${stationsRaw.length} records`);
    console.log(`  Trains:   ${trainsRaw.length} records`);
  } catch (e) {
    console.error("Download failed:", e);
    process.exit(1);
  }

  // Compute checksum
  const checksum = crypto.createHash("sha256")
    .update(JSON.stringify(stationsRaw)).update(JSON.stringify(trainsRaw))
    .digest("hex");

  // === Validate & normalize stations ===
  console.log("\n[2] Validating stations...");
  const errors: string[] = [];
  const warnings: string[] = [];
  const validStations: object[] = [];
  let skippedStations = 0;
  const seenCodes = new Set<string>();

  for (const s of stationsRaw) {
    if (!s.code || typeof s.code !== "string") { errors.push(`Station missing code`); skippedStations++; continue; }
    const code = s.code.trim().toUpperCase();
    if (code.startsWith("XX-")) { skippedStations++; continue; } // skip placeholders
    if (seenCodes.has(code)) { warnings.push(`Duplicate code: ${code}`); skippedStations++; continue; }
    seenCodes.add(code);
    if (!s.name?.trim()) { warnings.push(`Station ${code} missing name, using code`); }
    const name = (s.name || code).trim();
    // Derive city from address (first part before comma)
    const city = s.address ? s.address.split(",")[0].trim() : name;
    validStations.push({
      stationCode: code, stationName: name,
      stationNameNorm: name.toLowerCase(), city, cityNorm: city.toLowerCase(),
      state: s.state || "", zone: s.zone || "", address: s.address || "",
      aliases: [], latitude: s.coordinates?.latitude ?? null,
      longitude: s.coordinates?.longitude ?? null,
      isActive: true, dataVersion: DATASET_VERSION_ID,
      source: SOURCE_NAME, importedAt: new Date(),
    });
  }
  console.log(`  Valid: ${validStations.length}, Skipped: ${skippedStations}`);

  // === Validate & normalize trains ===
  console.log("\n[3] Validating trains...");
  const validTrains: object[] = [];
  const validSchedules: object[] = [];
  let skippedTrains = 0;
  const seenTrainNums = new Set<string>();

  for (const t of trainsRaw) {
    if (!t.trainNumber) { errors.push("Train missing number"); skippedTrains++; continue; }
    const num = t.trainNumber.trim();
    if (seenTrainNums.has(num)) { warnings.push(`Duplicate train: ${num}`); skippedTrains++; continue; }
    seenTrainNums.add(num);
    if (!t.trainName?.trim()) warnings.push(`Train ${num} missing name`);
    const route = t.completeOrderedRoute || [];
    if (route.length < 2) { warnings.push(`Train ${num} has <2 stops`); skippedTrains++; continue; }

    // Validate sequences are ordered
    const seqs = route.map((s) => s.sequence);
    const isOrdered = seqs.every((v, i) => i === 0 || v > seqs[i-1]);
    if (!isOrdered) { errors.push(`Train ${num} stops not ordered`); skippedTrains++; continue; }

    // Flat list of station codes for fast search
    const stationCodes = [...new Set(route.map((s) => s.stationCode))];

    // Compute full journey duration (origin to terminus)
    const origin = route[0];
    const terminus = route[route.length - 1];
    const depMins = timeToMins(origin.departureTime);
    const arrMins = timeToMins(terminus.arrivalTime);
    const depDay  = (origin.journeyDay || 1) - 1;
    const arrDay  = (terminus.journeyDay || 1) - 1;
    let durationMinutes: number | null = null;
    if (depMins !== null && arrMins !== null) {
      durationMinutes = (arrDay - depDay) * 1440 + arrMins - depMins;
      if (durationMinutes <= 0) durationMinutes = null;
    }

    validTrains.push({
      trainNumber: num,
      trainName: (t.trainName || num).trim(),
      trainNameNorm: (t.trainName || num).trim().toLowerCase(),
      trainType: t.type || "Exp",
      trainCategory: normalizeCategory(t.type || "Exp"),
      originStationCode: t.source?.code || route[0]?.stationCode || "",
      originStationName: t.source?.name || route[0]?.stationName || "",
      destinationStationCode: t.destination?.code || route[route.length-1]?.stationCode || "",
      destinationStationName: t.destination?.name || route[route.length-1]?.stationName || "",
      runningDays: {
        SUN: !!t.runningDays?.SUN, MON: !!t.runningDays?.MON,
        TUE: !!t.runningDays?.TUE, WED: !!t.runningDays?.WED,
        THU: !!t.runningDays?.THU, FRI: !!t.runningDays?.FRI,
        SAT: !!t.runningDays?.SAT,
      },
      availableClasses: [],
      classesVerified: false,
      overallDistanceKm: t.overallDistanceKm || null,
      durationMinutes,
      stationCodes,
      isActive: true, dataVersion: DATASET_VERSION_ID,
      source: SOURCE_NAME, importedAt: new Date(),
    });

    // Schedule document
    validSchedules.push({
      trainNumber: num,
      trainName: (t.trainName || num).trim(),
      dataVersion: DATASET_VERSION_ID,
      importedAt: new Date(),
      stops: route.map((s) => ({
        sequence: s.sequence,
        stationCode: s.stationCode,
        stationName: s.stationName,
        arrivalTime: formatTime(s.arrivalTime),
        departureTime: formatTime(s.departureTime),
        arrivalDayOffset: s.arrivalTime !== null ? (s.journeyDay || 1) - 1 : null,
        departureDayOffset: s.departureTime !== null ? (s.journeyDay || 1) - 1 : null,
        haltMinutes: (() => {
          const a = timeToMins(s.arrivalTime), d = timeToMins(s.departureTime);
          return (a !== null && d !== null) ? d - a : null;
        })(),
        distanceKm: typeof s.distance === "number" ? s.distance : null,
      })),
    });
  }
  console.log(`  Valid trains: ${validTrains.length}, Skipped: ${skippedTrains}`);
  console.log(`  Schedules:    ${validSchedules.length}`);

  const validationReport = {
    totalStations: stationsRaw.length, validStations: validStations.length, skippedStations,
    totalTrains: trainsRaw.length, validTrains: validTrains.length, skippedTrains,
    totalSchedules: trainsRaw.length, validSchedules: validSchedules.length, skippedSchedules: trainsRaw.length - validSchedules.length,
    errors, warnings: warnings.slice(0, 50), generatedAt: new Date(),
  };

  console.log(`\n  Errors: ${errors.length}, Warnings: ${warnings.length}`);
  if (errors.length > 0) console.log("  Errors:", errors.slice(0, 5));

  if (DRY_RUN) {
    console.log("\n✅ Dry run complete. No data was written.");
    console.log(JSON.stringify(validationReport, null, 2));
    return;
  }

  if (errors.length) throw new Error("Timetable validation failed. Review the dry-run report.");
  if (!target) throw new Error("An isolated railway development database is required.");

  // === Import to MongoDB ===
  console.log("\n[4] Connecting to MongoDB...");
  const client = new MongoClient(target.uri, {
    serverApi: { version: "1" as any, strict: false, deprecationErrors: true },
    maxPoolSize: 1, serverSelectionTimeoutMS: 10000,
  });
  await client.connect();
  const db = client.db(target.database);
  console.log("  Connected.");

  try {
    // Check for duplicate version
    const versionsCol = db.collection("railway_data_versions");
    const existing = await versionsCol.findOne({ versionId: DATASET_VERSION_ID });
    if (existing && existing.importStatus === "complete") {
      throw new Error("This dataset version is immutable. Select it or choose a new version ID.");
    }

    await versionsCol.createIndex({ versionId: 1 }, { unique: true });
    // Store the stage in independent collections so current reads stay consistent.
    const versionDoc = {
      versionId: DATASET_VERSION_ID, storage: "versioned", sourceName: SOURCE_NAME,
      sourceURL: SOURCE_URL, license: LICENSE,
      sourcePublishedAt: null, sourceUpdatedAt: null,
      downloadedAt: new Date(), importedAt: null, datasetChecksum: checksum,
      stationCount: 0, trainCount: 0, scheduleCount: 0,
      validationStatus: "valid" as const, importStatus: "importing" as const,
      activationStatus: "staging" as const, validationReport,
      activatedAt: null,
    };
    await versionsCol.insertOne(versionDoc);
    console.log("  Version document staged.");

    // Import stations in batches
    console.log("\n[5] Importing stations...");
    const stationsColl = db.collection(`railway_stations__${DATASET_VERSION_ID}`);
    await stationsColl.createIndex({ stationCode: 1 }, { unique: true, background: true });
    await stationsColl.createIndex({ stationNameNorm: 1 }, { background: true });
    await stationsColl.createIndex({ cityNorm: 1 }, { background: true });
    let stationsDone = 0;
    for (let i = 0; i < validStations.length; i += BATCH_SIZE) {
      const batch = validStations.slice(i, i + BATCH_SIZE);
      const ops = batch.map((s: any) => ({
        updateOne: { filter: { stationCode: s.stationCode }, update: { $set: s }, upsert: true },
      }));
      await stationsColl.bulkWrite(ops as any, { ordered: false });
      stationsDone += batch.length;
      process.stdout.write(`\r  Stations: ${stationsDone}/${validStations.length}`);
    }
    console.log(`\n  Done.`);

    // Import trains in batches
    console.log("\n[6] Importing trains...");
    const trainsColl = db.collection(`railway_trains__${DATASET_VERSION_ID}`);
    await trainsColl.createIndex({ trainNumber: 1 }, { unique: true, background: true });
    await trainsColl.createIndex({ stationCodes: 1 }, { background: true });
    await trainsColl.createIndex({ trainNameNorm: 1 }, { background: true });
    let trainsDone = 0;
    for (let i = 0; i < validTrains.length; i += BATCH_SIZE) {
      const batch = validTrains.slice(i, i + BATCH_SIZE);
      const ops = batch.map((t: any) => ({
        updateOne: { filter: { trainNumber: t.trainNumber }, update: { $set: t }, upsert: true },
      }));
      await trainsColl.bulkWrite(ops as any, { ordered: false });
      trainsDone += batch.length;
      process.stdout.write(`\r  Trains: ${trainsDone}/${validTrains.length}`);
    }
    console.log(`\n  Done.`);

    // Import schedules in batches
    console.log("\n[7] Importing schedules...");
    const schedulesColl = db.collection(`railway_schedules__${DATASET_VERSION_ID}`);
    await schedulesColl.createIndex({ trainNumber: 1 }, { unique: true, background: true });
    await schedulesColl.createIndex({ "stops.stationCode": 1 }, { background: true });
    let schedulesDone = 0;
    for (let i = 0; i < validSchedules.length; i += BATCH_SIZE) {
      const batch = validSchedules.slice(i, i + BATCH_SIZE);
      const ops = batch.map((s: any) => ({
        updateOne: { filter: { trainNumber: s.trainNumber }, update: { $set: s }, upsert: true },
      }));
      await schedulesColl.bulkWrite(ops as any, { ordered: false });
      schedulesDone += batch.length;
      process.stdout.write(`\r  Schedules: ${schedulesDone}/${validSchedules.length}`);
    }
    console.log(`\n  Done.`);

    // Update version status
    await versionsCol.updateOne(
      { versionId: DATASET_VERSION_ID },
      { $set: {
        importStatus: "complete",
        importedAt: new Date(),
        stationCount: validStations.length,
        trainCount: validTrains.length,
        scheduleCount: validSchedules.length,
      }}
    );

    console.log(`\n✅ Import complete.`);
    console.log(`   Stations: ${validStations.length}`);
    console.log(`   Trains:   ${validTrains.length}`);
    console.log(`   Schedules: ${validSchedules.length}`);
    console.log(`   Version: ${DATASET_VERSION_ID} (staging)`);

    if (ACTIVATE) await selectVersion(versionsCol, DATASET_VERSION_ID);
    else console.log(`Staged. Set RAILWAY_MONGODB_DB to the development database and use --use-version=${DATASET_VERSION_ID} when ready.`);
  } finally {
    await client.close();
  }
}

async function selectVersion(versions: import("mongodb").Collection, versionId: string) {
  const ready = await versions.findOne({ versionId, storage: "versioned", importStatus: "complete", validationStatus: "valid" });
  if (!ready) throw new Error("Only complete, validated development dataset versions can be selected.");
  // A single pointer swap switches all three collections together. Selecting a prior stage rolls back.
  await versions.updateOne({ versionId: POINTER }, { $set: { activeVersion: versionId } }, { upsert: true });
  console.log(`Selected development timetable ${versionId}.`);
}

main().catch((err) => { console.error(err); process.exit(1); });
