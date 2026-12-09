const assert = require("node:assert/strict");
const fs = require("node:fs");
const Module = require("node:module");
const path = require("node:path");
const { test } = require("node:test");
const ts = require("typescript");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");

// Load the app's TypeScript and TSX with the installed compiler for Node's test runner.
const root = path.resolve(__dirname, "..");
const resolve = Module._resolveFilename;
Module._resolveFilename = function (request, ...args) {
  return resolve.call(this, request.startsWith("@/") ? path.join(root, request.slice(2)) : request, ...args);
};
for (const extension of [".ts", ".tsx"]) {
  require.extensions[extension] = (module, filename) => {
    const { outputText } = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
      fileName: filename,
      compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
    });
    module._compile(outputText, filename);
  };
}
require.extensions[".css"] = () => {};

const { getTrainLiveStatus } = require("../lib/railways/railway-api.ts");
const {
  getRailCoreRefreshIntervalMs,
  isRailCoreEvaluationEnabled,
  normalizeRailCoreResponse,
} = require("../lib/railways/railcore-provider.ts");
const { mergeRunningStops, matchJourney, findStationIndex } = require("../lib/railways/station-running-status.ts");
const { GET } = require("../app/api/railways/trains/[trainNumber]/status/route.ts");
const { NextRequest } = require("next/server");
const Table = require("../components/railways/tracking/StationRunningStatusTable.tsx").default;
const Unavailable = require("../components/railways/tracking/TrackingUnavailableState.tsx").default;
const { RAILWAY_LINKS } = require("../lib/railways/railway-links.ts");

const railCorePayload = (overrides = {}) => ({
  success: true,
  data: {
    train_number: trainNumber,
    train_name: "Fixture Express",
    journey_date: date,
    train_type: "SF",
    train_type_label: "Superfast",
    source_station_code: "AAA",
    destination_station_code: "CCC",
    status: "RUNNING",
    current_station_code: "AAA",
    current_station_name: "Origin Fixture",
    previous_station_code: "AAX",
    next_station_code: "BBB",
    latitude: 28.5,
    longitude: 77.2,
    progress_percent: 21.5,
    distance_covered_km: 120,
    total_distance_km: 558,
    delay_minutes: 8,
    eta_destination_at: `${date}T10:08:00+05:30`,
    last_reported_at: `${date}T07:59:00+05:30`,
    freshness: {
      state: "fresh", age_seconds: 60,
      retrieved_at: `${date}T08:00:00+05:30`,
      last_reported_at: `${date}T07:59:00+05:30`,
    },
    stations: [
      {
        sequence: 1, station_code: "AAA", station_name: "Origin Fixture", stop_type: "ORIGIN",
        scheduled_departure: `${date}T06:00:00+05:30`, actual_departure: `${date}T06:05:00+05:30`,
        delay_departure_minutes: 5, day: 1, is_stopping: true, has_departed: true, travelled: true,
        last_reported_at: `${date}T06:05:00+05:30`, timing_basis: "reported", distance_km: 0,
      },
      {
        sequence: 2, station_code: "BBB", station_name: "Intermediate Fixture", stop_type: "HALT",
        scheduled_arrival: `${date}T08:15:00+05:30`, scheduled_departure: `${date}T08:20:00+05:30`,
        eta: `${date}T08:23:00+05:30`, etd: `${date}T08:28:00+05:30`,
        delay_arrival_minutes: 8, delay_departure_minutes: 8, platform_number: "1A",
        day: 1, is_stopping: true, has_arrived: false, has_departed: false, travelled: false,
        timing_basis: "predicted", distance_km: 120,
      },
      {
        sequence: 3, station_code: "CCC", station_name: "Destination Fixture", stop_type: "DESTINATION",
        scheduled_arrival: `${date}T10:00:00+05:30`, eta: `${date}T10:08:00+05:30`,
        delay_arrival_minutes: 8, day: 1, is_stopping: true, travelled: false,
        timing_basis: "predicted", distance_km: 558,
      },
    ],
    ...overrides,
  },
  meta: { freshness: { retrieved_at: `${date}T08:00:00+05:30` } },
});

// Historical tests use isolated fixtures for the requested journey.
const date = "2026-12-08";
const trainNumber = "12017";
const station = (fields) => ({ stationCode: " AAA ", stationName: "Fixture Station", sequence: 1, ...fields });
const journey = (fields) => ({ trainNumber, journeyDate: date, ...fields });
const running = (schedule, live) => mergeRunningStops(schedule, live && journey(live), date);
const row = (schedule, observed) => running([station(schedule)], { stops: [station(observed)] })[0];

test("numeric and alphanumeric platforms survive; missing, null and placeholder values are unavailable", () => {
  for (const [value, label] of [[1, "1"], [" 2b ", "2B"], ["1A", "1A"], [null, undefined], ["—", undefined], [0, undefined]]) {
    assert.equal(row({}, { platform: value }).platform, label);
  }
});

test("route platform takes precedence over rider reports and the scheduled platform", () => {
  const schedule = [station({ platform: "4" })];
  const platformReports = [station({ platform: "2B" })];
  assert.equal(running(schedule, null)[0].platformSource, "scheduled");
  assert.equal(running(schedule, { platformReports })[0].platformSource, "reported");
  const result = running(schedule, { platformReports, stops: [station({ platform: 1 })] })[0];
  assert.deepEqual([result.platform, result.platformSource], ["1", "live"]);
});

