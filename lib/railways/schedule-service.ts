import { stationCode } from "./station-codes";
/**
 * Train schedule retrieval from railway_schedules collection.
 */
import { railwayDatasetStorage, COLL } from "./db-collections";
import type { RailwayScheduleDoc, RailwayTrainDoc, RunningDays, PublishedTrainClasses, PublishedTimetable } from "./railway-db-types";
import { formatTime } from "./journey-duration";

export interface ScheduleStop {
  sequence: number;
  stationCode: string;
  stationName: string;
  arrivalTime: string | null;
  departureTime: string | null;
  arrivalDayOffset: number | null;
  departureDayOffset: number | null;
  haltMinutes: number | null;
  distanceKm: number | null;
  eventSource?: string;
}

export interface TrainSchedule {
  trainNumber: string;
  trainName: string;
  stops: ScheduleStop[];
  dataVersion: string;
  runningDays?: RunningDays;
  availableClasses: string[];
  classSource?: PublishedTrainClasses;
  timetableSource?: PublishedTimetable;
}

export async function getTrainScheduleFromDb(
  trainNumber: string,
  originatingDate: string
): Promise<TrainSchedule | null> {
  try {
    const dataset = await railwayDatasetStorage();
    const [doc, train] = await Promise.all([
      dataset.collection<RailwayScheduleDoc>(COLL.SCHEDULES).findOne({ trainNumber }),
      dataset.collection<RailwayTrainDoc>(COLL.TRAINS).findOne({ trainNumber }),
    ]);
    if (!doc) return null;
    const timetable = doc.timetableSource;
    if (timetable && (originatingDate < timetable.effectiveFrom || originatingDate > timetable.effectiveThrough)) return null;
    const classSource = train?.classSource;
    const sourceApplies = !classSource || (classSource.effectiveFrom <= originatingDate && originatingDate <= classSource.effectiveThrough);
    const classesVerified = sourceApplies && train?.classesVerified === true;
    return {
      trainNumber: doc.trainNumber,
      trainName: doc.trainName,
      dataVersion: doc.dataVersion,
      runningDays: (sourceApplies ? train?.publishedRunningDays : undefined) ?? train?.runningDays,
      availableClasses: classesVerified ? train.availableClasses : [],
      classSource: classesVerified ? classSource : undefined,
      timetableSource: timetable,
      stops: [...doc.stops].sort((a, b) => a.sequence - b.sequence).map((s) => ({
        sequence: s.sequence,
        stationCode: stationCode(s.stationCode) ?? s.stationCode,
        stationName: s.stationName,
        arrivalTime: formatTime(s.arrivalTime),
        departureTime: formatTime(s.departureTime),
        arrivalDayOffset: s.arrivalDayOffset,
        departureDayOffset: s.departureDayOffset,
        haltMinutes: s.haltMinutes,
        distanceKm: s.distanceKm,
        eventSource: s.eventSource,
      })),
    };
  } catch {
    return null;
  }
}
