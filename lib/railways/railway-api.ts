/**
 * Railway provider selection and Railway Engine adapter — server-side only.
 * RailCore's distinct evaluation-only adapter lives in railcore-provider.ts.
 * Keep all provider credentials in server-side environment variables.
 *
 * When the key is absent or the provider is unreachable, callers degrade to
 * the official NTES fallback links shown in the UI. No paid fallback exists.
 */
import type {
  RailwayApiResult,
  RailwayFreshness,
  RailwayLiveStatus,
  RailwayRouteStop,
  RailwaySchedule,
  RailwayStation,
  RailwayTrainSummary,
} from "./railway-types";

import { dateTime, isJourneyDate, matchStation, normalizePlatform, timeValue } from "./station-running-status";

import { datedJourneyEvent, routeStationOrder, terminalArrival } from "./live-evidence";
import { stationCode } from "./station-codes";
import {
  getRailCoreRefreshIntervalMs,
  getRailCoreTrainLiveStatus,
  isRailCoreConfigured,
} from "./railcore-provider";

const DEFAULT_BASE_URL = "https://railway-engine.apkscope.workers.dev";
const DEFAULT_TIMEOUT_MS = 10_000;
/** Short-lived, process-local provider cache. */
const CACHE_TTL_MS = 60_000;
const cache = new Map<string, { at: number; result: RailwayApiResult<unknown> }>();
const pending = new Map<string, Promise<RailwayApiResult<unknown>>>();
const requestTimes: number[] = [];
let providerBackoffUntil = 0;
let consecutiveProviderFailures = 0;
const MIN_REFRESH_MS = 15_000;

export function isRailwayApiConfigured(): boolean {
  return Boolean(process.env.RAILWAY_API_KEY?.trim());
}

export type RailwayLiveProvider = "railway-engine" | "railcore";

export function getSelectedRailwayLiveProvider(): RailwayLiveProvider {
  return process.env.RAILWAY_LIVE_PROVIDER?.trim().toLowerCase() === "railcore" ? "railcore" : "railway-engine";
}

export function isLiveTrackingConfigured(): boolean {
  return getSelectedRailwayLiveProvider() === "railcore" ? isRailCoreConfigured() : isRailwayApiConfigured();
}

export function getLiveTrackingRefreshIntervalMs(): number {
  return getSelectedRailwayLiveProvider() === "railcore" ? getRailCoreRefreshIntervalMs() : 300_000;
}

export function getRailwayProviderCapabilities() {
  if (getSelectedRailwayLiveProvider() === "railcore") {
    const configured = isRailCoreConfigured();
    return {
      liveTracking: configured && process.env.RAILWAY_LIVE_TRACKING_ENABLED !== "false",
      stationDelays: configured && process.env.RAILWAY_STATION_DELAYS_ENABLED !== "false",
      platforms: configured && process.env.RAILWAY_PLATFORMS_ENABLED !== "false",
      actualTimings: configured && process.env.RAILWAY_ACTUAL_TIMINGS_ENABLED !== "false",
    };
  }
  const configured = isRailwayApiConfigured();
  return {
    liveTracking: configured && process.env.RAILWAY_LIVE_TRACKING_ENABLED !== "false",
    stationDelays: configured && process.env.RAILWAY_STATION_DELAYS_ENABLED !== "false",
    platforms: configured && process.env.RAILWAY_PLATFORMS_ENABLED !== "false",
    actualTimings: configured && process.env.RAILWAY_ACTUAL_TIMINGS_ENABLED !== "false",
  };
}

export function getRailwayApiBaseUrl(): string {
  return (
    process.env.RAILWAY_API_BASE_URL?.trim().replace(/\/+$/, "") ||
    DEFAULT_BASE_URL
  );
}

function getTimeoutMs(): number {
  const v = Number(process.env.RAILWAY_API_TIMEOUT_MS);
  return Number.isFinite(v) && v > 0 ? v : DEFAULT_TIMEOUT_MS;
}

