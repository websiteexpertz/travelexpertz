const { readFileSync, writeFileSync } = require("node:fs");
const { createHash } = require("node:crypto");
const { MongoClient } = require("mongodb");
const { stationCode } = require("../lib/railways/station-codes.ts");
const { inspectSchedule } = require("./audit-railway-timetable.cjs");

const BASELINE = "railway_dev_phase2_classes_20261208";
const VERSION = "railway-board-2026-phase3";
const PUBLICATION = "https://rb.indianrailways.gov.in/show-directorate/preview/228";
const POLICY = "https://rb.indianrailways.gov.in/policies/copyright-policy";
const WEEK = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
const SHORT_DAYS = new Map(["Su", "M", "Tu", "W", "Th", "F", "Sa"].map((code, i) => [code, WEEK[i]]));
const CLASS_CODES = new Set(["1A", "2A", "3A", "3E", "SL", "CC", "EC", "2S", "EV", "EA", "VS", "FC"]);
const NON_CLASS_MARKERS = new Set(["II", "P", "IP"]);
const clockPattern = /^(?:(\d)@)?([01]\d|2[0-3])[.:]([0-5]\d)$/;

function parseBoardClasses(raw) {
  const tokens = raw.trim().split(/[\s,]+/).filter(Boolean);
  if (!tokens.length || tokens.some(token => !CLASS_CODES.has(token) && !NON_CLASS_MARKERS.has(token))) {
    throw new Error("Ambiguous or empty Railway Board class cell.");
  }
  return [...new Set(tokens.filter(token => CLASS_CODES.has(token)))];
}

function parseBoardDays(raw) {
  const cell = raw.trim();
  if (cell === "Daily") return Object.fromEntries(WEEK.map(day => [day, true]));
  const except = cell.startsWith("Except ");
  const tokens = cell.replace(/^Except /, "").split(/[\s,]+/).filter(Boolean);
  if (!tokens.length || tokens.some(token => !SHORT_DAYS.has(token))) {
    throw new Error("Ambiguous Railway Board service day cell.");
  }
  const included = new Set(tokens.map(token => SHORT_DAYS.get(token)));
  return Object.fromEntries(WEEK.map(day => [day, except !== included.has(day)]));
}

function parseEvent(value) {
  if (value == null) return { time: null, offset: null, minutes: null };
  const match = clockPattern.exec(value);
  if (!match) throw new Error(`Invalid scheduled clock: ${value}`);
  const [, day, hour, minute] = match;
  const offset = Number(day ?? 0);
  return { time: `${hour}:${minute}`, offset, minutes: offset*1440 + Number(hour)*60 + Number(minute) };
}

function validISO(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const day = Date.parse(value);
  return Number.isFinite(day) && new Date(day).toISOString().slice(0, 10) === value;
}

function publicationSource(url, from, through) {
  const link = new URL(url);
  if (link.protocol !== "https:" || link.hostname !== "rb.indianrailways.gov.in"
    || !link.pathname.startsWith("/uploads/directorate/coaching/TAG_2026/")
    || !/^#page=[1-9]\d*$/.test(link.hash)
    || !validISO(from) || !validISO(through) || from < "2026-01-01"
    || through > "2026-12-31" || from > through) {
    throw new Error("A page-specific Railway Board 2026 source within its validated period is required.");
  }
  return { name: "Indian Railways · Trains at a Glance 2026", url, effectiveFrom: from,
    effectiveThrough: through, reusePolicy: POLICY };
}

function normalizePublishedStops(rows, stations, sources) {
  if (!Array.isArray(rows) || rows.length < 2) throw new Error("The publication lacks a usable stopping route.");
  return rows.map((row, index) => {
    const code = stationCode(row.code);
    const station = stations.get(code);
    if (!station || !sources[row.source ?? 0]) throw new Error(`Unknown station or publication reference: ${row.code}`);
    const arrival = parseEvent(row.arrival);
    const departure = parseEvent(row.departure);
    if ((index === 0 && (arrival.time || !departure.time || departure.offset !== 0))
      || (index === rows.length - 1 && (!arrival.time || departure.time))
      || (index > 0 && index < rows.length - 1 && (!arrival.time && !departure.time))) {
      throw new Error(`Incomplete or inconsistent publication endpoint: ${code}`);
    }
    return {
      stationCode: code,
      stationName: station.stationName,
      sequence: index + 1,
      arrivalTime: arrival.time,
      departureTime: departure.time,
      arrivalDayOffset: arrival.offset,
      departureDayOffset: departure.offset,
      haltMinutes: arrival.minutes != null && departure.minutes != null ? departure.minutes - arrival.minutes : null,
      distanceKm: row.distanceKm ?? null,
      boardingAllowed: departure.time !== null,
      alightingAllowed: arrival.time !== null,
      eventSource: sources[row.source ?? 0].url,
    };
  });
}

