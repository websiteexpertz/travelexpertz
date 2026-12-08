const { readFileSync, writeFileSync } = require("node:fs");
const { MongoClient } = require("mongodb");
const { loadEnvConfig } = require("@next/env");
const { stationCode } = require("../lib/railways/station-codes.ts");

const clock = /^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/;
const hasTime = (stop) => stop.arrivalTime != null || stop.departureTime != null;
const days = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
const collections = ["railway_stations", "railway_trains", "railway_schedules"];
const usableOffset = (offset) => Number.isInteger(offset) && offset >= 0;

function endpointWindow(stops, train) {
  if (!train?.originStationCode || !train.destinationStationCode) return null;
  const origins = [];
  const destinations = [];
  for (const [index, stop] of stops.entries()) {
    const code = stationCode(stop.stationCode);
    if (code === stationCode(train.originStationCode) && clock.test(stop.departureTime)
      && stop.departureDayOffset === 0 && stop.arrivalTime == null) origins.push(index);
    if (code === stationCode(train.destinationStationCode) && clock.test(stop.arrivalTime)
      && usableOffset(stop.arrivalDayOffset) && stop.departureTime == null) destinations.push(index);
  }
  if (origins.length !== 1 || destinations.length !== 1 || origins[0] >= destinations[0]) return null;
  const first = origins[0];
  const last = destinations[0];
  if (first === 0 && last === stops.length - 1) return null;
  const prefix = stops.slice(0, first);
  const suffix = stops.slice(last + 1);
  // Preserve every timed record and every row with independent distance or eligibility
  // evidence. The source master and unique timed terminal events must agree.
  if (prefix.concat(suffix).some(stop =>
    hasTime(stop) || stop.distanceKm > 0 || stop.boardingAllowed === true || stop.alightingAllowed === true
  )) return null;
  return { stops: stops.slice(first, last + 1), prefix, suffix };
}

function inspectSchedule(schedule, train, knownStations) {
  const stops = schedule.stops ?? [];
  const first = stops[0];
  const last = stops.at(-1);
  const issues = {};
  const strictIssues = new Set();
  const add = (code, detail = true) => {
    (issues[code] ??= []).push(detail);
  };
  if (stops.length < 2) add("shortRoute");
  if (!train) add("missingTrain");
  if (!first || !train?.originStationCode || stationCode(first.stationCode) !== stationCode(train.originStationCode)) {
    add("originMismatch", { route: first?.stationCode, master: train?.originStationCode });
  }
  if (!last || !train?.destinationStationCode || stationCode(last.stationCode) !== stationCode(train.destinationStationCode)) {
    add("destinationMismatch", { route: last?.stationCode, master: train?.destinationStationCode });
  }
  if (!clock.test(first?.departureTime)) add("missingOriginDeparture");
  if (!clock.test(last?.arrivalTime)) add("missingDestinationArrival");

  const sequences = new Set();
  let lastTimed = -Infinity;
  let lastDistance = 0;
  let missingDistance = 0;
  for (const [index, stop] of stops.entries()) {
    const detail = { index, sequence: stop.sequence, stationCode: stop.stationCode };
    if (!knownStations.has(stationCode(stop.stationCode))) add("unknownStation", detail);
    if (sequences.has(stop.sequence)) add("duplicateSequence", detail);
    sequences.add(stop.sequence);
    if (!Number.isInteger(stop.sequence) || (index > 0 && stop.sequence <= stops[index - 1].sequence)) {
      add("invalidSequence", detail);
    }
    if (!hasTime(stop)) add("untimedStop", detail);
    for (const event of ["arrival", "departure"]) {
      const value = stop[event + "Time"];
      const offset = stop[event + "DayOffset"];
      if (value == null) continue;
      if (!clock.test(value)) add("invalidClock", { ...detail, event, value });
      if (!usableOffset(offset)) add("invalidDayOffset", { ...detail, event, offset });
      if (!clock.test(value) || !usableOffset(offset)) continue;
      const [hours, minutes, seconds = 0] = value.split(":").map(Number);
      const absolute = offset * 86400 + hours * 3600 + minutes * 60 + seconds;
      if (absolute < lastTimed) {
        add("chronologyReversal", { ...detail, event, value, offset });
        strictIssues.add("chronologyReversal");
      }
      lastTimed = absolute;
    }

    // The source uses zero as an unknown-distance placeholder beyond the origin.
    if (stop.distanceKm == null || (index > 0 && stop.distanceKm === 0)) missingDistance++;
    else if (!Number.isFinite(stop.distanceKm) || stop.distanceKm < lastDistance) {
      add("invalidDistance", { ...detail, distanceKm: stop.distanceKm });
      strictIssues.add("invalidDistance");
    } else {
      lastDistance = stop.distanceKm;
    }
  }
  const comparableComplete = Object.keys(issues).every(issue => strictIssues.has(issue));
  return { issues, comparableComplete, complete: Object.keys(issues).length === 0, missingDistance };
}