interface Envelope {
  status?: string;
  data?: unknown;
  error?: { code?: string; message?: string };
  meta?: { freshness?: RailwayFreshness };
}

async function railwayFetch<T>(
  path: string,
  cacheKey: string,
  ttlMs = CACHE_TTL_MS,
  refresh = false
): Promise<RailwayApiResult<T>> {
  const apiKey = process.env.RAILWAY_API_KEY?.trim();
  if (!apiKey) {
    return {
      ok: false,
      error: {
        code: "RAILWAY_API_NOT_CONFIGURED",
        message: "Live railway data provider is not configured.",
      },
    };
  }

  const base = getRailwayApiBaseUrl();
  cacheKey = `${base}:${cacheKey}`;
  const cached = cache.get(cacheKey);
  const age = cached ? Date.now() - cached.at : Infinity;
  if (cached && (!cached.result.ok ? age < ttlMs : age < (refresh ? MIN_REFRESH_MS : ttlMs))) {
    return cached.result as RailwayApiResult<T>;
  }

  const ongoing = pending.get(cacheKey);
  if (ongoing) return ongoing as Promise<RailwayApiResult<T>>;
  const now = Date.now();
  while (requestTimes.length && requestTimes[0] <= now - 60_000) requestTimes.shift();
  if (now < providerBackoffUntil || requestTimes.length >= 60) {
    return {
      ok: false,
      error: { code: "RATE_LIMITED", message: "Railway data provider is cooling down. Try again shortly.", retryable: true },
    };
  }

  requestTimes.push(now);
  const request = fetchProvider<T>(base, path, apiKey).then((result) => {
    if (result.ok) {
      consecutiveProviderFailures = 0;
      providerBackoffUntil = 0;
    } else if (result.error?.retryable) {
      consecutiveProviderFailures += 1;
      const backoffMs = Math.min(60_000, 1_000 * (2 ** Math.min(consecutiveProviderFailures - 1, 6)));
      providerBackoffUntil = Math.max(providerBackoffUntil, Date.now() + backoffMs);
    }
    if (result.ok || result.error?.code === "PROVIDER_RATE_LIMITED") {
      cache.set(cacheKey, { at: Date.now(), result });
      if (cache.size > 500) {
        const oldest = cache.keys().next().value;
        if (oldest) cache.delete(oldest);
      }
    }
    return result;
  }).finally(() => pending.delete(cacheKey));
  pending.set(cacheKey, request);
  return request;
}

async function fetchProvider<T>(base: string, path: string, apiKey: string): Promise<RailwayApiResult<T>> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), getTimeoutMs());
  try {
    const res = await fetch(`${base}${path}`, {
      headers: { "x-api-key": apiKey, accept: "application/json" },
      signal: controller.signal,
      cache: "no-store",
    });
    const body = (await res.json().catch(() => null)) as Envelope | null;

    if (res.status === 429 || body?.error?.code === "PROVIDER_RATE_LIMITED") {
      const retryAfter = res.headers.get("retry-after");
      const seconds = Number(retryAfter);
      const retryMs = retryAfter && seconds > 0 ? seconds * 1000 : Date.parse(retryAfter ?? "") - Date.now();
      providerBackoffUntil = Date.now() + Math.max(60_000, retryMs || 0);
      consecutiveProviderFailures += 1;
      return {
        ok: false,
        error: {
          code: "RATE_LIMITED",
          message: "Railway data provider rate limit reached. Try again shortly.",
          retryable: true,
        },
      };
    }
    if (!res.ok || !body) {
      return {
        ok: false,
        error: {
          code: body?.error?.code || `HTTP_${res.status}`,
          message:
            body?.error?.message ||
            "Railway data provider request failed.",
          retryable: res.status >= 500 || res.status === 429,
        },
      };
    }
    if (body.status === "ERROR" || body.error) {
      const code = body.error?.code || "PROVIDER_ERROR";
      return {
        ok: false,
        error: {
          code,
          message: body.error?.message || "Railway data provider error.",
          retryable: code === "PROVIDER_UNAVAILABLE",
        },
      };
    }

    if (body.data == null) {
      return { ok: false, error: { code: "EMPTY_RESPONSE", message: "The railway provider returned no data." } };
    }
    const freshness = body.status === "STALE_DATA"
      ? { ...(asRecord(body.data)?.freshness as RailwayFreshness | undefined), ...body.meta?.freshness, state: "STALE" }
      : body.meta?.freshness;
    return { ok: true, data: body.data as T, freshness, fetchedAt: new Date().toISOString() };
  } catch (error) {
    const aborted = error instanceof Error && error.name === "AbortError";
    return {
      ok: false,
      error: {
        code: aborted ? "TIMEOUT" : "NETWORK_ERROR",
        message: aborted
          ? "Railway data provider timed out."
          : "Could not reach the railway data provider.",
        retryable: true,
      },
    };
  } finally {
    clearTimeout(timer);
  }
}

