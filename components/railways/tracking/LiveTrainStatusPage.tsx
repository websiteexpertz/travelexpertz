"use client";

/**
 * LiveTrainStatusPage — Main tracking page component
 *
 * Manages train search, live status fetching, and renders all tracking sections.
 */
import { useEffect, useState, useRef } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import LiveTrackingHero from "./LiveTrackingHero";
import TrainIdentityCard from "./TrainIdentityCard";
import TrainStatusSummary from "./TrainStatusSummary";
import TrainJourneyProgress from "./TrainJourneyProgress";
import StationRunningStatusTable from "./StationRunningStatusTable";
import TrackingLoadingSkeleton from "./TrackingLoadingSkeleton";
import TrackingUnavailableState, { LIVE_STATUS_UNAVAILABLE } from "./TrackingUnavailableState";
import type { RailwayLiveStatus, RailwayScheduleStop } from "@/lib/railways/railway-types";
import type { PublishedTimetable } from "@/lib/railways/railway-db-types";
import { routeStationOrder } from "@/lib/railways/live-evidence";
import { matchJourney, mergeRunningStops } from "@/lib/railways/station-running-status";
import { RAILWAY_LINKS } from "@/lib/railways/railway-links";

interface TrainScheduleData {
  trainNumber: string;
  trainName: string;
  origin: { code: string; name: string };
  destination: { code: string; name: string };
  stops: RailwayScheduleStop[];
  sourceUpdatedAt?: string | null;
  timetableSource?: PublishedTimetable;
}

