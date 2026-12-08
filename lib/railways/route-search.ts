import { stationCode, stationCodeVariants } from "./station-codes";
/**
 * Core station-to-station train search engine.
 *
 * Algorithm:
 * 1. Find trains that contain the source station code (from stationCodes index)
 * 2. Find trains that contain the destination station code
 * 3. Intersect the two sets
 * 4. Retrieve schedules for the matching trains
 * 5. For each schedule, find valid stop pairs (src before dest in sequence)
 * 6. Validate running days against the boarding date
 * 7. Calculate journey durations and absolute dates
 * 8. Apply class filter if requested
 * 9. Return normalized results
 */
import { railwayDatasetStorage, COLL } from "./db-collections";
import type { RailwayTrainDoc, RailwayScheduleDoc, RailwayStationDoc, TrainSearchResult } from "./railway-db-types";
import { validateRunningDay, addDaysToISO } from "./running-days";
import { calculateDuration, formatTime, timeToMinutes } from "./journey-duration";

export interface SearchOptions {
  srcStn: string;
  destStn: string;
  boardingDateISO: string;  // "YYYY-MM-DD"
  classCode?: string;        // "" or class code
  page?: number;
  limit?: number;
}

export interface SearchResponse {
  trains: TrainSearchResult[];
  total: number;
  page: number;
  limit: number;
  dataSource: "mongodb" | "unavailable";
  datasetVersion: string | null;
  disclaimer: string;
  error?: "STATION_NOT_IN_DATASET";
}

export function scheduledSegment(
  train: RailwayTrainDoc,
  schedule: RailwayScheduleDoc,
  { srcStn, destStn, boardingDateISO, classCode }: SearchOptions
): TrainSearchResult | undefined {
  if (train.trainNumber !== schedule.trainNumber || train.dataVersion !== schedule.dataVersion) return;
  const stops = [...schedule.stops].sort((a, b) => a.sequence - b.sequence);
  const canStop = (index: number, allowed: boolean | undefined) => {
    const stop = stops[index];
    return allowed ?? (index === 0 || index === stops.length - 1
      || stop.haltMinutes !== 0 || stop.arrivalTime !== stop.departureTime);
  };
  const results: TrainSearchResult[] = [];
  for (const [from, boarding] of stops.entries()) {
    if (stationCode(boarding.stationCode) !== stationCode(srcStn) || !canStop(from, boarding.boardingAllowed)) continue;
    const departureOffset = boarding.departureDayOffset;
    if (departureOffset == null || !Number.isInteger(departureOffset) || departureOffset < 0) continue;
    const originatingDate = addDaysToISO(boardingDateISO, -departureOffset);
    const timetable = schedule.timetableSource;
    if (timetable && (originatingDate < timetable.effectiveFrom || originatingDate > timetable.effectiveThrough)) continue;
    const source = train.classSource;
    const classDatesMatch = !source || (source.effectiveFrom <= originatingDate && originatingDate <= source.effectiveThrough);
    const runningDays = (classDatesMatch ? train.publishedRunningDays : undefined) ?? train.runningDays;
    if (!runningDays || !validateRunningDay(boardingDateISO, departureOffset, runningDays).valid) continue;
    const classes = train.classesVerified === true && classDatesMatch && Array.isArray(train.availableClasses)
      ? train.availableClasses : [];
    if (classCode && classCode !== "ALL" && !classes.includes(classCode)) continue;

    for (const [to, destination] of stops.entries()) {
      if (stationCode(destination.stationCode) !== stationCode(destStn) || destination.sequence <= boarding.sequence
        || !canStop(to, destination.alightingAllowed)) continue;
      const arrivalOffset = destination.arrivalDayOffset;
      if (arrivalOffset == null || !Number.isInteger(arrivalOffset) || arrivalOffset < 0) continue;
      const duration = calculateDuration(boarding.departureTime, departureOffset, destination.arrivalTime, arrivalOffset);
      if (!duration) continue;

      results.push({
        trainNumber: train.trainNumber,
        trainName: train.trainName,
        trainType: train.trainType,
        trainCategory: train.trainCategory,
        runningDays,
        availableClasses: classes,
        overallDistanceKm: train.overallDistanceKm,
        originatingDate,
        classSource: classes.length ? source : undefined,
        timetableSource: timetable,
        boardingStation: {
          code: stationCode(boarding.stationCode) ?? boarding.stationCode, name: boarding.stationName, sequence: boarding.sequence,
          departureTime: formatTime(boarding.departureTime), departureDayOffset: departureOffset,
          departureDate: boardingDateISO,
        },
        destinationStation: {
          code: stationCode(destination.stationCode) ?? destination.stationCode, name: destination.stationName, sequence: destination.sequence,
          arrivalTime: formatTime(destination.arrivalTime), arrivalDayOffset: arrivalOffset,
          arrivalDate: addDaysToISO(boardingDateISO, duration.arrivalDayOffset),
        },
        durationMinutes: duration.durationMinutes,
        durationDisplay: duration.durationDisplay,
        isOvernightArrival: duration.isOvernightArrival,
        dataVersion: train.dataVersion,
        dataType: "SCHEDULED_TIMETABLE",
      });
    }
  }
  // One listing per train. Prefer the first boardable departure on the requested date.
  return results.sort((a, b) => departureMinutes(a) - departureMinutes(b)
    || a.boardingStation.sequence - b.boardingStation.sequence
    || a.destinationStation.sequence - b.destinationStation.sequence)[0];
}

