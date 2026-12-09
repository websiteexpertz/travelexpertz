"use client";

/**
 * TrainJourneyProgress — Horizontal journey progress indicator
 */
import type { RailwayLiveStatus, RailwayScheduleStop } from "@/lib/railways/railway-types";
import "./tracking.css";

interface TrainJourneyProgressProps {
  schedule: {
    trainNumber: string;
    trainName: string;
    origin: { code: string; name: string };
    destination: { code: string; name: string };
    stops: RailwayScheduleStop[];
  };
  liveStatus: RailwayLiveStatus | null;
}

export default function TrainJourneyProgress({ schedule, liveStatus }: TrainJourneyProgressProps) {
  const currentStationCode = liveStatus?.lastReportedStation?.code || liveStatus?.currentStation?.code;
  const totalStops = schedule.stops.length;

  // Find current station index in the route
  const currentIndex = schedule.stops.findIndex((stop) => stop.status === "current");

  // Calculate progress percentage based on station sequence
  const startKm = schedule.stops[0]?.distanceKm;
  const endKm = schedule.stops.at(-1)?.distanceKm;
  const reportedKm = schedule.stops[currentIndex]?.distanceKm;
  const providerPercent = liveStatus?.liveAvailable ? liveStatus.progress?.percent : undefined;
  const hasProviderPercent = providerPercent !== undefined && Number.isFinite(providerPercent)
    && providerPercent >= 0 && providerPercent <= 100;
  const progressPercent = hasProviderPercent ? providerPercent : startKm != null && endKm != null && reportedKm != null
    && endKm > startKm && reportedKm >= startKm && reportedKm <= endKm
    ? (reportedKm - startKm) / (endKm - startKm) * 100
    : currentIndex >= 0 && totalStops > 1 ? currentIndex / (totalStops - 1) * 100 : 0;

  return (
    <div
      className="tracking-journey-progress"
      style={{
        background: "#FFFFFF",
        borderRadius: 12,
        border: "1px solid #E1E7EF",
        padding: "20px 24px",
        marginTop: 16,
      }}
    >
      {/* Header */}
      <div style={{ marginBottom: 20 }}>
        <h3 style={{ fontSize: 18, fontWeight: 700, color: "#142338", margin: "0 0 4px 0" }}>
          Journey Progress
        </h3>
        <p style={{ fontSize: 13, color: "#687B90", margin: 0 }}>
          Full train route · Last reported station
        </p>
      </div>

      {/* Progress Bar */}
      <div style={{ marginBottom: 16 }}>
        <div
          style={{
            position: "relative",
            height: 4,
            background: "#C5D3E2",
            borderRadius: 2,
          }}
        >
          {/* Completed portion */}
          <div
            style={{
              position: "absolute",
              left: 0,
              top: 0,
              height: "100%",
              width: `${Math.min(100, Math.max(0, progressPercent))}%`,
              background: "#0769C9",
              borderRadius: 2,
            }}
          />
          {/* Current position marker */}
          {(currentIndex >= 0 || hasProviderPercent) && (
            <div
              style={{
                position: "absolute",
                left: `${Math.min(100, Math.max(0, progressPercent))}%`,
                top: "50%",
                transform: "translate(-50%, -50%)",
                fontSize: 20,
              }}
            >
              🚆
            </div>
          )}
        </div>
      </div>

      {/* Station Labels */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 16,
        }}
      >
        {/* Origin */}
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <div
            style={{
              width: 12,
              height: 12,
              borderRadius: "50%",
              background: "#0769C9",
            }}
          />
          <div>
            <div style={{ fontSize: 14, fontWeight: 600, color: "#142338" }}>
              {schedule.origin.name}
            </div>
            <div style={{ fontSize: 12, color: "#687B90" }}>Origin</div>
          </div>
        </div>

        {/* Current Station */}
        {currentStationCode && (
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <div style={{ fontSize: 16 }}>🚆</div>
            <div>
              <div style={{ fontSize: 14, fontWeight: 600, color: "#0769C9" }}>
                {liveStatus?.lastReportedStation?.name || liveStatus?.currentStation?.name || currentStationCode}
              </div>
              <div style={{ fontSize: 12, color: "#687B90" }}>Last reported at</div>
            </div>
          </div>
        )}

        {/* Destination */}
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <div
            style={{
              width: 12,
              height: 12,
              borderRadius: "50%",
              background: "#C5D3E2",
              border: "2px solid #687B90",
            }}
          />
          <div>
            <div style={{ fontSize: 14, fontWeight: 600, color: "#142338" }}>
              {schedule.destination.name}
            </div>
            <div style={{ fontSize: 12, color: "#687B90" }}>Terminus</div>
          </div>
        </div>
      </div>
    </div>
  );
}