test("explicit on-time, late, early and missing station delays are distinct", () => {
  for (const value of [0, 7, -5, undefined]) {
    assert.equal(row({}, { arrivalDelayMinutes: value }).arrivalDelayMinutes, value);
  }
  assert.equal(running([station()], { delayMinutes: 4 })[0].delay, undefined);
});

test("station-referenced arrival delay applies only to its station, preserving zero", () => {
  const rows = running([station(), station({ stationCode: "BBB" })], {
    delayStationCode: "aaa", delayReference: "ARRIVAL", delayMinutes: 0,
  });
  assert.equal(rows[0].arrivalDelayMinutes, 0);
  assert.equal(rows[1].arrivalDelayMinutes, undefined);
});

test("arrival and departure delays use corresponding dated observations in IST across midnight", () => {
  const stop = row({
    scheduledArrival: "23:55", scheduledDeparture: "00:10", arrivalDayOffset: 0, departureDayOffset: 1,
  }, { actualArrival: "2026-12-08T18:30:00Z", actualDeparture: "2026-12-09T00:07:00+05:30" });
  assert.equal(stop.arrivalDelayMinutes, 5);
  assert.equal(stop.departureDelayMinutes, -3);
});

test("multi-day, estimated, and missing actual events stay separate", () => {
  const stop = row({
    scheduledArrival: "06:00", scheduledDeparture: "06:05", day: 3,
  }, { expectedArrival: "2026-12-11T06:09:00" });
  assert.equal(stop.estimatedArrivalDelayMinutes, 9);
  assert.equal(stop.actualArrival, undefined);
  assert.equal(stop.actualDeparture, undefined);
  assert.equal(stop.departureDelayMinutes, undefined);
  assert.equal(stop.arrivalDelayMinutes, undefined);
});

test("clock-only and malformed observations cannot establish date-aware delay", () => {
  assert.equal(row({ scheduledArrival: "23:55", day: 0 }, { actualArrival: "00:05" }).arrivalDelayMinutes, undefined);
  assert.equal(row({ scheduledArrival: "06:00", day: 0 }, { actualArrival: "2026-02-31T06:00:00" }).arrivalDelayMinutes, undefined);
});

test("scheduled ETA contributes no estimate, and an upcoming stop has no actual events", () => {
  const schedule = [station(), station({ stationCode: "BBB", scheduledArrival: "05:00", day: 0 })];
  const stop = running(schedule, {
    currentStation: { code: "AAA" },
    eta: { station: "BBB", kind: "SCHEDULED", time: "2026-12-08T05:00:00+05:30" },
    stops: [station({ stationCode: "BBB", actualArrival: "2026-12-08T05:00:00+05:30" })],
  })[1];
  assert.equal(stop.status, "upcoming");
  assert.equal(stop.actualArrival, undefined);
  assert.equal(stop.expectedArrival, undefined);
  assert.equal(stop.estimatedArrivalDelayMinutes, undefined);
});

test("canonical codes match despite case and whitespace, without matching station names", () => {
  assert.equal(row({}, { stationCode: "aaa", platform: 1 }).platform, "1");
  assert.equal(row({}, { stationCode: "BBB", platform: 1 }).platform, undefined);
});

test("duplicate visits need a matching sequence and station-level reports stay unassigned", () => {
  const schedule = [station(), station({ sequence: 3 })];
  const stops = running(schedule, {
    stops: [station({ sequence: 3, platform: 1 })],
    platformReports: [station({ sequence: undefined, platform: 4 })],
    lastReportedStation: { code: "AAA" },
  });
  assert.equal(stops[0].platform, undefined);
  assert.equal(stops[1].platform, "1");
  assert.equal(findStationIndex(schedule, "AAA"), -1);
  assert.equal(findStationIndex(schedule, "AAA", 3), 1);
});

test("wrong train or originating date cannot be used to enrich a schedule", () => {
  assert.equal(matchJourney(journey({ journeyDate: "2026-12-09" }), trainNumber, date), null);
  assert.equal(matchJourney(journey({ trainNumber: "12018" }), trainNumber, date), null);
});

test("table renders scheduled, rider-reported and unavailable platforms and every delay label", () => {
  const stops = running([
    station({ platform: "5" }),
    station({ stationCode: "BBB" }),
    station({ stationCode: "CCC", scheduledDeparture: "18:00", day: 0 }),
  ], {
    stops: [
      station({ arrivalDelayMinutes: 0, departureDelayMinutes: 6, actualArrival: "2026-12-08T12:00:00Z" }),
      station({ stationCode: "BBB", departureDelayMinutes: -4 }),
      station({ stationCode: "CCC", expectedDeparture: "2026-12-08T18:08:00+05:30" }),
    ],
    platformReports: [station({ stationCode: "BBB", platform: "1A", observationTimestamp: "2020-12-08T09:30:00+05:30" })],
  });
  const html = renderToStaticMarkup(React.createElement(Table, { stops }));
  for (const label of ["On Time", "6 min late", "4 min early", "Est. 8 min late", "Rider reported · stale", "09:30", "Not Available", "1A", "17:30", ">5</div>", ">Scheduled</div>"]) {
    assert.ok(html.includes(label), label);
  }
});