function asRecord(v: unknown): Record<string, unknown> | null {
  return v && typeof v === "object" ? (v as Record<string, unknown>) : null;
}
function str(v: unknown): string | undefined {
  return typeof v === "string" && v.trim() ? v.trim() : undefined;
}
function num(v: unknown): number | undefined {
  if (typeof v !== "number" && (typeof v !== "string" || !v.trim())) return undefined;
  const n = Number(v);
  return Number.isFinite(n) ? n : undefined;
}

function normalizeStation(v: unknown): RailwayStation | null {
  const r = asRecord(v);
  if (!r) return null;
  const code = str(r.code) || str(r.stationCode);
  const name = str(r.name) || str(r.stationName);
  if (!code || !name) return null;
  return {
    code: code.toUpperCase(),
    name,
    city: str(r.city),
    state: str(r.state),
  };
}

function normalizeTrain(v: unknown): RailwayTrainSummary | null {
  const r = asRecord(v);
  if (!r) return null;
  const number = str(r.number) || str(r.trainNumber);
  const name = str(r.name) || str(r.trainName);
  if (!number) return null;
  return {
    number,
    name: name || `Train ${number}`,
    originCode: str(r.originCode)?.toUpperCase(),
    destinationCode: str(r.destinationCode)?.toUpperCase(),
  };
}

// ---------------------------------------------------------------- Stations

export async function searchRailwayStations(
  query: string,
  limit = 12
): Promise<RailwayApiResult<RailwayStation[]>> {
  const q = query.trim();
  if (q.length < 2) {
    return { ok: true, data: [] };
  }
  const res = await railwayFetch<unknown>(
    `/v1/stations/search?q=${encodeURIComponent(q)}&limit=${limit}`,
    `stations:${q.toLowerCase()}:${limit}`,
    5 * 60_000
  );
  if (!res.ok) return { ok: false, error: res.error };
  const list = Array.isArray(res.data)
    ? res.data
    : (asRecord(res.data)?.results as unknown[] | undefined) || [];
  return {
    ok: true,
    data: list.map(normalizeStation).filter((s): s is RailwayStation => !!s),
  };
}

// ---------------------------------------------------------------- Trains

export async function searchRailwayTrains(
  query: string,
  limit = 12
): Promise<RailwayApiResult<RailwayTrainSummary[]>> {
  const q = query.trim();
  if (q.length < 2) return { ok: true, data: [] };
  const res = await railwayFetch<unknown>(
    `/v1/trains/search?q=${encodeURIComponent(q)}&limit=${limit}`,
    `trains:${q.toLowerCase()}:${limit}`,
    2 * 60_000
  );
  if (!res.ok) return { ok: false, error: res.error };
  const list = Array.isArray(res.data)
    ? res.data
    : (asRecord(res.data)?.results as unknown[] | undefined) || [];
  return {
    ok: true,
    data: list.map(normalizeTrain).filter((t): t is RailwayTrainSummary => !!t),
  };
}

// ------------------------------------------------------- Live status/route

