/**
 * Journey duration and time calculations for train search results.
 *
 * Uses journey-day offsets (0-based, converted from dataset's 1-based journeyDay)
 * to handle overnight and multi-day journeys correctly.
 *
 * Duration formula:
 *   departureMins = departureOffset * 1440 + departureClockMins
 *   arrivalMins   = arrivalOffset   * 1440 + arrivalClockMins
 *   durationMins  = arrivalMins - departureMins  (must be positive)
 */

/** Parse "HH:MM:SS" or "HH:MM" to total minutes from midnight. Returns null if invalid. */
export function timeToMinutes(timeStr: string | null | undefined): number | null {
  if (!timeStr || !/^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(timeStr)) return null;
  const parts = timeStr.split(":").map(Number);
  if (parts.length < 2) return null;
  const [h, m] = parts;
  if (!Number.isFinite(h) || !Number.isFinite(m)) return null;
  return h * 60 + m;
}

/** Format total minutes as "Xh Ym". */
export function formatDuration(totalMinutes: number): string {
  if (!Number.isFinite(totalMinutes) || totalMinutes < 0) return "—";
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

/** Format "HH:MM:SS" as "HH:MM". */
export function formatTime(timeStr: string | null | undefined): string | null {
  if (!timeStr) return null;
  const parts = timeStr.split(":");
  if (parts.length < 2) return null;
  return `${parts[0].padStart(2, "0")}:${parts[1].padStart(2, "0")}`;
}

export interface DurationResult {
  durationMinutes: number;
  durationDisplay: string;
  isOvernightArrival: boolean;
  arrivalDayOffset: number; // relative to boarding date (0 = same day, 1 = next day, etc.)
}

/**
 * Calculate journey duration between boarding and destination stops.
 *
 * @param departureTime "HH:MM:SS" at boarding station
 * @param departureDayOffset 0-based offset from train origin to boarding station
 * @param arrivalTime "HH:MM:SS" at destination station
 * @param arrivalDayOffset 0-based offset from train origin to destination station
 */
export function calculateDuration(
  departureTime: string | null,
  departureDayOffset: number,
  arrivalTime: string | null,
  arrivalDayOffset: number
): DurationResult | null {
  const depMins = timeToMinutes(departureTime);
  const arrMins = timeToMinutes(arrivalTime);
  if (depMins === null || arrMins === null) return null;

  const totalDepMins = departureDayOffset * 1440 + depMins;
  const totalArrMins = arrivalDayOffset * 1440 + arrMins;
  const durationMinutes = totalArrMins - totalDepMins;

  if (durationMinutes <= 0) return null;

  // Days from boarding date to arrival date
  const boardingToArrivalDays = arrivalDayOffset - departureDayOffset;

  return {
    durationMinutes,
    durationDisplay: formatDuration(durationMinutes),
    isOvernightArrival: boardingToArrivalDays > 0,
    arrivalDayOffset: boardingToArrivalDays,
  };
}