test("provider-expected platforms are not labeled as confirmed or rider-reported", () => {
  const html = renderToStaticMarkup(React.createElement(Table, {
    stops: [station({ platform: "2B", platformSource: "provider-expected" })],
  }));
  assert.match(html, /Provider expected/);
  assert.doesNotMatch(html, /Rider reported/);
});

test("status API normalizes the three endpoint envelopes, serves cached freshness, and refreshes live observations", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: new Date(date + "T08:00:00+05:30") });
  const previousKey = process.env.RAILWAY_API_KEY;
  const previousBase = process.env.RAILWAY_API_BASE_URL;
  process.env.RAILWAY_API_KEY = "isolated-fixture";
  process.env.RAILWAY_API_BASE_URL = "https://railway-fixture.invalid";
  t.after(() => {
    if (previousKey === undefined) delete process.env.RAILWAY_API_KEY;
    else process.env.RAILWAY_API_KEY = previousKey;
    if (previousBase === undefined) delete process.env.RAILWAY_API_BASE_URL;
    else process.env.RAILWAY_API_BASE_URL = previousBase;
  });

  const calls = [];
  t.mock.method(global, "fetch", async (url) => {
    const { pathname, searchParams } = new URL(url);
    const endpoint = pathname.split("/").at(-1);
    const requestDate = searchParams.get("date");
    calls.push(endpoint);
    if (requestDate !== date) return Response.json({ status: "SUCCESS", data: journey() });
    if (endpoint === "route") return Response.json({
      status: "SUCCESS", data: journey({ stops: [
        { sequence: 1, station: { code: " aaa ", name: "Fixture Station" }, scheduledArrival: "06:00",
          actualArrival: date + "T06:04:00+05:30", actualDeparture: null, journeyDay: 0, platform: 2 },
        { sequence: 2, stationCode: "bbb", delayMinutes: "0", platform: "1a" },
      ] }),
    });
    if (endpoint === "platforms") return Response.json({
      status: "SUCCESS", data: journey({ stations: [
        { station: { code: "CCC" }, assignments: [{ platform: "2B" }] },
      ] }),
    });
    return Response.json({
      status: "STALE_DATA",
      data: journey({
        status: "RUNNING",
        currentStation: { code: "BBB", name: "Fixture Station 2" },
        position: { source: "GPS", latitude: 28, longitude: 77, observedAt: date + "T07:00:00+05:30" },
        delayMinutes: null,
        delay: { minutes: 0, stationCode: " aaa ", reference: "ARRIVAL" },
        eta: { source: "SCHEDULED", stationCode: "CCC", value: date + "T08:00:00+05:30" },
      }),
      meta: { freshness: { observedAt: date + "T07:00:00+05:30" } },
    });
  });

  const request = (suffix = "") => GET(
    new NextRequest(`http://localhost/api/railways/trains/12017/status?date=${date}${suffix}`),
    { params: Promise.resolve({ trainNumber }) }
  ).then((response) => response.json());

  const [initial, simultaneous] = await Promise.all([request(), request()]);
  assert.equal(simultaneous.fetchedAt, initial.fetchedAt);
  assert.equal(initial.data.delayMinutes, 0);
  assert.equal(initial.data.delayStationCode, "AAA");
  assert.equal(initial.data.freshness.state, "STALE");
  assert.equal(initial.data.eta.kind, "SCHEDULED");
  assert.equal(initial.data.stops[0].platform, "2");
  assert.equal(initial.data.stops[0].actualArrival, date + "T06:04:00+05:30");
  assert.equal(initial.data.stops[0].actualDeparture, undefined);
  assert.equal(initial.data.stops[1].platform, "1A");
  assert.equal(initial.data.stops[1].delay, 0);
  assert.equal(initial.data.platformReports[0].platform, "2B");
  assert.equal(calls.length, 3);

  t.mock.timers.tick(1_000);
  assert.equal((await request("&refresh=1")).fetchedAt, initial.fetchedAt);
  assert.equal(calls.length, 3);
  t.mock.timers.tick(15_000);
  assert.equal((await request()).fetchedAt, initial.fetchedAt);
  assert.notEqual((await request("&refresh=1")).fetchedAt, initial.fetchedAt);
  assert.equal(calls.filter((call) => call === "platforms").length, 2);
  assert.equal(calls.length, 6);

  const mismatch = await getTrainLiveStatus(trainNumber, "2026-12-09");
  assert.equal(mismatch.error.code, "JOURNEY_MISMATCH");
  assert.equal((await getTrainLiveStatus(trainNumber, "2026-10-01")).error.code, "JOURNEY_DATE_UNSUPPORTED");
  assert.equal(calls.length, 9);

  process.env.RAILWAY_API_BASE_URL = "https://unsupported-fixture.invalid";
  global.fetch.mock.mockImplementation(async (url) => {
    if (new URL(url).pathname.endsWith("/status")) {
      return Response.json({ status: "SUCCESS", data: journey({ delayMinutes: null }) });
    }
    return Response.json({ status: "ERROR", error: { code: "PROVIDER_UNAVAILABLE" } }, { status: 503 });
  });
  const partial = await request();
  assert.equal(partial.ok, true);
  assert.equal(partial.data.stops, undefined);
  assert.equal(partial.data.platformReports, undefined);
  assert.equal(partial.data.delayMinutes, null);

  delete process.env.RAILWAY_API_KEY;
  assert.equal((await request()).ntesUrl, "https://enquiry.indianrail.gov.in/ntes/");
});