export default function LiveTrainStatusPage() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const trainNumber = searchParams.get("trainNumber") || "";
  const dateParam = searchParams.get("date") || "";

  const [selectedTrain, setSelectedTrain] = useState<string>(trainNumber);
  const [selectedDate, setSelectedDate] = useState<string>(dateParam);
  const [searching, setSearching] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notConfigured, setNotConfigured] = useState(false);

  const [status, setLiveStatus] = useState<RailwayLiveStatus | null>(null);
  const [timetable, setSchedule] = useState<TrainScheduleData | null>(null);
  const [lastRefresh, setLastRefresh] = useState<string | null>(null);
  const [fetchedAt, setFetchedAt] = useState<string | null>(null);
  const [refreshIntervalMs, setRefreshIntervalMs] = useState(0);

  const abortRef = useRef<AbortController | null>(null);
  const fetchIdRef = useRef(0);

  // Load from URL params on mount
  useEffect(() => {
    if (trainNumber && dateParam) {
      setSelectedTrain(trainNumber);
      setSelectedDate(dateParam);
      fetchTrackingData(trainNumber, dateParam);
    }
    return () => abortRef.current?.abort();
  }, [trainNumber, dateParam]);

  const fetchTrackingData = async (tn: string, dt: string, refresh = false) => {
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    const id = ++fetchIdRef.current;

    setLoading(true);
    setSearching(true);
    setError(null);
    setNotConfigured(false);
    if (!refresh) {
      setLiveStatus(null);
      setSchedule(null);
      setFetchedAt(null);
      setLastRefresh(null);
      setRefreshIntervalMs(0);
    }

    try {
      // Fetch live status and schedule in parallel
      const journey = new URLSearchParams({ date: dt });
      if (refresh) journey.set("refresh", "1");
      const trainPath = `/api/railways/trains/${encodeURIComponent(tn)}`;
      const [statusResult, scheduleResult] = await Promise.allSettled([
        fetch(`${trainPath}/status?${journey}`, {
          cache: "no-store",
          signal: ctrl.signal,
        }).then((response) => response.json()),
        fetch(`${trainPath}/schedule?date=${encodeURIComponent(dt)}`, {
          cache: "no-store",
          signal: ctrl.signal,
        }).then((response) => response.json()),
      ]);

      if (id !== fetchIdRef.current || ctrl.signal.aborted) return;

      // Handle live status
      const statusData = statusResult.status === "fulfilled" ? statusResult.value : {};
      setRefreshIntervalMs(Number.isFinite(statusData.refreshIntervalMs) ? statusData.refreshIntervalMs : 0);
      const matched = statusData.ok ? matchJourney(statusData.data ?? null, tn, dt) : null;
      setLiveStatus(matched);
      setFetchedAt(matched?.fetchedAt ?? null);
      setNotConfigured(statusData.providerConfigured === false);
      if (!matched) setError(LIVE_STATUS_UNAVAILABLE);
      if (refresh && matched?.liveAvailable) setLastRefresh(new Date().toISOString());

      // Handle schedule
      const scheduleData = scheduleResult.status === "fulfilled" ? scheduleResult.value : {};
      if (scheduleData.ok && scheduleData.data?.trainNumber === tn && scheduleData.data.stops?.length) {
        setSchedule({
          trainNumber: tn,
          trainName: scheduleData.data.trainName || "",
          origin: scheduleData.data.origin || { code: "", name: "" },
          destination: scheduleData.data.destination || { code: "", name: "" },
          stops: scheduleData.data.stops,
          sourceUpdatedAt: scheduleData.data.sourceUpdatedAt,
          timetableSource: scheduleData.data.timetableSource,
        });
      } else if (matched?.stops?.length) {
        const first = matched.stops[0];
        const last = matched.stops.at(-1);
        setSchedule({
          trainNumber: tn,
          trainName: matched.trainName || `Train ${tn}`,
          origin: {
            code: matched.origin?.code || first.stationCode || "",
            name: matched.origin?.name || first.stationName || "Origin unavailable",
          },
          destination: {
            code: matched.destination?.code || last?.stationCode || "",
            name: matched.destination?.name || last?.stationName || "Destination unavailable",
          },
          stops: matched.stops,
        });
      }
    } catch (e) {
      if (id !== fetchIdRef.current || ctrl.signal.aborted) return;
      if ((e as Error).name !== "AbortError") {
        setError(e instanceof Error ? e.message : "Failed to fetch tracking data.");
      }
    } finally {
      if (id === fetchIdRef.current) {
        setLoading(false);
        setSearching(false);
      }
    }
  };

  const handleSearch = (tn: string, dt: string) => {
    setSelectedTrain(tn);
    setSelectedDate(dt);
    const params = new URLSearchParams({ trainNumber: tn, date: dt });
    router.push(`/railways/live-status?${params.toString()}`);
  };

  const handleRefresh = () => {
    if (trainNumber && dateParam) {
      fetchTrackingData(trainNumber, dateParam, true);
    }
  };

  const matchedStatus = matchJourney(status, trainNumber, dateParam);
  const routeStops = matchedStatus?.stopsAreRoute ? matchedStatus.stops : undefined;
  const routeSchedule = routeStops?.length ? {
    trainNumber,
    trainName: matchedStatus?.trainName ?? "",
    origin: { code: routeStops[0].stationCode ?? "", name: routeStops[0].stationName ?? "" },
    destination: { code: routeStops.at(-1)?.stationCode ?? "", name: routeStops.at(-1)?.stationName ?? "" },
    stops: routeStops,
  } : null;
  const baseSchedule = timetable?.trainNumber === trainNumber ? timetable : routeSchedule;
  const reported = matchedStatus?.lastReportedStation ?? matchedStatus?.currentStation;
  const order = baseSchedule && matchedStatus
    && matchedStatus.runningStatus !== "DIVERTED" && matchedStatus.runningStatus !== "PARTIALLY_CANCELLED"
    ? routeStationOrder(baseSchedule.stops, reported?.code, matchedStatus.nextStation?.code) : null;
  const liveStatus = matchedStatus && order && (!order.currentMatches || !order.nextMatches) ? {
    ...matchedStatus,
    currentStation: order.currentMatches ? matchedStatus.currentStation : undefined,
    lastReportedStation: order.currentMatches ? matchedStatus.lastReportedStation : undefined,
    nextStation: undefined,
    eta: undefined,
    delayMinutes: order.currentMatches ? matchedStatus.delayMinutes : null,
    runningStatus: order.currentMatches ? matchedStatus.runningStatus : undefined,
    liveAvailable: order.currentMatches ? matchedStatus.liveAvailable
      : matchedStatus.stops?.some(stop => stop.actualArrival || stop.actualDeparture) ?? false,
  } : matchedStatus;
  const schedule = baseSchedule && {
    ...baseSchedule,
    stops: mergeRunningStops(baseSchedule.stops, liveStatus, dateParam),
  };

  // Revalidate eligible journeys even when the provider has no usable observation yet.
  // Keep the interval conservative and pause whenever the page is hidden or a request is active.
  useEffect(() => {
    if (!/^\d{4,6}$/.test(trainNumber) || !/^\d{4}-\d{2}-\d{2}$/.test(dateParam)
        || loading || notConfigured || refreshIntervalMs <= 0) return;
    const today = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit",
    }).format(new Date());
    const offsetDays = (Date.parse(`${dateParam}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000;
    if (!Number.isFinite(offsetDays) || offsetDays < -1 || offsetDays > 7) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const sync = () => {
      if (timer) clearTimeout(timer);
      if (document.visibilityState === "visible") {
        timer = setTimeout(() => fetchTrackingData(trainNumber, dateParam, true), refreshIntervalMs);
      }
    };
    sync();
    document.addEventListener("visibilitychange", sync);
    return () => {
      if (timer) clearTimeout(timer);
      document.removeEventListener("visibilitychange", sync);
    };
  }, [trainNumber, dateParam, loading, notConfigured, refreshIntervalMs]);

  // Unavailable state when provider not configured
  if (notConfigured && !schedule) {
    return (
      <>
        <LiveTrackingHero
          trainNumber={selectedTrain}
          date={selectedDate}
          onSearch={handleSearch}
          searching={searching}
        />
        <TrackingUnavailableState
          message={LIVE_STATUS_UNAVAILABLE}
          ntesUrl={RAILWAY_LINKS.ntes}
        />
      </>
    );
  }

  // Error state
  if (error && !liveStatus && !schedule) {
    return (
      <>
        <LiveTrackingHero
          trainNumber={selectedTrain}
          date={selectedDate}
          onSearch={handleSearch}
          searching={searching}
        />
        <TrackingUnavailableState
          message={LIVE_STATUS_UNAVAILABLE}
          ntesUrl={RAILWAY_LINKS.ntes}
        />
      </>
    );
  }

  // Loading state
  if (loading && !liveStatus && !schedule) {
    return (
      <>
        <LiveTrackingHero
          trainNumber={selectedTrain}
          date={selectedDate}
          onSearch={handleSearch}
          searching={searching}
        />
        <TrackingLoadingSkeleton />
      </>
    );
  }

  // Empty state (no train selected)
  if (!selectedTrain) {
    return (
      <>
        <LiveTrackingHero
          trainNumber={selectedTrain}
          date={selectedDate}
          onSearch={handleSearch}
          searching={searching}
        />
        <div style={{ maxWidth: 1240, margin: "0 auto", padding: "60px 24px", textAlign: "center" }}>
          <span style={{ fontSize: 48 }}>🚆</span>
          <h2 style={{ fontSize: 24, fontWeight: 700, color: "#142338", marginTop: 16 }}>
            Track Your Train
          </h2>
          <p style={{ fontSize: 14, color: "#687B90", marginTop: 8 }}>
            Enter a train number and journey date to view live running status.
          </p>
        </div>
      </>
    );
  }

  return (
    <>
      <LiveTrackingHero
        trainNumber={selectedTrain}
        date={selectedDate}
        onSearch={handleSearch}
        searching={searching}
      />

      <div style={{ maxWidth: 1240, margin: "0 auto", padding: "0 24px" }}>
        {/* Train Identity Card */}
        {schedule && (
          <TrainIdentityCard
            trainNumber={schedule.trainNumber}
            trainName={schedule.trainName}
            origin={schedule.origin}
            destination={schedule.destination}
            journeyDate={selectedDate}
            liveStatus={liveStatus}
            onRefresh={handleRefresh}
            refreshing={loading}
          />
        )}

        {/* Four-Column Status Summary */}
        {liveStatus?.liveAvailable && (
          <TrainStatusSummary
            liveStatus={liveStatus}
          />
        )}

        {/* Journey Progress */}
        {schedule && liveStatus?.liveAvailable && (
          <TrainJourneyProgress
            schedule={schedule}
            liveStatus={liveStatus}
          />
        )}

        {/* Station-wise Running Status Table */}
        {schedule && (
          <StationRunningStatusTable stops={schedule.stops} />
        )}

        {/* Data Freshness / NTES Fallback */}
        <div
          style={{
            marginTop: 24,
            padding: "16px 20px",
            background: "#FFFFFF",
            borderRadius: 12,
            border: "1px solid #E1E7EF",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 12,
          }}
        >
          <div style={{ fontSize: 13, color: "#687B90" }}>
            {!liveStatus?.liveAvailable && LIVE_STATUS_UNAVAILABLE}
            {fetchedAt && liveStatus?.liveAvailable && (
              <div>Provider response retrieved {new Date(fetchedAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} (IST)</div>
            )}
            {lastRefresh && <div>Last successful refresh {new Date(lastRefresh).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} (IST)</div>}
            {timetable?.trainNumber === trainNumber && timetable.timetableSource && (
              <div>Published stops · <a href={timetable.timetableSource.url} target="_blank" rel="noopener noreferrer">{timetable.timetableSource.name}</a></div>
            )}
            {timetable?.trainNumber === trainNumber && timetable.sourceUpdatedAt && <div>Timetable updated {timetable.sourceUpdatedAt}</div>}
          </div>
          <a
            href={RAILWAY_LINKS.ntes}
            target="_blank"
            rel="noopener noreferrer"
            style={{
              fontSize: 13,
              fontWeight: 600,
              color: "#0769C9",
              textDecoration: "none",
            }}
          >
            CHECK OFFICIAL LIVE STATUS
          </a>
        </div>
      </div>
    </>
  );
}
