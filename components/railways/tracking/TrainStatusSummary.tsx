"use client";

/**
 * TrainStatusSummary — Four-column live status summary card
 */
import type { RailwayLiveStatus } from "@/lib/railways/railway-types";
import "./tracking.css";

interface TrainStatusSummaryProps {
  liveStatus: RailwayLiveStatus;
}

function formatDelay(minutes: number | null | undefined): string {
  if (minutes === null || minutes === undefined) return "Information Unavailable";
  if (minutes === 0) return "On Time";
  if (minutes < 0) return `${Math.abs(minutes)} Minutes Early`;
  if (minutes < 60) return `${minutes} Minutes Late`;
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return `${hours} Hour${hours > 1 ? "s" : ""}${mins > 0 ? ` ${mins} Minutes` : ""} Late`;
}

function getDelayColor(minutes: number | null | undefined): string {
  if (minutes === null || minutes === undefined) return "#687B90";
  if (minutes <= 0) return "#187044";
  return "#F59E0B";
}

function formatEta(iso: string): { time: string; dayOffset: string | null } {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return { time: iso, dayOffset: null };
  const time = d.toLocaleTimeString("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
  // Compare the ETA's IST calendar day with today (IST) to flag +1 day etc.
  const istDay = (x: Date) =>
    x.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const today = istDay(new Date());
  const etaDay = istDay(d);
  let dayOffset: string | null = null;
  if (etaDay !== today) {
    const diff = Math.round(
      (new Date(etaDay).getTime() - new Date(today).getTime()) / 86_400_000
    );
    if (diff > 0) dayOffset = `+${diff}d`;
    else if (diff < 0) dayOffset = `${diff}d`;
  }
  return { time, dayOffset };
}

export default function TrainStatusSummary({ liveStatus, }: TrainStatusSummaryProps) {
  const lastReported = liveStatus?.lastReportedStation ?? liveStatus?.currentStation;
  const nextStation = liveStatus?.nextStation;
  const delay = liveStatus?.delayMinutes;
  const delayDisplay = formatDelay(delay);
  const delayColor = getDelayColor(delay);

  // Expected arrival — prefer the provider ETA (station-referenced), else "Not Available".
  const etaRaw = liveStatus.eta?.time ?? liveStatus.eta?.arrival;
  const scheduledEta = liveStatus.eta?.kind?.toUpperCase() === "SCHEDULED";
  const actualEta = liveStatus.eta?.kind?.toUpperCase() === "ACTUAL";
  const etaStation = liveStatus?.eta?.station || null;
  const etaFormatted = etaRaw ? formatEta(etaRaw) : null;
  const expectedArrival = etaFormatted ? etaFormatted.time : "Not Available";
  const freshnessAt = liveStatus?.freshness?.observedAt;

  return (
    <div
      style={{
        background: "#FFFFFF",
        borderRadius: 12,
        border: "1px solid #E1E7EF",
        marginTop: 16,
        overflow: "hidden",
      }}
    >
      {/* Four-Column Grid */}
      <div
        className="tracking-status-summary"
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(4, 1fr)",
          padding: "20px 24px",
        }}
      >
        {/* Column 1: Last Reported Station */}
        <div style={{ paddingRight: 16 }}>
          <div style={{ fontSize: 12, fontWeight: 600, color: "#687B90", marginBottom: 8 }}>
            LAST REPORTED STATION
          </div>
          <div style={{ fontSize: 16, fontWeight: 700, color: "#0769C9", marginBottom: 4 }}>
            {lastReported?.name || "—"}
          </div>
          <div style={{ fontSize: 13, color: "#687B90" }}>
            {lastReported?.code || "—"}
          </div>
        </div>

        {/* Column 2: Next Station */}
        <div style={{ paddingRight: 16, borderLeft: "1px solid #E1E7EF", paddingLeft: 16 }}>
          <div style={{ fontSize: 12, fontWeight: 600, color: "#687B90", marginBottom: 8 }}>
            NEXT STATION
          </div>
          <div style={{ fontSize: 16, fontWeight: 700, color: "#142338", marginBottom: 4 }}>
            {nextStation?.name || "—"}
          </div>
          <div style={{ fontSize: 13, color: "#687B90" }}>
            {nextStation?.code || "—"}
          </div>
        </div>

        {/* Column 3: Running Delay */}
        <div style={{ paddingRight: 16, borderLeft: "1px solid #E1E7EF", paddingLeft: 16 }}>
          <div style={{ fontSize: 12, fontWeight: 600, color: "#687B90", marginBottom: 8 }}>
            RUNNING DELAY
          </div>
          <div style={{ fontSize: 16, fontWeight: 700, color: delayColor, marginBottom: 4 }}>
            {delayDisplay}
          </div>
        </div>

        {/* Column 4: Expected Arrival */}
        <div style={{ borderLeft: "1px solid #E1E7EF", paddingLeft: 16 }}>
          <div style={{ fontSize: 12, fontWeight: 600, color: "#687B90", marginBottom: 8 }}>
            {scheduledEta ? "SCHEDULED ARRIVAL" : actualEta ? "ACTUAL ARRIVAL" : "EXPECTED ARRIVAL"}
          </div>
          <div style={{ fontSize: 16, fontWeight: 700, color: "#142338", marginBottom: 4 }}>
            {expectedArrival}
            {etaFormatted?.dayOffset && (
              <span style={{ fontSize: 12, color: "#0769C9", marginLeft: 4 }}>{etaFormatted.dayOffset}</span>
            )}
          </div>
          <div style={{ fontSize: 12, color: "#687B90" }}>
            {etaStation ? `${scheduledEta ? "Timetable" : actualEta ? "Reported" : "ETA"} · ${etaStation}` : null}
          </div>
        </div>
      </div>

      {/* Data Freshness Strip */}
      <div
        style={{
          padding: "12px 24px",
          background: "#F3F6FA",
          borderTop: "1px solid #E1E7EF",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          fontSize: 12,
          color: "#687B90",
        }}
      >
        <div>
          {freshnessAt ? (
            <>{liveStatus.freshness?.state === "STALE" ? `Stale observation · ${Math.floor((liveStatus.freshness.ageSeconds ?? 0) / 60)} min old` : "Provider observation"}: {new Date(freshnessAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} (IST)</>
          ) : (
            "Data from authorised railway telemetry provider"
          )}
        </div>
      </div>
    </div>
  );
}
