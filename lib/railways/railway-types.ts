/**
 * Railway domain types shared by the API layer and UI components.
 */

export interface RailwayStation {
  code: string;
  name: string;
  city?: string;
  state?: string;
}

export interface RailwayTrainSummary {
  number: string;
  name: string;
  originCode?: string;
  destinationCode?: string;
}

export interface RailwayFreshness {
  state?: "LIVE" | "RECENT" | "STALE" | string;
  ageSeconds?: number;
  observedAt?: string;
  updatedAt?: string;
}

export interface RailwayProviderUsage {
  requestsSentThisProcess: number;
  evaluationRequestBudget: number;
  creditsRemaining?: number;
  dayRemaining?: number;
  minuteRemaining?: number;
  retryAfterSeconds?: number;
}

export interface RailwayLiveStatus {
  trainNumber: string;
  trainName?: string;
  trainType?: string;
  trainTypeLabel?: string;
  journeyDate?: string;
  origin?: { code?: string; name?: string };
  destination?: { code?: string; name?: string };
  runningStatus?: string;
  liveAvailable?: boolean;
  stationDelaysEnabled?: boolean;
  currentStation?: { code?: string; name?: string };
  lastReportedStation?: { code?: string; name?: string };
  previousStation?: { code?: string; name?: string };
  nextStation?: { code?: string; name?: string };
  position?: { latitude?: number; longitude?: number };
  speedKmph?: number;
  delayMinutes?: number | null;
  /** Station the reported delay refers to, when the provider supplies it. */
  delayStationCode?: string;
  /** What the delay is measured against (e.g. "ARRIVAL"). */
  delayReference?: string;
  eta?: { station?: string; time?: string; kind?: string; arrival?: string };
  platform?: string | number | null;
  progress?: { completed?: number; total?: number; percent?: number };
  exceptions?: string[];
  freshness?: RailwayFreshness;
  confidence?: string;
  platformReports?: Pick<RailwayRouteStop, "stationCode" | "platform" | "observationTimestamp">[];
  stopsAreRoute?: boolean;
  fetchedAt?: string;
  /** Normalised route stops for the journey timeline. */
  stops?: RailwayRouteStop[];
  providerUsage?: RailwayProviderUsage;
}

export interface RailwayRouteStop {
  stationCode?: string;
  stationName?: string;
  sequence?: number;
  scheduledArrival?: string | null;
  scheduledDeparture?: string | null;
  actualArrival?: string | null;
  actualDeparture?: string | null;
  expectedArrival?: string | null;
  expectedDeparture?: string | null;
  halt?: boolean;
  day?: number;
  arrivalDayOffset?: number | null;
  departureDayOffset?: number | null;
  observationTimestamp?: string;
  platformSource?: "live" | "reported" | "scheduled" | "provider-expected";
  arrivalDelayMinutes?: number;
  departureDelayMinutes?: number;
  estimatedArrivalDelayMinutes?: number;
  estimatedDepartureDelayMinutes?: number;
  platform?: string | number | null;
  distanceKm?: number | null;
  delay?: number | null;
  status?: "arrived" | "departed" | "passed" | "skipped" | "diverted" | "cancelled" | "current" | "next" | "upcoming" | "destination" | "origin" | "unknown";
}

/** Alias for RailwayRouteStop for schedule API compatibility */
export type RailwayScheduleStop = RailwayRouteStop;

export interface RailwaySchedule {
  trainNumber: string;
  trainName?: string;
  journeyDate?: string;
  origin?: { code?: string; name?: string };
  destination?: { code?: string; name?: string };
  departureTime?: string;
  arrivalTime?: string;
  travelTime?: string;
  classes?: string[];
  runningDays?: string;
}

export interface RailwayApiResult<T> {
  ok: boolean;
  data?: T;
  error?: {
    code: string;
    message: string;
    retryable?: boolean;
  };
  freshness?: RailwayFreshness;
  fetchedAt?: string;
  providerUsage?: RailwayProviderUsage;
}
