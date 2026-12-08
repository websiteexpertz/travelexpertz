import type { RailwayRouteStop } from "./railway-types";
import { stationCode } from "./station-codes";
import { dateTime, findStationIndex } from "./station-running-status";

export function datedJourneyEvent(value: string | null | undefined, originAt: number, now: number) {
  const stamp = value ? dateTime(value) : null;
  return stamp !== null && stamp >= originAt && stamp <= now + 120_000 ? stamp : null;
}

export function terminalArrival(
  stops: RailwayRouteStop[],
  destination: string | undefined,
  originAt: number,
  now: number
) {
  const code = stationCode(destination);
  if (!code) return null;
  const candidates = stops.filter(stop => stationCode(stop.stationCode) === code);
  if (candidates.length !== 1) return null;
  const time = candidates[0].actualArrival;
  const timestamp = datedJourneyEvent(time, originAt, now);
  return time && timestamp !== null ? { value: time, timestamp } : null;
}

export function routeStationOrder(stops: RailwayRouteStop[], current?: string, next?: string) {
  const currentIndex = findStationIndex(stops, current);
  const nextIndex = findStationIndex(stops, next);
  return {
    currentMatches: !current || currentIndex >= 0,
    nextMatches: !next || (nextIndex >= 0 && (currentIndex < 0 || nextIndex > currentIndex)),
  };
}