function audit({ stations, trains, schedules }, conflicts = []) {
  const stationCodes = new Set(stations.map(station => station.stationCode));
  const canonical = new Set(stations.map(station => stationCode(station.stationCode)));
  const byConflict = new Map(conflicts.map(conflict => [conflict.trainNumber, conflict]));
  const byTrain = new Map(trains.map(train => [train.trainNumber, train]));
  const issues = { before: {}, after: {} };
  const metrics = { before: tally(), after: tally() };
  const examined = [];
  const repaired = [];
  const quarantined = [];
  const ready = [];

  for (const original of schedules) {
    const train = byTrain.get(original.trainNumber);
    const before = inspectSchedule(original, train, canonical);
    const window = endpointWindow(original.stops ?? [], train);
    const schedule = window ? { ...original, stops: window.stops } : original;
    const after = inspectSchedule(schedule, train, canonical);
    for (const [phase, result, rows] of [["before", before, original.stops], ["after", after, schedule.stops]]) {
      const count = metrics[phase];
      count.routeStops += rows.length;
      count.comparableComplete += Number(result.comparableComplete);
      count.complete += Number(result.complete);
      count.unknownStationReferences += result.issues.unknownStation?.length ?? 0;
      count.missingDistances += result.missingDistance;
      for (const [category, entries] of Object.entries(result.issues)) {
        const bucket = issues[phase][category] ??= { schedules: 0, occurrences: 0 };
        bucket.schedules++;
        bucket.occurrences += entries.length;
      }
    }
    const conflict = byConflict.get(original.trainNumber);
    const summary = {
      trainNumber: original.trainNumber,
      trainName: original.trainName,
      before: before.issues,
      after: conflict ? { ...after.issues, verifiedRouteConflict: [conflict] } : after.issues,
      ...(window ? { trimmedPrefix: window.prefix, trimmedSuffix: window.suffix } : {}),
    };
    if (!before.complete || window) examined.push(summary);
    if (window) repaired.push(summary);
    if (!after.complete || conflict) quarantined.push({ original, schedule, summary });
    else ready.push(schedule);
  }
  return {
    metrics, issues, examined, repaired, quarantined, ready,
    uniqueStations: stationCodes.size,
    uniqueTrains: byTrain.size,
    uniqueSchedules: new Set(schedules.map(s => s.trainNumber)).size,
    validRunningDays: trains.filter(train => days.every(d => typeof train.runningDays?.[d] === "boolean")
      && days.some(d => train.runningDays[d])).length,
    verifiedClasses: trains.filter(train => train.classesVerified === true && train.availableClasses?.length).length,
  };
}

function tally() {
  return { routeStops: 0, comparableComplete: 0, complete: 0, unknownStationReferences: 0, missingDistances: 0 };
}