function normalizeStop(v: unknown): RailwayRouteStop | null {
  const r = asRecord(v);
  if (!r) return null;
  const station = asRecord(r.station);
  const code = stationCode(str(station?.code) ?? str(r.stationCode) ?? str(r.code));
  if (!code) return null;
  return {
    stationCode: code,
    stationName: str(station?.name) ?? str(r.stationName) ?? str(r.name),
    sequence: num(r.sequence),
    scheduledArrival: timeValue(r.scheduledArrival ?? r.arrival),
    scheduledDeparture: timeValue(r.scheduledDeparture ?? r.departure),
    actualArrival: timeValue(r.actualArrival),
    actualDeparture: timeValue(r.actualDeparture),
    expectedArrival: timeValue(r.expectedArrival),
    expectedDeparture: timeValue(r.expectedDeparture),
    arrivalDelayMinutes: num(r.arrivalDelayMinutes),
    departureDelayMinutes: num(r.departureDelayMinutes),
    estimatedArrivalDelayMinutes: num(r.estimatedArrivalDelayMinutes),
    estimatedDepartureDelayMinutes: num(r.estimatedDepartureDelayMinutes),
    delay: num(r.delayMinutes) ?? num(r.delay),
    halt: typeof r.halt === "boolean" ? r.halt : undefined,
    day: num(r.day ?? r.journeyDay),
    arrivalDayOffset: num(r.arrivalDayOffset),
    departureDayOffset: num(r.departureDayOffset),
    platform: normalizePlatform(r.platform),
    distanceKm: num(r.distanceKm ?? r.distance),
    observationTimestamp: timeValue(r.observedAt),
    status: ({
      ARRIVED: "arrived", DEPARTED: "departed", PASSED: "passed", SKIPPED: "skipped",
      DIVERTED: "diverted", CANCELLED: "cancelled",
    } as const)[str(r.status)?.toUpperCase() as "ARRIVED"],
  };
}

function normalizeStops(raw: unknown): RailwayRouteStop[] {
  return Array.isArray(raw)
    ? raw.map(normalizeStop).filter((stop): stop is RailwayRouteStop => stop !== null)
    : [];
}

function journeyPayload(raw: unknown, train: string, date: string) {
  const data = asRecord(raw);
  return data && String(data.trainNumber) === train && (data.journeyDate ?? data.date) === date
    ? data
    : null;
}

function normalizePlatformReports(data: Record<string, unknown> | null): RailwayRouteStop[] {
  if (!Array.isArray(data?.stations)) return [];
  return data.stations.flatMap((raw) => {
    const entry = asRecord(raw);
    const station = stationCode(str(asRecord(entry?.station)?.code));
    const assignment = Array.isArray(entry?.assignments) ? asRecord(entry.assignments[0]) : null;
    const platform = normalizePlatform(assignment?.platform);
    return station && platform
      ? [{ stationCode: station, platform, observationTimestamp: timeValue(data.observedAt) }]
      : [];
  });
}