function departureMinutes(result: TrainSearchResult) {
  return timeToMinutes(result.boardingStation.departureTime) ?? Infinity;
}

export async function searchTrainsBetweenStations(
  opts: SearchOptions
): Promise<SearchResponse> {
  const { srcStn, destStn, page = 1, limit = 30 } = opts;
  const pageNum = Number.isSafeInteger(page) ? Math.max(1, page) : 1;
  const pageSize = Number.isSafeInteger(limit) ? Math.min(50, Math.max(1, limit)) : 30;
  const empty = { trains: [], total: 0, page: pageNum, limit: pageSize, datasetVersion: null, disclaimer: DISCLAIMER };

  try {
    const dataset = await railwayDatasetStorage();
    const trainCollection = dataset.collection<RailwayTrainDoc>(COLL.TRAINS);
    const stationCollection = dataset.collection<RailwayStationDoc>(COLL.STATIONS);
    const scheduleCollection = dataset.collection<RailwayScheduleDoc>(COLL.SCHEDULES);
    const origins = stationCodeVariants(srcStn);
    const destinations = stationCodeVariants(destStn);
    const records = await stationCollection.distinct("stationCode", {
      stationCode: { $in: [...origins, ...destinations] }, isActive: { $ne: false },
    });
    if (!origins.some(code => records.includes(code)) || !destinations.some(code => records.includes(code))) {
      return { ...empty, dataSource: "mongodb", error: "STATION_NOT_IN_DATASET" };
    }
    const trains = await trainCollection.find({
      $and: [{ stationCodes: { $in: origins } }, { stationCodes: { $in: destinations } }],
      isActive: { $ne: false },
    }).toArray();
    const trainMap = new Map(trains.map(train => [train.trainNumber, train]));
    const results: TrainSearchResult[] = [];
    const schedules = scheduleCollection.find({ trainNumber: { $in: [...trainMap.keys()] } });
    for await (const schedule of schedules) {
      const train = trainMap.get(schedule.trainNumber);
      const result = train && scheduledSegment(train, schedule, opts);
      if (result) results.push(result);
    }
    results.sort((a, b) => departureMinutes(a) - departureMinutes(b) || a.trainNumber.localeCompare(b.trainNumber));
    return {
      ...empty,
      trains: results.slice((pageNum - 1) * pageSize, pageNum * pageSize),
      total: results.length,
      dataSource: "mongodb",
      datasetVersion: trains[0]?.dataVersion ?? null,
    };
  } catch {
    return { ...empty, dataSource: "unavailable" };
  }
}

const DISCLAIMER = "Train listings are based on scheduled timetable information. Please verify current train operations, fares and seat availability on official railway services before booking.";