function enrich(snapshot, manifest) {
  const stations = new Map(snapshot.stations.map(station => [stationCode(station.stationCode), station]));
  const trains = new Map(snapshot.trains.map(train => [train.trainNumber, train]));
  const schedules = new Map(snapshot.schedules.map(schedule => [schedule.trainNumber, schedule]));
  const quarantine = new Map(snapshot.quarantine.map(entry => [entry.trainNumber, entry]));
  const archive = [];
  const changes = [];
  const unresolved = [];
  const seen = new Set();
  for (const row of manifest.records) {
    try {
      if (!/^\d{5}$/.test(row.trainNumber || "") || seen.has(row.trainNumber)) throw new Error("Invalid or duplicate manifest train.");
      seen.add(row.trainNumber);
      const oldTrain = trains.get(row.trainNumber);
      const oldSchedule = schedules.get(row.trainNumber);
      const held = quarantine.get(row.trainNumber);
      const source = publicationSource(row.url, row.effectiveFrom, row.effectiveThrough);
      const canonicalOrigin = stationCode(row.origin);
      const canonicalDestination = stationCode(row.destination);
      if (!canonicalOrigin || canonicalOrigin === canonicalDestination || !stations.has(canonicalOrigin)
        || !canonicalDestination || !stations.has(canonicalDestination)) throw new Error("Unresolved publication endpoints.");
      const endpointMatch = Boolean(oldTrain && stationCode(oldTrain.originStationCode) === canonicalOrigin
        && stationCode(oldTrain.destinationStationCode) === canonicalDestination);
      const classes = row.classes ? parseBoardClasses(row.classes) : [];
      const runningDays = row.days ? parseBoardDays(row.days) : undefined;
      if (!row.stops) {
        if (!endpointMatch || !oldSchedule || held || !classes.length) throw new Error("Class-only enrichment requires an eligible, matching route.");
        if (oldTrain.classSource && (
          oldTrain.classSource.effectiveFrom > source.effectiveFrom
          || oldTrain.availableClasses.some(code => !classes.includes(code))
          || classes.some(code => !oldTrain.availableClasses.includes(code))
        )) throw new Error("Conflicts with an existing verified class publication.");
        trains.set(row.trainNumber, { ...oldTrain, availableClasses: classes, classesVerified: true, classSource: source });
        changes.push({ trainNumber: row.trainNumber, action: "published-classes", classes, source });
        continue;
      }
      if (!runningDays || !row.trainName?.trim() || !row.category?.trim()) throw new Error("A timetable requires a published name, service category and running days.");
      if (!endpointMatch && oldTrain && (!row.replaces
        || stationCode(oldTrain.originStationCode) !== stationCode(row.replaces.origin)
        || stationCode(oldTrain.destinationStationCode) !== stationCode(row.replaces.destination))) {
        throw new Error("An endpoint conflict requires the exact prior route to be identified.");
      }
      if (oldTrain?.classSource && classes.length && endpointMatch && (
        oldTrain.classSource.effectiveFrom > source.effectiveFrom
        || oldTrain.availableClasses.some(code => !classes.includes(code))
        || classes.some(code => !oldTrain.availableClasses.includes(code))
      )) throw new Error("Conflicts with an existing verified class publication.");
      const publishedSources = [source, ...(row.additionalUrls ?? [])
        .map(url => publicationSource(url,row.effectiveFrom,row.effectiveThrough))];
      const stops = normalizePublishedStops(row.stops, stations, publishedSources);
      const train = {
        ...oldTrain,
        trainNumber: row.trainNumber,
        trainName: row.trainName,
        trainNameNorm: row.trainName.toLowerCase(),
        trainType: oldTrain?.trainType ?? row.category,
        trainCategory: row.category,
        originStationCode: canonicalOrigin,
        originStationName: stations.get(canonicalOrigin).stationName,
        destinationStationCode: canonicalDestination,
        destinationStationName: stations.get(canonicalDestination).stationName,
        stationCodes: [...new Set(stops.map(s => s.stationCode))],
        runningDays,
        publishedRunningDays: runningDays,
        availableClasses: classes,
        classesVerified: classes.length > 0,
        classSource: classes.length ? source : undefined,
        overallDistanceKm: stops.at(-1).distanceKm,
        durationMinutes: parseEvent(row.stops.at(-1).arrival).minutes - parseEvent(row.stops[0].departure).minutes,
        source: source.name,
        isActive: true,
      };
      const schedule = { trainNumber: row.trainNumber, trainName: train.trainName, stops,
        timetableSource: { ...source, scope: "published-stops", references: publishedSources.map(item => item.url) } };
      const result = inspectSchedule(schedule, train, new Set(stations.keys()));
      if (!result.complete || train.durationMinutes <= 0) throw new Error(`Publication failed route validation: ${Object.keys(result.issues).join(", ")}`);

      if (oldSchedule || held) archive.push({
        trainNumber: row.trainNumber, originalSchedule: oldSchedule ?? held.original,
        originalTrain: oldTrain, disposition: held ? "replaced-quarantine" : "superseded-by-publication",
      });
      trains.set(row.trainNumber, train);
      schedules.set(row.trainNumber, schedule);
      quarantine.delete(row.trainNumber);
      changes.push({ trainNumber: row.trainNumber, action: held ? "restored" : oldSchedule ? "published-route" : "added",
        from: oldTrain ? [oldTrain.originStationCode,oldTrain.destinationStationCode] : undefined,
        to: [canonicalOrigin,canonicalDestination], classes, stops: stops.length, source: schedule.timetableSource });
    } catch (error) {
      unresolved.push({ trainNumber: row.trainNumber, source: row.url, reason: error.message });
    }
  }
  return { trains: [...trains.values()], schedules: [...schedules.values()], quarantine: [...quarantine.values()],
    archive, changes, unresolved };
}