export async function getTrainLiveStatus(
  trainNumber: string,
  date?: string,
  refresh = false
): Promise<RailwayApiResult<RailwayLiveStatus>> {
  if (getSelectedRailwayLiveProvider() === "railcore") {
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", dateStyle: "short" }).format(new Date());
    const capabilities = getRailwayProviderCapabilities();
    if (!capabilities.liveTracking) return {
      ok: false,
      error: { code: "LIVE_TRACKING_DISABLED", message: "Live tracking is disabled for the selected provider." },
    };
    const result = await getRailCoreTrainLiveStatus(trainNumber, date ?? today, refresh);
    if (!result.ok || !result.data) return result;
    const data = result.data;
    return {
      ...result,
      data: {
        ...data,
        stationDelaysEnabled: capabilities.stationDelays,
        delayMinutes: capabilities.stationDelays ? data.delayMinutes : null,
        eta: capabilities.actualTimings || data.eta?.kind?.toUpperCase() !== "ACTUAL" ? data.eta : undefined,
        stops: data.stops?.map((stop) => ({
          ...stop,
          actualArrival: capabilities.actualTimings ? stop.actualArrival : undefined,
          actualDeparture: capabilities.actualTimings ? stop.actualDeparture : undefined,
          expectedArrival: capabilities.actualTimings ? stop.expectedArrival : undefined,
          expectedDeparture: capabilities.actualTimings ? stop.expectedDeparture : undefined,
          platform: capabilities.platforms ? stop.platform : undefined,
          platformSource: capabilities.platforms ? stop.platformSource : undefined,
          arrivalDelayMinutes: capabilities.stationDelays ? stop.arrivalDelayMinutes : undefined,
          departureDelayMinutes: capabilities.stationDelays ? stop.departureDelayMinutes : undefined,
          estimatedArrivalDelayMinutes: capabilities.stationDelays ? stop.estimatedArrivalDelayMinutes : undefined,
          estimatedDepartureDelayMinutes: capabilities.stationDelays ? stop.estimatedDepartureDelayMinutes : undefined,
        })),
      },
    };
  }
  const num_ = trainNumber.trim();
  if (!/^\d{4,6}$/.test(num_)) {
    return {
      ok: false,
      error: { code: "INVALID_TRAIN_NUMBER", message: "Enter a valid train number." },
    };
  }
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", dateStyle: "short" }).format(new Date());
  const journeyDate = date ?? today;
  if (!isJourneyDate(journeyDate)) {
    return { ok: false, error: { code: "INVALID_DATE", message: "Enter a valid originating journey date." } };
  }
  const daysFromToday = (Date.parse(journeyDate) - Date.parse(today)) / 86_400_000;
  if (daysFromToday < -1 || daysFromToday > 90) {
    return { ok: false, error: { code: "JOURNEY_DATE_UNSUPPORTED", message: "Railway Engine does not cover this journey date. Check official NTES for running status." } };
  }
  const path = `/v1/train/${num_}`;
  const query = `?date=${journeyDate}`;
  const key = `${num_}:${journeyDate}`;
  const liveWindow = daysFromToday <= 7;
  const capabilities = getRailwayProviderCapabilities();
  const [res, route, platforms] = await Promise.all([
    liveWindow && capabilities.liveTracking
      ? railwayFetch<unknown>(`${path}/status${query}`, `status:${key}`, 30_000, refresh) : undefined,
    capabilities.liveTracking || capabilities.actualTimings || capabilities.stationDelays
      ? railwayFetch<unknown>(`${path}/route${query}`, `route:${key}`, 60_000, refresh) : undefined,
    liveWindow && capabilities.platforms
      ? railwayFetch<unknown>(`${path}/platforms${query}`, `platforms:${key}`, 600_000, refresh) : undefined,
  ]);
  const statusData = journeyPayload(res?.data, num_, journeyDate);
  const routeData = journeyPayload(route?.data, num_, journeyDate);
  const reports = normalizePlatformReports(journeyPayload(platforms?.data, num_, journeyDate));
  const routeStops = normalizeStops(routeData?.stops);
  if (!statusData && !routeStops.length && !reports.length) {
    return {
      ok: false,
      error: res?.error ?? route?.error ?? platforms?.error
        ?? { code: "JOURNEY_MISMATCH", message: "No railway data matched this train and journey date." },
    };
  }
  const status = str(statusData?.status ?? statusData?.runningStatus)?.toUpperCase().replace(/[ -]+/g, "_");
  const operational = status && [
    "NOT_STARTED", "RUNNING", "COMPLETED", "CANCELLED", "PARTIALLY_CANCELLED", "DIVERTED", "RESCHEDULED",
  ].includes(status) ? status : undefined;
  const stationary = operational === "NOT_STARTED" || operational === "CANCELLED";
  const positionRecord = asRecord(statusData?.position);
  const rawFreshness = { ...asRecord(statusData?.freshness), ...res?.freshness };
  const observedAt = str(rawFreshness.observedAt ?? statusData?.observedAt ?? positionRecord?.observedAt);
  const observed = observedAt ? dateTime(observedAt) : null;
  const observedDate = observed === null ? undefined : new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata", dateStyle: "short",
  }).format(observed);
  const latitude = num(positionRecord?.latitude);
  const longitude = num(positionRecord?.longitude);
  const gpsObservedAt = str(positionRecord?.observedAt);
  const originAt = Date.parse(`${journeyDate}T00:00:00+05:30`);
  const now = Date.now();
  const gpsObserved = datedJourneyEvent(gpsObservedAt, originAt, now);
  const reportedCode = stationCode(str(asRecord(statusData?.lastReportedStation ?? statusData?.lastStation ?? statusData?.currentStation)?.code));
  const gpsStation = stationCode(str(positionRecord?.stationCode));
  const hasGps = ["GPS", "LIVE_GPS"].includes(str(positionRecord?.source)?.toUpperCase() ?? "")
    && latitude != null && longitude != null && !(latitude === 0 && longitude === 0)
    && Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180 && gpsObserved !== null
    && (!reportedCode || !gpsStation || reportedCode === gpsStation);
  const validEvent = (time: string | null | undefined) => datedJourneyEvent(time, originAt, now);
  const removeInvalidActuals = (stop: RailwayRouteStop): RailwayRouteStop => ({
    ...stop,
    actualArrival: validEvent(stop.actualArrival) !== null ? stop.actualArrival : undefined,
    actualDeparture: validEvent(stop.actualDeparture) !== null ? stop.actualDeparture : undefined,
  });
  const providedStops = normalizeStops(statusData?.stops ?? statusData?.route).map(removeInvalidActuals);
  const validEvents = (stationary ? [] : providedStops.concat(routeStops))
    .flatMap(stop => [stop.actualArrival, stop.actualDeparture].flatMap(value => {
      const timestamp = validEvent(value);
      return timestamp !== null ? [{ stop, timestamp, value }] : [];
    }));
  const datedPosition = reportedCode
    ? validEvents.filter(event => event.stop.stationCode === reportedCode).sort((a, b) => b.timestamp - a.timestamp)[0]
    : undefined;
  const destinationCode = stationCode(str(asRecord(statusData?.destination ?? routeData?.destination)?.code));
  const terminal = terminalArrival(routeStops, destinationCode, originAt, now)
    ?? terminalArrival(providedStops, destinationCode, originAt, now);
  const nextCode = stationCode(str(asRecord(statusData?.nextStation)?.code));
  const order = routeStops.length ? routeStationOrder(routeStops, reportedCode, nextCode) : undefined;
  const runningEvidence = (hasGps || Boolean(datedPosition)) && order?.currentMatches !== false;
  const disruptionEvidence = runningEvidence
    || providedStops.some(stop => stop.status === "diverted" || stop.status === "skipped" || stop.status === "cancelled")
    || routeStops.some(stop => stop.status === "diverted" || stop.status === "skipped" || stop.status === "cancelled");
  const validObservation = observed !== null && observed <= Date.now() + 120_000
    && (stationary || operational === "RESCHEDULED" || (observedDate !== undefined && observedDate >= journeyDate));
  // Railway Engine has returned position-only RUNNING reports stamped at retrieval,
  // including for journeys NTES showed as over. Require independently timed movement.
  const usableStatus = Boolean(statusData && operational && validObservation
    && (operational !== "RUNNING" || runningEvidence)
    && (operational !== "COMPLETED" || terminal)
    && (operational !== "CANCELLED" || (providedStops.concat(routeStops).every(stop => !stop.actualArrival && !stop.actualDeparture)
      && !hasGps))
    && (operational !== "DIVERTED" && operational !== "PARTIALLY_CANCELLED" || disruptionEvidence));
  const d = usableStatus ? statusData! : {};
  const movement = usableStatus && !stationary;
  const current = movement ? asRecord(d.currentStation) : null;
  const lastReported = movement ? asRecord(d.lastReportedStation ?? d.lastStation) : null;
  const next = movement && operational !== "COMPLETED" && order?.nextMatches !== false ? asRecord(d.nextStation) : null;
  const origin = asRecord(d.origin ?? routeData?.origin);
  const destination = asRecord(d.destination ?? routeData?.destination);
  const position = movement ? asRecord(d.position ?? d.gps) : null;
  const eta = movement && operational !== "COMPLETED" && order?.nextMatches !== false ? asRecord(d.eta ?? d.etaToNextStation) : null;
  const progress = movement ? asRecord(d.progress ?? d.routeProgress) : null;

  const statusStops: RailwayRouteStop[] = stationary ? [] : movement ? providedStops : providedStops.flatMap(stop => {
    const actualArrival = validEvent(stop.actualArrival) !== null ? stop.actualArrival : undefined;
    const actualDeparture = validEvent(stop.actualDeparture) !== null ? stop.actualDeparture : undefined;
    return actualArrival || actualDeparture ? [{
      stationCode: stop.stationCode, sequence: stop.sequence,
      scheduledArrival: stop.scheduledArrival, scheduledDeparture: stop.scheduledDeparture, day: stop.day,
      actualArrival, actualDeparture,
    }] : [];
  });
  const cleanRoute = routeStops.map(removeInvalidActuals);
  const stops: RailwayRouteStop[] = cleanRoute.length ? cleanRoute.map((stop) => {
    const observation = matchStation(stop, cleanRoute, statusStops);
    if (!observation) return stop;
    const present = Object.fromEntries(Object.entries(observation).filter(([, value]) => value != null));
    return { ...stop, ...present, sequence: stop.sequence ?? observation.sequence };
  }) : statusStops;
  const delayObj = movement ? asRecord(d.delay) : null;
  const delay = movement && capabilities.stationDelays ? num(delayObj?.minutes) ?? num(d.delayMinutes) ?? num(d.delay) : undefined;
  const delayStationCode = stationCode(str(delayObj?.stationCode));
  const delayReference = str(delayObj?.reference);
  const movementObserved = hasGps ? gpsObserved : datedPosition?.timestamp ?? null;
  const latestEvent = validEvents.sort((a, b) => b.timestamp - a.timestamp)[0];
  const eventTimestamp = usableStatus
    ? operational === "RUNNING" ? movementObserved
      : operational === "COMPLETED" ? terminal?.timestamp ?? null : observed
    : latestEvent?.timestamp ?? null;
  const eventTime = usableStatus
    ? operational === "RUNNING" ? hasGps ? gpsObservedAt : datedPosition?.value ?? undefined
      : operational === "COMPLETED" ? terminal?.value : observedAt
    : latestEvent?.value;
  const ageSeconds = eventTimestamp === null ? undefined : Math.max(0, Math.floor((Date.now() - eventTimestamp) / 1000));
  const freshness = eventTime ? {
    observedAt: eventTime,
    ageSeconds,
    state: rawFreshness.state === "STALE" || (ageSeconds ?? 0) > 600 ? "STALE" : str(rawFreshness.state),
    updatedAt: str(rawFreshness.updatedAt),
  } : undefined;

  return {
    ok: true,
    freshness,
    data: {
      trainNumber: num_,
      trainName: str(statusData?.trainName ?? statusData?.name ?? routeData?.trainName),
      journeyDate,
      origin: origin
        ? { code: str(origin.code)?.toUpperCase(), name: str(origin.name) }
        : undefined,
      destination: destination
        ? { code: str(destination.code)?.toUpperCase(), name: str(destination.name) }
        : undefined,
      runningStatus: usableStatus ? operational : undefined,
      liveAvailable: usableStatus || (capabilities.actualTimings && validEvents.length > 0),
      stationDelaysEnabled: capabilities.stationDelays,
      currentStation: current
        ? { code: str(current.code)?.toUpperCase(), name: str(current.name) }
        : undefined,
      lastReportedStation: lastReported
        ? {
            code: str(lastReported.code)?.toUpperCase(),
            name: str(lastReported.name),
          }
        : undefined,
      previousStation: movement ? normalizeStation(d.previousStation) ?? undefined : undefined,
      nextStation: next
        ? { code: str(next.code)?.toUpperCase(), name: str(next.name) }
        : undefined,
      position: position && hasGps
        ? { latitude: num(position.latitude ?? position.lat), longitude: num(position.longitude ?? position.lng ?? position.lon) }
        : undefined,
      speedKmph: movement ? num(d.speedKmph ?? d.speed) : undefined,
      delayMinutes: delay ?? null,
      delayStationCode,
      delayReference,
      eta: eta
        ? {
            station: str(eta.stationCode ?? eta.station ?? eta.stationName),
            time: timeValue(eta.value ?? eta.time ?? eta.eta ?? eta.arrival),
            kind: str(eta.kind ?? eta.type ?? eta.source),
          }
        : undefined,
      platform: capabilities.platforms ? normalizePlatform(d.platform) : undefined,
      progress: progress
        ? {
            completed: num(progress.completed ?? progress.completedStops),
            total: num(progress.total ?? progress.totalStops),
          }
        : undefined,
      exceptions: Array.isArray(d.exceptions)
        ? (d.exceptions as unknown[]).map(String)
        : undefined,
      confidence: str(d.confidence),
      freshness,
      fetchedAt: statusData ? res?.fetchedAt : routeStops.length ? route?.fetchedAt : platforms?.fetchedAt,
      platformReports: reports.length ? reports : undefined,
      stopsAreRoute: routeStops.length > 0,
      stops: stops.length ? stops.map(stop => ({
        ...stop,
        actualArrival: capabilities.actualTimings ? stop.actualArrival : undefined,
        actualDeparture: capabilities.actualTimings ? stop.actualDeparture : undefined,
        platform: capabilities.platforms ? stop.platform : undefined,
        delay: capabilities.stationDelays ? stop.delay : undefined,
        arrivalDelayMinutes: capabilities.stationDelays ? stop.arrivalDelayMinutes : undefined,
        departureDelayMinutes: capabilities.stationDelays ? stop.departureDelayMinutes : undefined,
        estimatedArrivalDelayMinutes: capabilities.stationDelays ? stop.estimatedArrivalDelayMinutes : undefined,
        estimatedDepartureDelayMinutes: capabilities.stationDelays ? stop.estimatedDepartureDelayMinutes : undefined,
      })) : undefined,
    },
  };
}

