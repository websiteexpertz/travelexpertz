/** Local/private RailCore live-status evaluation adapter. Server-side only. */
import type {
  RailwayApiResult,
  RailwayLiveStatus,
  RailwayProviderUsage,
  RailwayRouteStop,
} from "./railway-types";
import { dateTime, isJourneyDate, normalizePlatform } from "./station-running-status";
import { stationCode } from "./station-codes";

const DEFAULT_BASE_URL = "https://ir.railcore.tech/v1";
const CACHE_TTL_MS = 15_000;
const MAX_CACHE_MS = 24 * 60 * 60 * 1000;
const DEFAULT_EVALUATION_BUDGET = 12;
const MAX_LIVE_AGE_SECONDS = 15 * 60;
const cache = new Map<string, { at: number; result: RailwayApiResult<RailwayLiveStatus> }>();
const pending = new Map<string, Promise<RailwayApiResult<RailwayLiveStatus>>>();
let requestsSentThisProcess = 0;
let creditsRemaining: number | undefined;
let dayRemaining: number | undefined;
let minuteRemaining: number | undefined;
let providerBackoffUntil = 0;

type RecordValue = Record<string, unknown>;
const record = (v: unknown): RecordValue | null => v && typeof v === "object" && !Array.isArray(v) ? v as RecordValue : null;
const text = (v: unknown) => typeof v === "string" && v.trim() ? v.trim() : undefined;
const number = (v: unknown) => {
  if (typeof v !== "number" && (typeof v !== "string" || !v.trim())) return undefined;
  const n = Number(v);
  return Number.isFinite(n) ? n : undefined;
};

export function getRailCoreBaseUrl() {
  return process.env.RAILCORE_BASE_URL?.trim().replace(/\/+$/, "") || DEFAULT_BASE_URL;
}

export function isRailCoreEvaluationEnabled() {
  return process.env.NODE_ENV !== "production"
    && process.env.RAILWAY_LIVE_PROVIDER?.trim().toLowerCase() === "railcore"
    && process.env.RAILCORE_EVALUATION_ENABLED === "true";
}

export function isRailCoreConfigured() {
  return isRailCoreEvaluationEnabled() && Boolean(process.env.RAILCORE_KEY?.trim());
}

export function getRailCoreEvaluationRequestBudget() {
  const requested = Number(process.env.RAILCORE_EVALUATION_REQUEST_BUDGET);
  return Number.isInteger(requested) ? Math.max(1, Math.min(25, requested)) : DEFAULT_EVALUATION_BUDGET;
}

export function getRailCoreRefreshIntervalMs() {
  // Free-plan traffic is manual by default. Opt-in polling remains local-only.
  return isRailCoreConfigured() && process.env.RAILCORE_AUTO_REFRESH_ENABLED === "true" ? 300_000 : 0;
}

export function getRailCoreUsage(): RailwayProviderUsage {
  return {
    requestsSentThisProcess,
    evaluationRequestBudget: getRailCoreEvaluationRequestBudget(),
    creditsRemaining,
    dayRemaining,
    minuteRemaining,
    ...(providerBackoffUntil > Date.now()
      ? { retryAfterSeconds: Math.ceil((providerBackoffUntil - Date.now()) / 1000) }
      : {}),
  };
}

function setHeaderCount(headers: Headers, name: string, assign: (v: number) => void) {
  const v = number(headers.get(name));
  if (v !== undefined) assign(v);
}

function validTimestamp(value: unknown, journeyDate: string, now: number, allowFuture: boolean) {
  if (typeof value !== "string") return undefined;
  const stamp = dateTime(value);
  const start = Date.parse(`${journeyDate}T00:00:00+05:30`);
  const end = start + 91 * 86_400_000;
  if (stamp === null || stamp < start || stamp > end || (!allowFuture && stamp > now + 120_000)) return undefined;
  return value;
}