async function main() {
  loadEnvConfig(process.cwd());
  const stage = process.argv.find(arg => arg.startsWith("--stage="))?.slice(8);
  const classInput = process.argv.find(arg => arg.startsWith("--classes="))?.slice(10);
  const conflictInput = process.argv.find(arg => arg.startsWith("--conflicts="))?.slice(12);
  const output = process.argv.find(arg => arg.startsWith("--report="))?.slice(9);
  const sourceDb = process.env.RAILWAY_MONGODB_DB || process.env.MONGODB_DB || "travelexpertz";
  if (stage && (!/^railway_dev_[a-z0-9_]+$/.test(stage) || stage === sourceDb)) {
    throw new Error("Choose a separate railway_dev_* staging database.");
  }
  const source = new MongoClient(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 10_000 });
  let target;
  try {
    const db = source.db(sourceDb);
    const versions = db.collection("railway_data_versions");
    const pointer = await versions.findOne({ versionId: "active-dataset" });
    const activeVersion = pointer?.activeVersion;
    const [stations, trains, schedules, version] = await Promise.all([
      ...collections.map(name => db.collection(activeVersion ? `${name}__${activeVersion}` : name)
        .find({}, { projection: { _id: 0 } }).sort({ _id: 1 }).toArray()),
      versions.findOne(activeVersion ? { versionId: activeVersion } : { activationStatus: "active" }),
    ]);
    const conflicts = conflictInput ? JSON.parse(readFileSync(conflictInput, "utf8")) : [];
    if (!Array.isArray(conflicts) || conflicts.some(record => !/^\d{4,6}$/.test(record.trainNumber)
      || !/^https:\/\//.test(record.source) || !record.originatingDate || !record.reason)) {
      throw new Error("Route conflict evidence must identify each train, journey date, source, and reason.");
    }
    const result = audit({ stations, trains, schedules }, conflicts);
    const classEvidence = classInput ? JSON.parse(readFileSync(classInput, "utf8")) : [];
    if (!Array.isArray(classEvidence) || classEvidence.some(record => !/^\d{4,6}$/.test(record.trainNumber)
      || !record.classSource?.name || !/^https:\/\//.test(record.classSource.url)
      || !/^\d{4}-\d{2}-\d{2}$/.test(record.classSource.effectiveFrom)
      || !/^\d{4}-\d{2}-\d{2}$/.test(record.classSource.effectiveThrough)
      || record.classSource.effectiveFrom > record.classSource.effectiveThrough
      || (record.runningDays && (!Array.isArray(record.runningDays) || !record.runningDays.length
        || record.runningDays.some(day => !days.includes(day))))
      || !Array.isArray(record.classes) || !record.classes.length
      || record.classes.some(code => !["1A", "2A", "3A", "3E", "SL", "CC", "EC", "2S", "FC", "EA", "EV", "VS"].includes(code)))) {
      throw new Error("Each class record requires published classes, a train number, an effective date range and a named source.");
    }
    const evidenceByTrain = new Map(classEvidence.map(evidence => [evidence.trainNumber, evidence]));
    const readyByNumber = new Map(result.ready.map(schedule => [schedule.trainNumber, schedule]));
    const acceptedClasses = new Map(trains.flatMap(train => {
      const published = evidenceByTrain.get(train.trainNumber);
      return published && readyByNumber.has(train.trainNumber)
        && stationCode(published.origin) === stationCode(train.originStationCode)
        && stationCode(published.destination) === stationCode(train.destinationStationCode)
        ? [[train.trainNumber, published]] : [];
    }));
    const { examined, repaired, quarantined, ready, ...counts } = result;
    const report = {
      generatedAt: new Date().toISOString(),
      source: { version: version?.versionId, license: version?.license, url: version?.sourceURL,
        sourceUpdatedAt: version?.sourceUpdatedAt ?? null, importedAt: version?.importedAt },
      ...counts,
      repairedSchedules: repaired.length,
      quarantinedSchedules: quarantined.length,
      availableSchedules: ready.length,
      verifiedRouteConflicts: conflicts,
      publishedClassEvidence: classEvidence.map(evidence => ({
        ...evidence, staged: acceptedClasses.has(evidence.trainNumber),
      })),
      stagedVerifiedClasses: trains.filter(train => acceptedClasses.has(train.trainNumber)
        || (train.classesVerified === true && train.availableClasses?.length)).length,
      baselineFlaggedSchedules: examined.filter(s =>
        Object.keys(s.before).some(category => category !== "chronologyReversal" && category !== "invalidDistance")
      ),
      unknownStationReferences: Object.fromEntries(["before", "after"].map(phase => [
        phase, examined.flatMap(s => (s[phase].unknownStation ?? []).map(stop => ({
          trainNumber: s.trainNumber, ...stop,
        }))),
      ])),
      repaired,
      quarantine: quarantined.map(q => q.summary),
    };
    if (output) writeFileSync(output, JSON.stringify(report, null, 2) + "\n");
    console.log(JSON.stringify({ source: report.source, ...counts, repaired: repaired.length,
      quarantined: quarantined.length, available: ready.length, stagedVerifiedClasses: report.stagedVerifiedClasses }, null, 2));
    if (!stage) return;
    if (!version?.versionId || !stations.length || !trains.length || !ready.length) {
      throw new Error("A known source version and nonempty staged timetable are required.");
    }

    // The staging target is deliberately a local-only MongoDB connection, independent
    // of the source credentials. An existing database is left intact.
    target = new MongoClient("mongodb://127.0.0.1:27017", { serverSelectionTimeoutMS: 5000 });
    const stageDb = target.db(stage);
    if (await stageDb.listCollections().hasNext()) throw new Error("Choose a new, empty staging database.");
    const stageVersion = `${version.versionId}-phase2`;
    const scope = (record) => ({ ...record, dataVersion: stageVersion });
    const scopedTrains = trains.map(train => {
      const schedule = readyByNumber.get(train.trainNumber);
      const evidence = acceptedClasses.get(train.trainNumber);
      return scope({
        ...train,
        stationCodes: schedule ? [...new Set(schedule.stops.map(stop => stop.stationCode))] : [],
        availableClasses: evidence ? [...new Set(evidence.classes)] : train.classesVerified === true ? train.availableClasses : [],
        classesVerified: Boolean(evidence) || train.classesVerified === true,
        classSource: evidence?.classSource ?? train.classSource,
        publishedRunningDays: evidence?.runningDays
          ? Object.fromEntries(days.map(day => [day, evidence.runningDays.includes(day)]))
          : train.publishedRunningDays,
      });
    });
    const [stationsDst, trainsDst, schedulesDst] = collections.map(name => stageDb.collection(name));
    // Claim this local stage before any dataset writes so network failures leave
    // an incomplete stage visible to its operator.
    const meta = { ...version, _id: "phase2-import", versionId: stageVersion,
      validationStatus: "pending", activationStatus: "inactive", importStatus: "importing" };
    const localVersions = stageDb.collection("railway_data_versions");
    await localVersions.insertOne(meta);
    await stationsDst.createIndex({ stationCode: 1 }, { unique: true });
    await trainsDst.createIndex({ trainNumber: 1 }, { unique: true });
    await trainsDst.createIndex({ stationCodes: 1 });
    await schedulesDst.createIndex({ trainNumber: 1 }, { unique: true });
    await Promise.all([
      stationsDst.insertMany(stations.map(scope)),
      trainsDst.insertMany(scopedTrains),
      schedulesDst.insertMany(ready.map(scope)),
      quarantined.length ? stageDb.collection("railway_schedule_quarantine").insertMany(quarantined.map(q => ({
        trainNumber: q.original.trainNumber, original: q.original, issues: q.summary.after,
      }))) : undefined,
    ]);
    await localVersions.updateOne({ _id: meta._id }, { $set: {
      validationStatus: "valid", activationStatus: "active", importStatus: "complete",
      stationCount: stations.length, trainCount: trains.length, scheduleCount: ready.length,
      quarantinedSchedules: quarantined.length, importedAt: new Date(),
    } });
    console.log(`Staged in local MongoDB database ${stage} (${stageVersion}).`);
  } finally {
    await Promise.all([source.close(), target?.close()]);
  }
}

module.exports = { audit, endpointWindow, inspectSchedule };

if (require.main === module) {
  main().catch(error => {
    console.error(error instanceof Error ? error.message : "Railway audit failed.");
    process.exitCode = 1;
  });
}
