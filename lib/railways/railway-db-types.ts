import { ObjectId } from "mongodb";

export interface RailwayStationDoc {
  _id?: ObjectId;
  stationCode: string;         // "NDLS"
  stationName: string;         // "NEW DELHI"
  stationNameNorm: string;     // "new delhi" — lowercased for search
  city: string;                // derived from address field
  cityNorm: string;            // lowercased
  state: string;
  zone: string;
  address: string;
  aliases: string[];
  latitude: number | null;
  longitude: number | null;
  isActive: boolean;
  dataVersion: string;
  source: string;
  importedAt: Date;
}

export interface RunningDays {
  SUN: boolean;
  MON: boolean;
  TUE: boolean;
  WED: boolean;
  THU: boolean;
  FRI: boolean;
  SAT: boolean;
}

export interface PublishedTrainClasses {
  name: string;
  url: string;
  effectiveFrom: string;
  effectiveThrough: string;
  reusePolicy?: string;
}

export interface PublishedTimetable extends PublishedTrainClasses {
  scope: "published-stops";
  references: string[];
}

export interface RailwayTrainDoc {
  _id?: ObjectId;
  trainNumber: string;         // "12034"
  trainName: string;           // "New Delhi-Kanpur Shatabdi Express"
  trainNameNorm: string;       // lowercased
  trainType: string;           // "Shtb" | "Raj" | "SF" | "Exp" etc.
  trainCategory: string;       // normalized human label: "Shatabdi" | "Rajdhani" etc.
  originStationCode: string;
  originStationName: string;
  destinationStationCode: string;
  destinationStationName: string;
  runningDays: RunningDays;
  availableClasses: string[];
  classesVerified?: boolean;
  classSource?: PublishedTrainClasses;
  publishedRunningDays?: RunningDays;
  overallDistanceKm: number | null;
  durationMinutes: number | null;  // full origin-to-terminus (computed)
  stationCodes: string[];          // flat list for fast intersection search
  isActive: boolean;
  dataVersion: string;
  source: string;
  importedAt: Date;
}

export interface RailwayStop {
  boardingAllowed?: boolean;
  alightingAllowed?: boolean;
  eventSource?: string;
  sequence: number;
  stationCode: string;
  stationName: string;
  arrivalTime: string | null;      // "HH:MM:SS" or null
  departureTime: string | null;    // "HH:MM:SS" or null
  arrivalDayOffset: number | null; // journey day (1-based, convert to 0-based offset)
  departureDayOffset: number | null;
  haltMinutes: number | null;
  distanceKm: number | null;
}

export interface RailwayScheduleDoc {
  _id?: ObjectId;
  trainNumber: string;
  trainName: string;
  dataVersion: string;
  stops: RailwayStop[];
  timetableSource?: PublishedTimetable;
  importedAt: Date;
}

export interface RailwayDataVersionDoc {
  _id?: ObjectId;
  versionId: string;
  sourceName: string;
  sourceURL: string;
  license: string;
  sourcePublishedAt: string | null;
  sourceUpdatedAt: string | null;
  downloadedAt: Date;
  importedAt: Date | null;
  datasetChecksum: string | null;
  stationCount: number;
  trainCount: number;
  scheduleCount: number;
  validationStatus: "pending" | "valid" | "invalid" | "partial";
  importStatus: "pending" | "importing" | "complete" | "failed" | "rolledback";
  activationStatus: "inactive" | "staging" | "active" | "deprecated";
  validationReport: ValidationReport | null;
  activatedAt: Date | null;
}

export interface ValidationReport {
  totalStations: number;
  validStations: number;
  skippedStations: number;
  totalTrains: number;
  validTrains: number;
  skippedTrains: number;
  totalSchedules: number;
  validSchedules: number;
  skippedSchedules: number;
  errors: string[];
  warnings: string[];
  generatedAt: Date;
}

export interface RailwayImportLogDoc {
  _id?: ObjectId;
  versionId: string;
  operation: string;
  status: "started" | "complete" | "failed";
  message: string;
  detail?: unknown;
  createdAt: Date;
}

// Search result types
export interface TrainSearchResult {
  trainNumber: string;
  trainName: string;
  trainType: string;
  trainCategory: string;
  runningDays: RunningDays;
  availableClasses: string[];
  overallDistanceKm: number | null;
  originatingDate: string;
  classSource?: PublishedTrainClasses;
  timetableSource?: PublishedTimetable;
  boardingStation: {
    code: string;
    name: string;
    sequence: number;
    departureTime: string | null;    // "HH:MM"
    departureDayOffset: number;      // 0-based
    departureDate: string;           // ISO YYYY-MM-DD (absolute)
  };
  destinationStation: {
    code: string;
    name: string;
    sequence: number;
    arrivalTime: string | null;      // "HH:MM"
    arrivalDayOffset: number;
    arrivalDate: string;             // ISO YYYY-MM-DD (absolute)
  };
  durationMinutes: number;
  durationDisplay: string;           // "5h 30m"
  isOvernightArrival: boolean;
  dataVersion: string;
  dataType: "SCHEDULED_TIMETABLE";
}