function normalizeStop(value: unknown, journeyDate: string, now: number): RailwayRouteStop | null {
  const raw = record(value);
  if (!raw) return null;
  const code = stationCode(text(raw.station_code));
  const name = text(raw.station_name);
  const sequence = number(raw.sequence);
  if (!code || !name || sequence === undefined) return null;

  const day = number(raw.day);
  const dayOffset = day !== undefined && Number.isInteger(day) && day >= 1 ? day - 1 : undefined;
  const basis = text(raw.timing_basis)?.toLowerCase();
  const actualArrival = validTimestamp(raw.actual_arrival, journeyDate, now, false);
  const actualDeparture = validTimestamp(raw.actual_departure, journeyDate, now, false);
  const eta = validTimestamp(raw.eta, journeyDate, now, true);
  const etd = validTimestamp(raw.etd, journeyDate, now, true);
  const scheduledArrival = validTimestamp(raw.scheduled_arrival, journeyDate, now, true);
  const scheduledDeparture = validTimestamp(raw.scheduled_departure, journeyDate, now, true);
  const arrivalDelay = number(raw.delay_arrival_minutes);
  const departureDelay = number(raw.delay_departure_minutes);
  const platform = raw.is_stopping === false ? undefined : normalizePlatform(raw.platform_number);
  const reportAt = validTimestamp(raw.last_reported_at, journeyDate, now, false);
  const stopType = text(raw.stop_type)?.toUpperCase();
  const status: RailwayRouteStop["status"] = raw.is_diverted === true ? "diverted"
    : raw.is_stopping === false ? (raw.travelled === true ? "passed" : "upcoming")
    : raw.has_departed === true ? "departed"
    : raw.has_arrived === true ? "arrived"
    : raw.travelled === true ? "passed"
    : stopType === "ORIGIN" ? "origin"
    : stopType === "DESTINATION" ? "destination"
    : "upcoming";
  const estimated = basis === "estimated" || basis === "predicted";
  return {
    stationCode: code,
    stationName: name,
    sequence,
    scheduledArrival,
    scheduledDeparture,
    actualArrival,
    actualDeparture,
    expectedArrival: !actualArrival && !raw.has_arrived && estimated ? eta : undefined,
    expectedDeparture: !actualDeparture && !raw.has_departed && estimated ? etd : undefined,
    day: dayOffset,
    arrivalDayOffset: dayOffset,
    departureDayOffset: dayOffset,
    halt: raw.is_stopping === true,
    distanceKm: number(raw.distance_km) ?? null,
    platform: platform ?? null,
    platformSource: platform ? "provider-expected" : undefined,
    observationTimestamp: reportAt,
    arrivalDelayMinutes: !estimated ? arrivalDelay : undefined,
    departureDelayMinutes: !estimated ? departureDelay : undefined,
    estimatedArrivalDelayMinutes: estimated ? arrivalDelay : undefined,
    estimatedDepartureDelayMinutes: estimated ? departureDelay : undefined,
    status,
  };
}