test("RailCore documented response maps independently dated live and station fields without inventing values", () => {
  const now = Date.parse(`${date}T08:00:00+05:30`);
  const result = normalizeRailCoreResponse(
    railCorePayload(), trainNumber, date, now, `${date}T08:00:01+05:30`,
  );
  assert.equal(result.ok, true);
  assert.equal(result.data.liveAvailable, true);
  assert.equal(result.data.runningStatus, "RUNNING");
  assert.deepEqual(result.data.lastReportedStation, { code: "AAA", name: "Origin Fixture" });
  assert.deepEqual(result.data.nextStation, { code: "BBB", name: "Intermediate Fixture" });
  assert.equal(result.data.position.latitude, 28.5);
  assert.equal(result.data.progress.percent, 21.5);
  assert.equal(result.data.speedKmph, undefined);
  assert.equal(result.data.delayMinutes, 8);
  assert.equal(result.data.freshness.observedAt, `${date}T07:59:00+05:30`);
  assert.equal(result.data.freshness.updatedAt, `${date}T08:00:00+05:30`);
  assert.equal(result.data.stops[0].actualDeparture, `${date}T06:05:00+05:30`);
  assert.equal(result.data.stops[0].actualArrival, undefined);
  assert.equal(result.data.stops[1].expectedArrival, `${date}T08:23:00+05:30`);
  assert.equal(result.data.stops[1].actualArrival, undefined);
  assert.deepEqual([result.data.stops[1].platform, result.data.stops[1].platformSource], ["1A", "provider-expected"]);
  assert.equal(result.data.stops[1].estimatedArrivalDelayMinutes, 8);
  assert.equal(result.data.stops[1].arrivalDelayMinutes, undefined);
  assert.equal(result.data.stops[2].arrivalDayOffset, 0);
});

test("RailCore identity, stale observations, terminal evidence and cancellation are validated", () => {
  const now = Date.parse(`${date}T08:00:00+05:30`);
  assert.equal(normalizeRailCoreResponse(railCorePayload(), "12015", date, now).error.code, "JOURNEY_MISMATCH");
  assert.equal(normalizeRailCoreResponse(railCorePayload({ journey_date: "2026-12-09" }), trainNumber, date, now).error.code, "JOURNEY_MISMATCH");
  const stale = normalizeRailCoreResponse(railCorePayload({
    freshness: { state: "stale", age_seconds: 2_000, last_reported_at: `${date}T07:20:00+05:30` },
  }), trainNumber, date, now);
  assert.equal(stale.data.liveAvailable, false);
  assert.equal(stale.data.stops, undefined);
  const falseCompletion = normalizeRailCoreResponse(railCorePayload({ status: "COMPLETED" }), trainNumber, date, now);
  assert.equal(falseCompletion.data.liveAvailable, false);
  const cancelled = normalizeRailCoreResponse(railCorePayload({
    status: "CANCELLED", cancellation: { status: "CANCELLED", fully_cancelled: true, message: "Cancelled" },
  }), trainNumber, date, now);
  assert.equal(cancelled.data.runningStatus, "CANCELLED");
  assert.equal(cancelled.data.liveAvailable, true);
});

