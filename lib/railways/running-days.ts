/**
 * Running-day and boarding-date calculation utilities.
 *
 * Key distinction:
 *   - Train originating date: the date the train STARTED from its origin station
 *   - Passenger boarding date: the date the passenger boards at their station
 *   - Arrival date: the date the passenger arrives at their destination
 *
 * A train that starts on Monday (day offset 0 from origin) may reach an
 * intermediate station the next day (day offset 1). If a passenger boards
 * on Tuesday, the train's originating date is Monday.
 *
 * originatingDate = boardingDate - boardingStopDayOffset (in days)
 * We validate running days against the ORIGINATING date.
 */

import type { RunningDays } from "./railway-db-types";

/** Day-of-week index used by JavaScript Date.getDay() */
const DOW_MAP: (keyof RunningDays)[] = ["SUN","MON","TUE","WED","THU","FRI","SAT"];

/** Returns true if the train runs on the given day-of-week. */
export function trainRunsOnDow(days: RunningDays, dow: number): boolean {
  const key = DOW_MAP[dow];
  return key ? Boolean(days[key]) : false;
}

/**
 * Given the passenger's boarding date and the boarding stop's departure
 * day offset (1-based journeyDay from dataset, converted to 0-based here),
 * compute the train's originating date and validate running days.
 *
 * @param boardingDateISO  Passenger boarding date — "YYYY-MM-DD"
 * @param boardingDayOffset  0-based offset: 0 = day train starts, 1 = next day, etc.
 * @param runningDays  Running days from the dataset
 * @returns { valid: boolean, originatingDate: Date }
 */
export function validateRunningDay(
  boardingDateISO: string,
  boardingDayOffset: number,
  runningDays: RunningDays
): { valid: boolean; originatingDate: Date } {
  const [y, m, d] = boardingDateISO.split("-").map(Number);
  const boardingDate = new Date(y, m - 1, d);

  // Originating date = boarding date minus the offset
  const originatingDate = new Date(boardingDate);
  originatingDate.setDate(originatingDate.getDate() - boardingDayOffset);

  const dow = originatingDate.getDay();
  const valid = trainRunsOnDow(runningDays, dow);
  return { valid, originatingDate };
}

/**
 * Convert a 1-based journeyDay to a 0-based day offset.
 * Dataset uses 1 for the starting day, 2 for next day, etc.
 */
export function journeyDayToOffset(journeyDay: number | null): number {
  if (journeyDay === null || journeyDay === undefined) return 0;
  return Math.max(0, journeyDay - 1);
}

/**
 * Given a base date and a day offset, return the resulting ISO date string.
 */
export function addDaysToISO(baseISO: string, offsetDays: number): string {
  const [y, m, d] = baseISO.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  date.setDate(date.getDate() + offsetDays);
  return toISODate(date);
}

export function toISODate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/** Human-readable running days label. */
export function runningDaysLabel(days: RunningDays): string {
  const abbr = ["Su","Mo","Tu","We","Th","Fr","Sa"];
  const keys: (keyof RunningDays)[] = ["SUN","MON","TUE","WED","THU","FRI","SAT"];
  return keys.map((k, i) => days[k] ? abbr[i] : "·").join(" ");
}

/** Array of active day names (short). */
export function activeDays(days: RunningDays): string[] {
  const keys: (keyof RunningDays)[] = ["SUN","MON","TUE","WED","THU","FRI","SAT"];
  const names = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];
  return keys.filter((k) => days[k]).map((k, i) => names[keys.indexOf(k)]);
}

/** Returns true if the train runs every day. */
export function isDaily(days: RunningDays): boolean {
  return Object.values(days).every(Boolean);
}