/** Normalizes only fields in RailCore's documented live-train contract. */
export function normalizeRailCoreResponse(
  payload: unknown,
  requestedTrain: string,
  requestedDate: string,
  now = Date.now(),
  fetchedAt?: string,
): RailwayApiResult<RailwayLiveStatus> {
  const envelope = record(payload);
  const data = record(envelope?.data);
  if (envelope?.success !== true || !data) {
    const error = record(envelope?.error);
    return { ok: false, error: {
      code: text(error?.code) ?? "INVALID_PROVIDER_RESPONSE",
      message: text(error?.message) ?? "RailCore did not return a successful live-status response.",
      retryable: text(error?.code) === "UPSTREAM_UNAVAILABLE",
    } };
  }
  if (String(data.train_number ?? "") !== requestedTrain || data.journey_date !== requestedDate) {
    return { ok: false, error: { code: "JOURNEY_MISMATCH", message: "RailCore response did not match the requested train and originating journey date." } };
  }
  if (!isJourneyDate(requestedDate)) {
    return { ok: false, error: { code: "INVALID_DATE", message: "Enter a valid originating journey date." } };
  }

  const freshnessRaw = record(data.freshness) ?? {};
  const meta = record(envelope?.meta);
  const metaFreshness = record(meta?.freshness) ?? {};
  const lastReportedAt = validTimestamp(freshnessRaw.last_reported_at ?? data.last_reported_at, requestedDate, now, false);
  const retrievedAt = text(freshnessRaw.retrieved_at ?? metaFreshness.retrieved_at) ?? fetchedAt;
  const retrievedTimestamp = retrievedAt ? Date.parse(retrievedAt) : Number.NaN;
  const recentRetrieval = Number.isFinite(retrievedTimestamp)
    && retrievedTimestamp <= now + 120_000
    && now - retrievedTimestamp <= MAX_LIVE_AGE_SECONDS * 1000;
  const ageFromSource = number(freshnessRaw.age_seconds);
  const observedAge = ageFromSource !== undefined && ageFromSource >= 0
    ? ageFromSource
    : (lastReportedAt ? Math.max(0, Math.floor((now - (dateTime(lastReportedAt) ?? now)) / 1000)) : undefined);
  const freshnessState = text(freshnessRaw.state)?.toUpperCase();
  const stale = freshnessState?.includes("STALE") || freshnessState === "EXPIRED"
    || (observedAge !== undefined && observedAge > MAX_LIVE_AGE_SECONDS);
  const rows = Array.isArray(data.stations) ? data.stations : [];
  const stops = rows.map((row) => normalizeStop(row, requestedDate, now)).filter((v): v is RailwayRouteStop => v !== null)
    .sort((a, b) => (a.sequence ?? 0) - (b.sequence ?? 0));
  const currentCode = stationCode(text(data.current_station_code));
  const nextStopPayload = record(data.next_stop);
  const nextCode = stationCode(text(data.next_station_code) ?? text(nextStopPayload?.station_code));
  const currentStop = stops.find((stop) => stationCode(stop.stationCode) === currentCode);
  const nextStop = stops.find((stop) => stationCode(stop.stationCode) === nextCode);
  const currentName = text(data.current_station_name) ?? currentStop?.stationName;
  const nextName = text(data.next_station_name) ?? text(nextStopPayload?.station_name) ?? nextStop?.stationName;
  const statusRaw = text(data.status)?.toUpperCase().replace(/[ -]+/g, "_");
  const confidence = text(data.confidence)?.toUpperCase();
  const cancellation = record(data.cancellation);
  const cancellationStatus = text(cancellation?.status)?.toUpperCase();
  const notice = record(data.official_notice);
  const operational = cancellationStatus === "CANCELLED" || cancellation?.fully_cancelled === true ? "CANCELLED"
    : cancellationStatus === "PARTIALLY_CANCELLED" ? "PARTIALLY_CANCELLED"
    : notice?.diverted === true || notice?.is_diverted === true ? "DIVERTED"
    : statusRaw === "AT_STATION" ? "RUNNING"
    : ["NOT_STARTED", "RUNNING", "COMPLETED", "CANCELLED", "PARTIALLY_CANCELLED", "DIVERTED", "RESCHEDULED"].includes(statusRaw ?? "")
      ? statusRaw : undefined;
  const originCode = stationCode(text(data.source_station_code));
  const destinationCode = stationCode(text(data.destination_station_code));
  const originStop = stops.find((stop) => stationCode(stop.stationCode) === originCode);
  const destinationStop = stops.find((stop) => stationCode(stop.stationCode) === destinationCode);
  const terminalStop = stops.filter((stop) => stationCode(stop.stationCode) === destinationCode);
  const terminalConfirmed = terminalStop.length === 1 && Boolean(terminalStop[0].actualArrival);
  const gpsLat = number(data.latitude);
  const gpsLon = number(data.longitude);
  const validGps = gpsLat !== undefined && gpsLon !== undefined && !(gpsLat === 0 && gpsLon === 0)
    && Math.abs(gpsLat) <= 90 && Math.abs(gpsLon) <= 180 && Boolean(lastReportedAt);
  const currentWasObserved = currentStop?.status === "arrived" || currentStop?.status === "departed" || currentStop?.status === "passed";
  const validRunning = operational === "RUNNING" && !stale && confidence !== "LOW" && Boolean(lastReportedAt) && currentWasObserved
    && Boolean(currentCode && currentStop && (currentName || validGps))
    && (!nextCode || Boolean(nextStop && currentStop && nextStop.sequence! > currentStop.sequence!));
  const completedValid = operational === "COMPLETED" && terminalConfirmed && confidence !== "LOW" && Boolean(lastReportedAt)
    && (observedAge ?? Number.POSITIVE_INFINITY) <= 24 * 60 * 60;
  const notStartedValid = operational === "NOT_STARTED" && !text(data.started_at) && recentRetrieval;
  const cancellationValid = (operational === "CANCELLED" || operational === "PARTIALLY_CANCELLED")
    && Boolean(cancellationStatus) && recentRetrieval;
  const rescheduledValid = operational === "RESCHEDULED" && recentRetrieval;
  const divertedValid = operational === "DIVERTED" && !stale && confidence !== "LOW" && Boolean(lastReportedAt && currentStop);
  const usable = validRunning || completedValid || notStartedValid || cancellationValid || rescheduledValid || divertedValid;
  const displayedCurrentCode = completedValid ? destinationCode : currentCode;
  const displayedCurrentName = completedValid ? terminalStop[0]?.stationName : currentName;
  const liveStops = usable ? stops.map((stop) => ({
    ...stop,
    status: stop.stationCode === currentCode && validRunning ? "current" as const : stop.status,
  })) : [];
  const delay = number(data.delay_minutes);
  const etaRaw = text(data.eta_destination_at);
  const etaAt = etaRaw ? validTimestamp(etaRaw, requestedDate, now, true) : undefined;
  const exceptions = [text(notice?.message), text(cancellation?.message)].filter((v): v is string => Boolean(v));
  const freshness = lastReportedAt || retrievedAt ? {
    observedAt: lastReportedAt,
    updatedAt: retrievedAt,
    ageSeconds: observedAge,
    state: stale ? "STALE" : freshnessState ?? (lastReportedAt ? "LIVE" : undefined),
  } : undefined;
  const normalized: RailwayLiveStatus = {
    trainNumber: requestedTrain,
    trainName: text(data.train_name),
    trainType: text(data.train_type),
    trainTypeLabel: text(data.train_type_label),
    journeyDate: requestedDate,
    origin: { code: originCode ?? undefined, name: originStop?.stationName },
    destination: { code: destinationCode ?? undefined, name: destinationStop?.stationName },
    runningStatus: usable ? operational : undefined,
    liveAvailable: Boolean(usable),
    stationDelaysEnabled: true,
    currentStation: validRunning || completedValid || divertedValid
      ? { code: displayedCurrentCode ?? undefined, name: displayedCurrentName } : undefined,
    lastReportedStation: lastReportedAt && displayedCurrentCode && displayedCurrentName && (validRunning || completedValid || divertedValid)
      ? { code: displayedCurrentCode, name: displayedCurrentName } : undefined,
    previousStation: text(data.previous_station_code) ? {
      code: stationCode(text(data.previous_station_code)) ?? undefined,
      name: text(data.previous_station_name),
    } : undefined,
    nextStation: validRunning && nextCode && nextName ? { code: nextCode, name: nextName } : undefined,
    position: validRunning && validGps ? { latitude: gpsLat, longitude: gpsLon } : undefined,
    speedKmph: undefined, // RailCore's speed_kmph is explicitly an estimate, not measured train telemetry.
    delayMinutes: usable && validRunning ? delay ?? null : null,
    eta: usable && etaAt ? {
      station: destinationCode,
      time: etaAt,
      kind: completedValid ? "ACTUAL" : "ESTIMATED",
    } : undefined,
    progress: validRunning || completedValid ? {
      completed: number(data.distance_covered_km) ?? (completedValid ? number(data.total_distance_km) : undefined),
      total: number(data.total_distance_km),
      percent: completedValid ? (number(data.progress_percent) ?? 100) : number(data.progress_percent),
    } : undefined,
    exceptions: exceptions.length ? exceptions : undefined,
    freshness,
    confidence: text(data.confidence),
    stopsAreRoute: stops.length > 0,
    stops: liveStops.length ? liveStops : undefined,
    fetchedAt,
  };
  return { ok: true, data: normalized, fetchedAt };
}