test("RailCore selection is local evaluation-only, uses documented auth/date, deduplicates and observes quotas", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: new Date(`${date}T08:00:00+05:30`) });
  const names = ["NODE_ENV", "RAILWAY_LIVE_PROVIDER", "RAILCORE_EVALUATION_ENABLED", "RAILCORE_KEY", "RAILCORE_BASE_URL", "RAILCORE_EVALUATION_REQUEST_BUDGET", "RAILCORE_AUTO_REFRESH_ENABLED"];
  const prior = Object.fromEntries(names.map((name) => [name, process.env[name]]));
  process.env.NODE_ENV = "development";
  process.env.RAILWAY_LIVE_PROVIDER = "railcore";
  process.env.RAILCORE_EVALUATION_ENABLED = "true";
  process.env.RAILCORE_KEY = "isolated-evaluation-fixture";
  process.env.RAILCORE_BASE_URL = "https://railcore-fixture.invalid/v1";
  process.env.RAILCORE_EVALUATION_REQUEST_BUDGET = "12";
  t.after(() => names.forEach((name) => prior[name] === undefined ? delete process.env[name] : process.env[name] = prior[name]));

  assert.equal(isRailCoreEvaluationEnabled(), true);
  assert.equal(getRailCoreRefreshIntervalMs(), 0);
  const urls = [];
  const headers = [];
  t.mock.method(global, "fetch", async (url, init) => {
    const parsed = new URL(url);
    urls.push(String(url));
    headers.push(init.headers);
    const fixture = railCorePayload();
    fixture.data.train_number = parsed.pathname.split("/").at(-2);
    fixture.data.journey_date = parsed.searchParams.get("date");
    return Response.json(fixture, {
      headers: {
        "x-railcore-credits-remaining": "499",
        "x-railcore-ratelimit-day-remaining": "99",
        "x-railcore-ratelimit-remaining": "59",
      },
    });
  });
  const [one, duplicate] = await Promise.all([
    getTrainLiveStatus(trainNumber, date),
    getTrainLiveStatus(trainNumber, date),
  ]);
  assert.equal(one.ok, true);
  assert.equal(duplicate.ok, true);
  assert.equal(urls.length, 1);
  assert.match(urls[0], /\/v1\/trains\/12017\/live\?date=2026-12-08$/);
  assert.equal(headers[0]["X-RailCore-Key"], "isolated-evaluation-fixture");
  assert.equal(one.providerUsage.creditsRemaining, 499);
  assert.equal(one.providerUsage.dayRemaining, 99);
  assert.equal(one.providerUsage.minuteRemaining, 59);
  process.env.RAILCORE_AUTO_REFRESH_ENABLED = "true";
  assert.equal(getRailCoreRefreshIntervalMs(), 300_000);
  t.mock.timers.tick(15_000);
  await getTrainLiveStatus(trainNumber, date, true);
  assert.match(urls[1], /max_age=0/);
  await getTrainLiveStatus("12018", date);
  await getTrainLiveStatus(trainNumber, "2026-12-09");
  assert.match(urls[2], /\/trains\/12018\/live\?date=2026-12-08/);
  assert.match(urls[3], /\/trains\/12017\/live\?date=2026-12-09/);

  process.env.NODE_ENV = "production";
  assert.equal(isRailCoreEvaluationEnabled(), false);
  assert.equal((await getTrainLiveStatus(trainNumber, date)).error.code, "LIVE_TRACKING_DISABLED");
  assert.equal(urls.length, 4);
});

test("RailCore rate limits honor Retry-After and stop immediate retries", async (t) => {
  const names = ["NODE_ENV", "RAILWAY_LIVE_PROVIDER", "RAILCORE_EVALUATION_ENABLED", "RAILCORE_KEY", "RAILCORE_BASE_URL"];
  const prior = Object.fromEntries(names.map((name) => [name, process.env[name]]));
  process.env.NODE_ENV = "development";
  process.env.RAILWAY_LIVE_PROVIDER = "railcore";
  process.env.RAILCORE_EVALUATION_ENABLED = "true";
  process.env.RAILCORE_KEY = "isolated-rate-limit-fixture";
  process.env.RAILCORE_BASE_URL = "https://railcore-429-fixture.invalid/v1";
  t.after(() => names.forEach((name) => prior[name] === undefined ? delete process.env[name] : process.env[name] = prior[name]));
  let calls = 0;
  t.mock.method(global, "fetch", async () => {
    calls += 1;
    return Response.json({ success: false, error: { code: "RATE_LIMITED", message: "Slow down" } }, {
      status: 429, headers: { "retry-after": "90" },
    });
  });
  const first = await getTrainLiveStatus("12018", date, true);
  assert.equal(first.error.code, "RATE_LIMITED");
  assert.equal(first.providerUsage.retryAfterSeconds, 90);
  const second = await getTrainLiveStatus("12018", date, true);
  assert.equal(second.error.code, "RATE_LIMITED");
  assert.equal(calls, 1);
});

test("the unavailable view keeps the official NTES link", () => {
  const html = renderToStaticMarkup(React.createElement(Unavailable, {
    message: "Fixture unavailable", ntesUrl: RAILWAY_LINKS.ntes,
  }));
  assert.match(html, /href="https:\/\/enquiry\.indianrail\.gov\.in\/ntes\/"/);
});