function count(stations, trains, schedules, quarantine) {
  const known = new Set(stations.map(s => stationCode(s.stationCode)));
  return {
    uniqueStations: known.size, registeredTrains: new Set(trains.map(t => t.trainNumber)).size,
    eligibleSchedules: schedules.length, quarantinedSchedules: quarantine.length,
    servedRouteStops: schedules.reduce((total,s) => total+s.stops.length,0),
    unknownServedReferences: schedules.reduce((total,s) => total+s.stops.filter(stop => !known.has(stationCode(stop.stationCode))).length,0),
    verifiedClasses: trains.filter(t => t.classesVerified && t.availableClasses?.length).length,
  };
}

async function read(db) {
  const outcomes = await Promise.all([
    "railway_stations", "railway_trains", "railway_schedules", "railway_schedule_quarantine"
  ].map(name => db.collection(name).find({}, { projection: { _id: 0 } }).toArray()));
  const [stations,trains,schedules,quarantine] = outcomes;
  return {stations,trains,schedules,quarantine};
}

async function main() {
  const arg = name => process.argv.find(value => value.startsWith(`--${name}=`))?.split("=").slice(1).join("=");
  const input = arg("manifest");
  const reportFile = arg("report");
  const target = arg("stage");
  const priorReview = arg("phase2-review");
  if (!input || !reportFile || (target && !/^railway_dev_phase3_[a-z0-9_]+$/.test(target))) {
    throw new Error("Use --manifest=FILE --report=FILE [--stage=railway_dev_phase3_NAME].");
  }
  const raw = readFileSync(input,"utf8");
  const manifest = JSON.parse(raw);
  if (!Array.isArray(manifest.records) || !manifest.records.length) throw new Error("The manifest has no reviewed records.");
  const client = new MongoClient("mongodb://127.0.0.1:27017", { serverSelectionTimeoutMS: 5000 });
  try {
    const baseline = await read(client.db(BASELINE));
    if (!baseline.stations.length || !baseline.trains.length || !baseline.schedules.length) throw new Error("Phase 2 baseline is unavailable.");
    const result = enrich(baseline, manifest);
    const removed = priorReview ? JSON.parse(readFileSync(priorReview,"utf8")).repaired.flatMap(entry => [
      ...(entry.trimmedPrefix ?? []), ...(entry.trimmedSuffix ?? []),
    ].map(row => ({ trainNumber: entry.trainNumber, row, routeMembership: "unverified-outside-timed-terminals" }))) : [];
    const report = {
      baseline: BASELINE, stage: target ?? null, version: VERSION, publication: PUBLICATION, policy: POLICY,
      before: count(baseline.stations,baseline.trains,baseline.schedules,baseline.quarantine),
      after: count(baseline.stations,result.trains,result.schedules,result.quarantine),
      changes: result.changes, unresolved: result.unresolved, archivedPhase2UntimedRows: removed.length,
      quarantine: result.quarantine.map(q => ({ trainNumber: q.trainNumber, issues: Object.keys(q.issues ?? {}) })),
    };
    if (report.after.unknownServedReferences || !report.changes.length) throw new Error("The staged result lacks validated records or contains unresolved references.");
    writeFileSync(reportFile,JSON.stringify(report,null,2)+"\n");
    if (!target) return console.log(JSON.stringify(report.after));
    const stage = client.db(target);
    if (await stage.listCollections().hasNext()) throw new Error("The target stage must be empty.");
    const versions = stage.collection("railway_data_versions");
    await versions.insertOne({ _id:"phase3-import", versionId:VERSION, sourceName:"Phase 2 snapshot and reviewed Railway Board extracts",
      sourceURL:PUBLICATION, sourceUpdatedAt:null, officialEditionEffectiveFrom:"2026-01-01", license:POLICY,
      datasetChecksum:createHash("sha256").update(raw).digest("hex"), validationStatus:"pending",
      importStatus:"importing", activationStatus:"inactive" });
    const scope = record => ({ ...record,dataVersion:VERSION,importedAt:new Date() });
    const collection = (name) => stage.collection(name);
    await Promise.all([
      collection("railway_stations").createIndex({stationCode:1},{unique:true}),
      collection("railway_stations").createIndex({stationNameNorm:1}),
      collection("railway_stations").createIndex({cityNorm:1}),
      collection("railway_stations").createIndex({aliases:1}),
      collection("railway_stations").createIndex(
        {stationCode:"text",stationNameNorm:"text",cityNorm:"text"},
        {name:"station_text_search"},
      ),
      collection("railway_trains").createIndex({trainNumber:1},{unique:true}),
      collection("railway_trains").createIndex({stationCodes:1}),
      collection("railway_trains").createIndex({trainNameNorm:1}),
      collection("railway_trains").createIndex({originStationCode:1}),
      collection("railway_trains").createIndex({destinationStationCode:1}),
      collection("railway_trains").createIndex({trainType:1}),
      collection("railway_schedules").createIndex({trainNumber:1},{unique:true}),
      collection("railway_schedules").createIndex({"stops.stationCode":1}),
      collection("railway_data_versions").createIndex({versionId:1},{unique:true}),
      collection("railway_data_versions").createIndex({activationStatus:1}),
      collection("railway_data_versions").createIndex({importStatus:1}),
    ]);
    await Promise.all([
      collection("railway_stations").insertMany(baseline.stations.map(scope)),
      collection("railway_trains").insertMany(result.trains.map(scope)),
      collection("railway_schedules").insertMany(result.schedules.map(scope)),
      result.quarantine.length && collection("railway_schedule_quarantine").insertMany(result.quarantine),
      result.archive.length && collection("railway_schedule_archive").insertMany(result.archive),
      removed.length && collection("railway_unverified_waypoints").insertMany(removed),
    ]);
    const persisted = await read(stage);
    const measured = count(persisted.stations,persisted.trains,persisted.schedules,persisted.quarantine);
    if (JSON.stringify(measured) !== JSON.stringify(report.after)) throw new Error("Persisted staging counts differ from validation.");
    await versions.updateOne({_id:"phase3-import"},{$set:{
      stationCount:measured.uniqueStations, trainCount:measured.registeredTrains,
      scheduleCount:measured.eligibleSchedules, quarantineCount:measured.quarantinedSchedules,
      validationStatus:"valid", importStatus:"complete", activationStatus:"staging", importedAt:new Date(),
    }});
    console.log(JSON.stringify(measured));
  } finally { await client.close(); }
}

module.exports = { enrich, parseBoardClasses, parseBoardDays, parseEvent, publicationSource };
if (require.main === module) main().catch(error => { console.error(error.message); process.exitCode = 1; });