export async function getRailCoreTrainLiveStatus(
  trainNumber: string,
  journeyDate: string,
  refresh = false,
): Promise<RailwayApiResult<RailwayLiveStatus>> {
  const trainNo = trainNumber.trim();
  if (!/^\d{4,6}$/.test(trainNo)) return { ok: false, error: { code: "INVALID_TRAIN_NUMBER", message: "Enter a valid train number." } };
  if (!isJourneyDate(journeyDate)) return { ok: false, error: { code: "INVALID_DATE", message: "Enter a valid originating journey date." } };
  if (!isRailCoreConfigured()) return { ok: false, error: {
    code: "RAILCORE_EVALUATION_NOT_CONFIGURED",
    message: "RailCore is available only when explicitly enabled with a server-side key in a non-production evaluation environment.",
  } };
  if (providerBackoffUntil > Date.now()) return { ok: false, providerUsage: getRailCoreUsage(), error: {
    code: "RATE_LIMITED", message: "RailCore requested a cooldown before retrying.", retryable: true,
  } };

  const base = getRailCoreBaseUrl();
  const key = `${base}:railcore:${trainNo}:${journeyDate}`;
  const cached = cache.get(key);
  if (cached && Date.now() - cached.at < (refresh ? 15_000 : CACHE_TTL_MS)) {
    return { ...cached.result, providerUsage: getRailCoreUsage() };
  }
  const active = pending.get(key);
  if (active) return active;
  if (creditsRemaining === 0 || dayRemaining === 0) return { ok: false, providerUsage: getRailCoreUsage(), error: {
    code: "EVALUATION_QUOTA_EXHAUSTED",
    message: "RailCore reports that the account's daily or monthly free allowance is exhausted.",
  } };
  const budget = getRailCoreEvaluationRequestBudget();
  if (requestsSentThisProcess >= budget) return { ok: false, providerUsage: getRailCoreUsage(), error: {
    code: "EVALUATION_BUDGET_EXHAUSTED", message: `Local evaluation request budget (${budget}) is exhausted for this process.`,
  } };

  const requestUrl = new URL(`${base}/trains/${encodeURIComponent(trainNo)}/live`);
  requestUrl.searchParams.set("date", journeyDate);
  if (refresh) requestUrl.searchParams.set("max_age", "0");
  const request = (async (): Promise<RailwayApiResult<RailwayLiveStatus>> => {
    requestsSentThisProcess += 1;
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10_000);
      let response: Response;
      try {
        response = await fetch(requestUrl, {
          method: "GET",
          headers: { "X-RailCore-Key": process.env.RAILCORE_KEY!.trim(), accept: "application/json" },
          cache: "no-store",
          signal: controller.signal,
        });
      } finally {
        clearTimeout(timeout);
      }
      setHeaderCount(response.headers, "x-railcore-credits-remaining", (v) => { creditsRemaining = v; });
      setHeaderCount(response.headers, "x-railcore-ratelimit-day-remaining", (v) => { dayRemaining = v; });
      setHeaderCount(response.headers, "x-railcore-ratelimit-remaining", (v) => { minuteRemaining = v; });
      if (minuteRemaining === 0) {
        const resetEpoch = number(response.headers.get("x-railcore-ratelimit-reset"));
        providerBackoffUntil = Math.max(providerBackoffUntil, resetEpoch ? resetEpoch * 1000 : Date.now() + 60_000);
      }
      const fetchedAt = new Date().toISOString();
      const body = await response.json().catch(() => null);
      if (response.status === 429) {
        const header = response.headers.get("retry-after");
        const seconds = Number(header);
        const wait = header && seconds > 0 ? seconds * 1000 : Date.parse(header ?? "") - Date.now();
        providerBackoffUntil = Date.now() + Math.max(60_000, Number.isFinite(wait) ? wait : 0);
        const result: RailwayApiResult<RailwayLiveStatus> = { ok: false, providerUsage: getRailCoreUsage(), error: {
          code: "RATE_LIMITED", message: "RailCore rate limit reached. Retry after the provider cooldown.", retryable: true,
        } };
        return result;
      }
      if (!response.ok) {
        const envelope = record(body);
        const err = record(envelope?.error);
        const code = text(err?.code) ?? `HTTP_${response.status}`;
        const retryable = response.status >= 500 || code === "UPSTREAM_UNAVAILABLE";
        if (retryable) providerBackoffUntil = Date.now() + 2_000;
        return { ok: false, providerUsage: getRailCoreUsage(), error: {
          code, message: text(err?.message) ?? "RailCore live-status request failed.", retryable,
        } };
      }
      const result = normalizeRailCoreResponse(body, trainNo, journeyDate, Date.now(), fetchedAt);
      if (result.ok) {
        result.data!.providerUsage = getRailCoreUsage();
        const entry = { at: Date.now(), result };
        cache.set(key, entry);
        const expiryTimer = setTimeout(() => {
          if (cache.get(key) === entry) cache.delete(key);
        }, CACHE_TTL_MS);
        expiryTimer.unref?.();
        for (const [cacheKey, entry] of cache) if (Date.now() - entry.at > MAX_CACHE_MS) cache.delete(cacheKey);
        while (cache.size > 100) cache.delete(cache.keys().next().value!);
      }
      return { ...result, providerUsage: getRailCoreUsage() };
    } catch (error) {
      const aborted = error instanceof Error && error.name === "AbortError";
      providerBackoffUntil = Date.now() + 2_000;
      return { ok: false, providerUsage: getRailCoreUsage(), error: {
        code: aborted ? "TIMEOUT" : "NETWORK_ERROR",
        message: aborted ? "RailCore did not respond before the timeout." : "Could not reach RailCore.",
        retryable: true,
      } };
    } finally {
      pending.delete(key);
    }
  })();
  pending.set(key, request);
  return request;
}