test("separate train and date lookups never share running observations, and conflicting responses fail closed", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: new Date(date + "T19:45:00+05:30") });
  const prior = process.env.RAILWAY_API_KEY;
  const priorBase = process.env.RAILWAY_API_BASE_URL;
  process.env.RAILWAY_API_KEY = "fixture-key";
  process.env.RAILWAY_API_BASE_URL = "https://tracking-isolation.invalid";
  t.after(() => {
    if (prior === undefined) delete process.env.RAILWAY_API_KEY;
    else process.env.RAILWAY_API_KEY = prior;
    if (priorBase === undefined) delete process.env.RAILWAY_API_BASE_URL;
    else process.env.RAILWAY_API_BASE_URL = priorBase;
  });

  t.mock.method(global, "fetch", async (url) => {
    const { pathname, searchParams } = new URL(url);
    const [, , , number, endpoint] = pathname.split("/");
    const requested = searchParams.get("date");
    if (endpoint !== "status") return Response.json({ error: { code: "PROVIDER_UNAVAILABLE" } }, { status: 503 });
    const staleYesterday = number === "12017" && requested !== date;
    const inconsistent = number === "12018";
    const status = number === "12015" || number === "12021" ? "COMPLETED" : number === "12019" ? "NOT_STARTED" : "RUNNING";
    return Response.json({ status: "SUCCESS", data: {
      trainNumber: number === "12020" ? "12017" : number,
      journeyDate: requested,
      status,
      currentStation: { code: number === "12017" ? "DWO" : "AAA" },
      nextStation: { code: "BBB" },
      destination: number === "12015" || number === "12021" ? { code: "AAA" } : undefined,
      stops: number === "12015" ? [{ stationCode: "AAA", actualArrival: date + "T19:38:00+05:30" }]
        : number === "12021" ? [{ stationCode: "AAA", actualArrival: "19:38" }] : undefined,
      delay: { minutes: 0, stationCode: "AAA", reference: "ARRIVAL" },
      observedAt: staleYesterday ? requested + "T19:40:00+05:30" : date + "T19:40:00+05:30",
      position: inconsistent ? undefined : {
        source: "GPS", latitude: 28, longitude: 77,
        observedAt: (staleYesterday ? requested : date) + "T19:40:00+05:30",
      },
      eta: { source: inconsistent ? "SCHEDULED" : "OBSERVED", value: date + "T12:55:00+05:30" },
    } });
  });
  const [todayRun, otherTrain, yesterday, conflict, notStarted, mismatch, unprovenCompletion] = await Promise.all([
    getTrainLiveStatus("12017", date),
    getTrainLiveStatus("12015", date),
    getTrainLiveStatus("12017", "2026-12-07"),
    getTrainLiveStatus("12018", date),
    getTrainLiveStatus("12019", date),
    getTrainLiveStatus("12020", date),
    getTrainLiveStatus("12021", date),
  ]);
  assert.deepEqual([todayRun.data.currentStation.code, otherTrain.data.currentStation.code], ["DWO", "AAA"]);
  assert.equal(todayRun.data.delayMinutes, 0);
  assert.equal(otherTrain.data.runningStatus, "COMPLETED");
  assert.equal(otherTrain.data.nextStation, undefined);
  assert.equal(otherTrain.data.freshness.observedAt, date + "T19:38:00+05:30");
  assert.equal(unprovenCompletion.data.runningStatus, undefined);
  assert.equal(unprovenCompletion.data.liveAvailable, false);
  assert.equal(yesterday.data.journeyDate, "2026-12-07");
  assert.equal(yesterday.data.freshness.state, "STALE");
  assert.equal(yesterday.data.freshness.observedAt, "2026-12-07T19:40:00+05:30");
  assert.equal(conflict.data.liveAvailable, false);
  assert.equal(conflict.data.currentStation, undefined);
  assert.equal(conflict.data.delayMinutes, null);
  assert.equal(conflict.data.freshness, undefined);
  assert.equal(notStarted.data.runningStatus, "NOT_STARTED");
  assert.equal(notStarted.data.delayMinutes, null);
  assert.equal(notStarted.data.currentStation, undefined);
  assert.equal(mismatch.ok, false);
});

test("verified disruptions and observed arrivals are distinct from inferred route progress", () => {
  const schedule = ["AAA", "BBB", "CCC", "DDD"].map((stationCode, i) => station({ stationCode, sequence: i }));
  const stops = [
    station({ stationCode: "BBB", actualArrival: date + "T09:00:00+05:30" }),
    station({ stationCode: "DDD", status: "skipped" }),
  ];
  const live = { currentStation: { code: "CCC" }, stops };
  assert.deepEqual(running(schedule, live).map(s => s.status), ["passed", "arrived", "current", "skipped"]);
  assert.deepEqual(running(schedule, { ...live, runningStatus: "DIVERTED" }).map(s => s.status), ["unknown", "arrived", "current", "skipped"]);
  assert.ok(running(schedule, { runningStatus: "CANCELLED" }).every(s => s.status === "cancelled"));
});

test("route search resolves overnight origin dates, repeated stops and verified classes", () => {
  const { scheduledSegment } = require("../lib/railways/route-search.ts");
  const train = { trainNumber, trainName: "Fixture", dataVersion: "fixture", runningDays: { MON: true },
    availableClasses: ["CC"], classesVerified: false };
  const booking = { srcStn: "AAA", destStn: "BBB", boardingDateISO: "2026-12-08" };
  const schedule = { trainNumber, dataVersion: "fixture", stops: [
    { stationCode: "BBB", sequence: 1, arrivalTime: "22:00", arrivalDayOffset: 0 },
    { stationCode: "AAA", sequence: 2, departureTime: "23:00", departureDayOffset: 1, boardingAllowed: false },
    { stationCode: "AAA", sequence: 3, departureTime: "23:55", departureDayOffset: 1, boardingAllowed: true },
    { stationCode: "BBB", sequence: 4, arrivalTime: "00:45", arrivalDayOffset: 2, alightingAllowed: true },
  ] };
  const result = scheduledSegment(train, schedule, booking);
  assert.equal(result.originatingDate, "2026-12-07");
  assert.equal(result.boardingStation.sequence, 3);
  assert.equal(result.destinationStation.arrivalDate, "2026-12-09");
  assert.equal(result.durationMinutes, 50);
  assert.deepEqual(result.availableClasses, []);
  assert.equal(scheduledSegment(train, schedule, { ...booking, classCode: "CC" }), undefined);
  assert.deepEqual(scheduledSegment({ ...train, classesVerified: true }, schedule, { ...booking, classCode: "CC" }).availableClasses, ["CC"]);
});