export async function getTrainSchedule(
  trainNumber: string,
  date?: string
): Promise<RailwayApiResult<RailwaySchedule>> {
  const num_ = trainNumber.trim();
  if (!/^\d{4,6}$/.test(num_)) {
    return {
      ok: false,
      error: { code: "INVALID_TRAIN_NUMBER", message: "Enter a valid train number." },
    };
  }
  const dateParam = date ? `?date=${encodeURIComponent(date)}` : "";
  const res = await railwayFetch<unknown>(
    `/v1/train/${num_}/schedule${dateParam}`,
    `schedule:${num_}:${date || "any"}`,
    10 * 60_000
  );
  if (!res.ok) return { ok: false, error: res.error };
  const d = date ? journeyPayload(res.data, num_, date) : asRecord(res.data);
  if (!d || String(d.trainNumber) !== num_) {
    return { ok: false, error: { code: "JOURNEY_MISMATCH", message: "The provider timetable did not match this journey." } };
  }
  const origin = asRecord(d.origin);
  const destination = asRecord(d.destination);
  return {
    ok: true,
    data: {
      trainNumber: num_,
      trainName: str(d.trainName ?? d.name),
      journeyDate: str(d.journeyDate ?? d.date),
      origin: origin ? { code: str(origin.code)?.toUpperCase(), name: str(origin.name) } : undefined,
      destination: destination ? { code: str(destination.code)?.toUpperCase(), name: str(destination.name) } : undefined,
      departureTime: str(d.departureTime ?? d.departure),
      arrivalTime: str(d.arrivalTime ?? d.arrival),
      travelTime: str(d.travelTime),
      classes: Array.isArray(d.classes) ? (d.classes as unknown[]).map(String) : undefined,
      runningDays: str(d.runningDays ?? d.daysOfRun),
    },
  };
}
