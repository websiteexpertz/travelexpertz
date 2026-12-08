import { stationCode } from "./station-codes";
import type { RailwayLiveStatus, RailwayRouteStop } from "./railway-types";

const IST = "Asia/Kolkata";
const DAY_MS = 86_400_000;
const clockPattern = /^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/;
const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const dateTimePattern = /^(\d{4}-\d{2}-\d{2})[T ]((?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?)(Z|[+-]\d{2}:\d{2})?$/;

export function isJourneyDate(value: string) {
  if (!datePattern.test(value)) return false;
  const time = Date.parse(value);
  return Number.isFinite(time) && new Date(time).toISOString().startsWith(value + "T");
}

export function normalizePlatform(value: unknown) {
  const label = typeof value === "number" || typeof value === "string"
    ? String(value).trim().toUpperCase()
    : "";
  return /^[0-9]+[A-Z]*$/.test(label) && /[1-9]/.test(label) ? label : undefined;
}

export function timeValue(value: unknown) {
  if (typeof value !== "string") return undefined;
  const time = value.trim();
  return clockPattern.test(time) || dateTime(time) !== null ? time : undefined;
}

export function dateTime(value: string) {
  const match = dateTimePattern.exec(value);
  if (!match || !isJourneyDate(match[1])) return null;
  const time = Date.parse(`${match[1]}T${match[2]}${match[3] ?? "+05:30"}`);
  return Number.isFinite(time) ? time : null;
}

const istClock = new Intl.DateTimeFormat("en-GB", {
  timeZone: IST,
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

export function formatStationTime(value?: string | null) {
  if (!value) return "—";
  if (clockPattern.test(value)) return value.slice(0, 5);
  const stamp = dateTime(value);
  return stamp === null ? "—" : istClock.format(stamp);
}

function delayMinutes(
  scheduled: string | null | undefined,
  observed: string | null | undefined,
  date: string,
  day: number | null | undefined
) {
  if (!scheduled || !observed) return undefined;
  // A clock-only observation has no trustworthy date. It cannot establish delay.
  const actual = dateTime(observed);
  let planned = dateTime(scheduled);
  if (planned === null && clockPattern.test(scheduled) && isJourneyDate(date)
      && day != null && Number.isInteger(day) && day >= 0 && day <= 90) {
    planned = Date.parse(`${date}T${scheduled}+05:30`) + day * DAY_MS;
  }
  if (actual === null || planned === null) return undefined;
  const minutes = Math.round((actual - planned) / 60_000);
  return minutes === 0 ? 0 : minutes;
}

export function findStationIndex(
  stops: RailwayRouteStop[],
  code?: string,
  sequence?: number
) {
  const canonical = stationCode(code);
  if (!canonical) return -1;
  const matches = stops.map((stop, index) => ({ stop, index }))
    .filter(({ stop }) => stationCode(stop.stationCode) === canonical);
  if (matches.length === 1) return matches[0].index;
  if (sequence === undefined) return -1;
  const exact = matches.filter(({ stop }) => stop.sequence === sequence);
  return exact.length === 1 ? exact[0].index : -1;
}

export function matchStation(
  stop: RailwayRouteStop,
  schedule: RailwayRouteStop[],
  observations: RailwayRouteStop[]
) {
  const code = stationCode(stop.stationCode);
  const matches = observations.filter((observation) => stationCode(observation.stationCode) === code);
  if (!code || matches.length === 0) return undefined;
  const repeated = schedule.filter((candidate) => stationCode(candidate.stationCode) === code).length > 1;
  if (!repeated && matches.length === 1) return matches[0];
  if (stop.sequence === undefined) return undefined;
  const exact = matches.filter((observation) => observation.sequence === stop.sequence);
  return exact.length === 1 ? exact[0] : undefined;
}

export function matchJourney(
  live: RailwayLiveStatus | null, trainNumber: string, journeyDate: string
) {
  return live?.trainNumber === trainNumber && live.journeyDate === journeyDate ? live : null;
}

export function mergeRunningStops(
  schedule: RailwayRouteStop[],
  live: RailwayLiveStatus | null,
  journeyDate: string
): RailwayRouteStop[] {
  const observations = live?.stops ?? [];
  const includeDelays = live?.stationDelaysEnabled !== false;
  const current = live?.lastReportedStation ?? live?.currentStation;
  const disrupted = live?.runningStatus === "DIVERTED" || live?.runningStatus === "PARTIALLY_CANCELLED";
  const cancelled = live?.runningStatus === "CANCELLED";
  const currentIndex = findStationIndex(schedule, current?.code);
  const nextIndex = findStationIndex(schedule, live?.nextStation?.code);
  const delayIndex = findStationIndex(schedule, live?.delayStationCode);
  const etaIndex = findStationIndex(schedule, live?.eta?.station);

  return schedule.map((stop, index) => {
    const observation = matchStation(stop, schedule, observations);
    const report = matchStation(stop, schedule, live?.platformReports ?? []);
    const observedPlatform = normalizePlatform(observation?.platform);
    const reportedPlatform = normalizePlatform(report?.platform);
    const scheduledPlatform = normalizePlatform(stop.platform);
    const platform = observedPlatform ?? reportedPlatform ?? scheduledPlatform;
    const platformSource = observedPlatform
      ? observation?.platformSource ?? "live"
      : reportedPlatform ? "reported" : scheduledPlatform ? "scheduled" : undefined;
    const inferredUpcoming = !disrupted && live?.runningStatus !== "COMPLETED" && currentIndex >= 0 && index > currentIndex;
    const status = cancelled ? "cancelled"
      : observation?.status === "skipped" || observation?.status === "cancelled" || observation?.status === "diverted"
        ? observation.status
      : index === currentIndex ? "current"
      : observation?.actualDeparture && !inferredUpcoming ? "departed"
      : observation?.actualArrival && !inferredUpcoming ? "arrived"
      : index === nextIndex ? "next"
      : !disrupted && currentIndex >= 0 && index < currentIndex ? "passed"
      : !disrupted && currentIndex >= 0 && live?.runningStatus !== "COMPLETED" ? "upcoming"
      : observation?.status ?? "unknown";
    const upcoming = status === "upcoming" || status === "next" || status === "skipped" || status === "cancelled" || status === "diverted";
    const scheduledArrival = stop.scheduledArrival ?? observation?.scheduledArrival;
    const scheduledDeparture = stop.scheduledDeparture ?? observation?.scheduledDeparture;
    const arrivalDayOffset = stop.arrivalDayOffset ?? observation?.arrivalDayOffset ?? stop.day ?? observation?.day;
    const departureDayOffset = stop.departureDayOffset ?? observation?.departureDayOffset ?? stop.day ?? observation?.day;
    const actualArrival = upcoming ? undefined : observation?.actualArrival;
    const actualDeparture = upcoming ? undefined : observation?.actualDeparture;
    const etaKind = live?.eta?.kind?.toUpperCase();
    const expectedArrival = observation?.expectedArrival
      ?? (index === etaIndex && etaKind !== "SCHEDULED" ? live?.eta?.time : undefined);
    const expectedDeparture = observation?.expectedDeparture;
    const referencedDelay = !upcoming && index === delayIndex ? live?.delayMinutes ?? undefined : undefined;
    const delayReference = live?.delayReference?.toUpperCase();
    const arrivalDelayMinutes = upcoming || !includeDelays ? undefined : (
      observation?.arrivalDelayMinutes
      ?? (delayReference === "ARRIVAL" ? referencedDelay : undefined)
      ?? delayMinutes(scheduledArrival, actualArrival, journeyDate, arrivalDayOffset)
    );
    const departureDelayMinutes = upcoming || !includeDelays ? undefined : (
      observation?.departureDelayMinutes
      ?? (delayReference === "DEPARTURE" ? referencedDelay : undefined)
      ?? delayMinutes(scheduledDeparture, actualDeparture, journeyDate, departureDayOffset)
    );
    return {
      ...stop,
      status,
      platform,
      platformSource,
      observationTimestamp: observation?.observationTimestamp ?? report?.observationTimestamp,
      scheduledArrival,
      scheduledDeparture,
      arrivalDayOffset,
      departureDayOffset,
      actualArrival,
      actualDeparture,
      expectedArrival,
      expectedDeparture,
      arrivalDelayMinutes,
      departureDelayMinutes,
      delay: upcoming || !includeDelays ? undefined : observation?.delay
        ?? (delayReference !== "ARRIVAL" && delayReference !== "DEPARTURE" ? referencedDelay : undefined),
      estimatedArrivalDelayMinutes: !includeDelays || actualArrival || arrivalDelayMinutes != null ? undefined
        : observation?.estimatedArrivalDelayMinutes
          ?? delayMinutes(scheduledArrival, expectedArrival, journeyDate, arrivalDayOffset),
      estimatedDepartureDelayMinutes: !includeDelays || actualDeparture || departureDelayMinutes != null ? undefined
        : observation?.estimatedDepartureDelayMinutes
          ?? delayMinutes(scheduledDeparture, expectedDeparture, journeyDate, departureDayOffset),
    };
  });
}