test("documented station renames match canonical records without conflating distinct terminals", () => {
  const { stationCodeVariants } = require("../lib/railways/station-codes.ts");
  assert.deepEqual(stationCodeVariants(" csmt "), ["CSMT", "CSTM"]);
  assert.deepEqual(stationCodeVariants("BCT"), ["MMCT", "BCT"]);
  assert.equal(running([station({ stationCode: "CSTM" })], {
    stops: [station({ stationCode: "CSMT", platform: 2 })],
  })[0].platform, "2");
  assert.equal(running([station({ stationCode: "CSTM" })], {
    stops: [station({ stationCode: "MMCT", platform: 2 })],
  })[0].platform, undefined);
});

test("published route order and journey time reject pre-origin and reversed position evidence", () => {
  const { datedJourneyEvent, routeStationOrder, terminalArrival } = require("../lib/railways/live-evidence.ts");
  const origin = Date.parse(date + "T00:00:00+05:30");
  const now = Date.parse(date + "T20:00:00+05:30");
  const stops = [{ stationCode: "AAA" }, { stationCode: "ALD", actualArrival: date + "T19:48:00+05:30" }];
  assert.equal(datedJourneyEvent("2026-12-07T23:58:00+05:30", origin, now), null);
  assert.equal(datedJourneyEvent(date + "T21:00:00+05:30", origin, now), null);
  assert.equal(terminalArrival(stops, "PRYJ", origin, now).value, date + "T19:48:00+05:30");
  assert.equal(terminalArrival(stops, "AAA", origin, now), null);
  assert.deepEqual(routeStationOrder(stops, "PRYJ", "AAA"), { currentMatches: true, nextMatches: false });
  assert.deepEqual(routeStationOrder(stops, "OTHER", "AAA"), { currentMatches: false, nextMatches: true });
});

test("disabled delay display suppresses derived and explicit delays, independently of actual times", () => {
  const stops = running([station({ scheduledArrival: "06:00", day: 0 })], {
    stationDelaysEnabled: false,
    stops: [station({ actualArrival: date + "T06:05:00+05:30", arrivalDelayMinutes: 5, platform: 2 })],
  });
  assert.equal(stops[0].actualArrival, date + "T06:05:00+05:30");
  assert.equal(stops[0].platform, "2");
  assert.equal(stops[0].arrivalDelayMinutes, undefined);
});

test("timetable repair trims only untimed rows outside unambiguous master endpoints", () => {
  const { audit, endpointWindow } = require("./audit-railway-timetable.cjs");
  const train = { trainNumber, originStationCode: "AAA", destinationStationCode: "CCC" };
  const stops = [
    station({ sequence: 1, stationCode: "XX-OUT" }),
    station({ sequence: 2, stationCode: "AAA", departureTime: "06:00", departureDayOffset: 0 }),
    station({ sequence: 3, stationCode: "BBB", arrivalTime: "07:00", arrivalDayOffset: 0 }),
    station({ sequence: 4, stationCode: "CCC", arrivalTime: "08:00", arrivalDayOffset: 0 }),
  ];
  const window = endpointWindow(stops, train);
  assert.deepEqual(window.stops, stops.slice(1));
  assert.equal(stops.length, 4);
  assert.equal(endpointWindow([{ ...stops[0], departureTime: "05:00" }, ...stops.slice(1)], train), null);
  const source = { stations: stops.slice(1), trains: [train], schedules: [{ trainNumber, stops }] };
  const report = audit(source);
  assert.equal(report.ready.length, 1);
  assert.equal(report.metrics.before.unknownStationReferences, 1);
  assert.equal(report.metrics.after.unknownStationReferences, 0);
  assert.equal(audit(source, [{ trainNumber, reason: "Fixture conflict" }]).quarantined.length, 1);
  const reversed = [...stops];
  reversed[2] = { ...reversed[2], arrivalTime: "05:00" };
  const rejected = audit({ ...source, schedules: [{ trainNumber, stops: reversed }] });
  assert.equal(rejected.ready.length, 0);
  assert.equal(rejected.quarantined[0].summary.after.chronologyReversal.length, 1);
});

test("published class and service day evidence applies on the originating date within its edition", () => {
  const { scheduledSegment } = require("../lib/railways/route-search.ts");
  const train = {
    trainNumber, dataVersion: "fixture", runningDays: { TUE: true }, publishedRunningDays: { WED: true },
    availableClasses: ["3E"], classesVerified: true,
    classSource: {
      name: "Fixture publication", url: "https://example.invalid/timetable",
      effectiveFrom: "2026-01-01", effectiveThrough: "2026-12-31",
    },
  };
  const schedule = { trainNumber, dataVersion: "fixture", stops: [
    { stationCode: "AAA", sequence: 1, departureTime: "08:15", departureDayOffset: 0 },
    { stationCode: "BBB", sequence: 2, arrivalTime: "09:15", arrivalDayOffset: 0 },
  ] };
  const search = { srcStn: "AAA", destStn: "BBB", classCode: "3E" };
  assert.equal(scheduledSegment(train, schedule, { ...search, boardingDateISO: "2026-12-08" }), undefined);
  assert.equal(scheduledSegment(train, schedule, { ...search, boardingDateISO: "2026-12-09" }).classSource, train.classSource);
  assert.equal(scheduledSegment(train, schedule, { ...search, boardingDateISO: "2027-01-05" }), undefined);
  const general = scheduledSegment(train, schedule, {
    ...search, classCode: "", boardingDateISO: "2027-01-05",
  });
  assert.deepEqual(general.availableClasses, []);
});

test("Railway Board cells preserve supported classes, exclusions and explicit journey days", () => {
  const { parseBoardClasses, parseBoardDays, parseEvent, publicationSource } = require("./enrich-railway-timetable.cjs");
  assert.deepEqual(parseBoardClasses("1A,2A,3A,3E, SL,II,P\n2S,EV"), ["1A","2A","3A","3E","SL","2S","EV"]);
  assert.throws(() => parseBoardClasses("1A, 3"), /Ambiguous/);
  assert.equal(parseBoardDays("Except Tu").TUE, false);
  assert.equal(parseBoardDays("Except Tu").WED, true);
  assert.throws(() => parseBoardDays("M,Tu/Th,Sa"), /Ambiguous/);
  assert.deepEqual(parseEvent("2@04.50"), { time: "04:50", offset: 2, minutes: 3170 });
  assert.throws(() => parseEvent("24.01"), /Invalid/);
  assert.throws(() => publicationSource("https://example.invalid/table.pdf#page=1", "2026-01-01", "2026-12-31"), /Railway Board/);
  assert.throws(() => publicationSource("https://rb.indianrailways.gov.in/uploads/directorate/coaching/TAG_2026/75.pdf#page=1",
    "2026-02-31", "2026-12-31"), /Railway Board/);
});

test("enrichment leaves Phase 2 intact and restores only complete, explicitly reconciled published routes", () => {
  const { enrich } = require("./enrich-railway-timetable.cjs");
  const row = {
    trainNumber, trainName: "Fixture", category: "Express", origin: "AAA", destination: "CCC",
    days: "Daily", classes: "3E,SL",
    url: "https://rb.indianrailways.gov.in/uploads/directorate/coaching/TAG_2026/75.pdf#page=1",
    effectiveFrom: "2026-01-01", effectiveThrough: "2026-12-31",
    stops: [{ code: "AAA", departure: "23.55" }, { code: "CCC", arrival: "1@00.18" }],
  };
  const snapshot = {
    stations: ["AAA","BBB","CCC"].map(stationCode => ({ stationCode, stationName: stationCode })),
    trains: [{ trainNumber, originStationCode: "AAA", destinationStationCode: "BBB", availableClasses: [] }],
    schedules: [], quarantine: [{ trainNumber, original: { trainNumber, stops: [] }, issues: { endpointMismatch: [true] } }],
  };
  const before = JSON.stringify(snapshot);
  const conflicting = enrich(snapshot, { records: [row] });
  assert.equal(conflicting.schedules.length, 0);
  assert.match(conflicting.unresolved[0].reason, /exact prior route/);
  const repaired = { ...row, replaces: { origin: "AAA", destination: "BBB" } };
  const invalid = enrich(snapshot, { records: [{ ...repaired, stops: [{ code: "AAA", departure: "23.55" }, { code: "CCC", arrival: "00.18" }] }] });
  assert.equal(invalid.quarantine.length, 1);
  assert.match(invalid.unresolved[0].reason, /chronologyReversal/);
  const verified = enrich(snapshot, { records: [repaired] });
  assert.equal(verified.changes[0].action, "restored");
  assert.equal(verified.quarantine.length, 0);
  assert.equal(verified.schedules[0].stops[1].eventSource, row.url);
  assert.equal(verified.schedules[0].stops[1].arrivalDayOffset, 1);
  assert.deepEqual(verified.trains[0].availableClasses, ["3E", "SL"]);
  assert.equal(JSON.stringify(snapshot), before);
  assert.equal(snapshot.quarantine.length, 1);
  const invalidClass = enrich(snapshot, { records: [{ ...row, stops: undefined }] });
  assert.equal(invalidClass.changes.length, 0);
});

test("date-scoped Board schedules search by originating date and omit unknown classes only for specific filters", () => {
  const { scheduledSegment } = require("../lib/railways/route-search.ts");
  const source = {
    name:"Board fixture", url:"https://example.invalid/table", effectiveFrom:"2026-12-01", effectiveThrough:"2026-12-31",
  };
  const train = { trainNumber, dataVersion:"fixture", runningDays:{ THU:true }, availableClasses:[], classesVerified:false };
  const schedule = { trainNumber, dataVersion:"fixture", timetableSource:source, stops:[
    { stationCode:"AAA", sequence:2, departureTime:"05:30", departureDayOffset:1, boardingAllowed:true },
    { stationCode:"BBB", sequence:3, arrivalTime:"08:30", arrivalDayOffset:1, alightingAllowed:true },
  ] };
  const query = { srcStn:"AAA", destStn:"BBB", boardingDateISO:"2027-01-01" };
  assert.equal(scheduledSegment(train, schedule, query).originatingDate, "2026-12-31");
  assert.equal(scheduledSegment(train, schedule, query).timetableSource, source);
  assert.equal(scheduledSegment(train, schedule, { ...query, classCode:"3E" }), undefined);
  assert.equal(scheduledSegment(train, schedule, { ...query, boardingDateISO:"2027-01-08" }), undefined);
});
