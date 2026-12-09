"use client";

/**
 * StationRunningStatusTable — Complete station-wise running status with vertical timeline
 */
import type { RailwayRouteStop } from "@/lib/railways/railway-types";
import { formatStationTime } from "@/lib/railways/station-running-status";
import "./tracking.css";

type StopState = RailwayRouteStop["status"];

function delayText(minutes: number) {
  if (minutes === 0) return "On Time";
  return `${Math.abs(minutes)} min ${minutes > 0 ? "late" : "early"}`;
}

function StationDelay({ stop }: { stop: RailwayRouteStop }) {
  const events = [
    { label: "Arr", actual: stop.arrivalDelayMinutes, estimated: stop.estimatedArrivalDelayMinutes },
    { label: "Dep", actual: stop.departureDelayMinutes, estimated: stop.estimatedDepartureDelayMinutes },
    { label: "", actual: stop.delay, estimated: undefined },
  ];
  const available = events.filter(({ actual, estimated }) => actual != null || estimated != null);
  if (!available.length) return <div style={{ color: "#687B90" }}>—</div>;
  return available.map(({ label, actual, estimated }) => {
    const minutes = actual ?? estimated!;
    return (
      <div key={label} style={{ color: actual == null || minutes > 0 ? "#A86208" : "#187044" }}>
        {label && `${label} · `}{actual == null && "Est. "}{delayText(minutes)}
      </div>
    );
  });
}

export default function StationRunningStatusTable({ stops }: { stops: RailwayRouteStop[] }) {
  const thStyle: React.CSSProperties = {
    padding: "12px 16px",
    textAlign: "left",
    fontWeight: 600,
    color: "#142338",
    fontSize: 13,
    borderBottom: "1px solid #E1E7EF",
  };
  const tdStyle: React.CSSProperties = { padding: "12px 16px", verticalAlign: "top" };

  const stateColor = (s: StopState) =>
    s === "current" || s === "next" ? "#0769C9"
      : s === "arrived" || s === "departed" || s === "passed" ? "#187044" : "#687B90";
  const stateLabel = (s: StopState) => ({
    current: "Last Reported", arrived: "Arrived", departed: "Departed",
    passed: "Passed (inferred)", next: "Next", upcoming: "Upcoming",
    skipped: "Skipped", diverted: "Diverted", cancelled: "Cancelled",
    unknown: "Scheduled", origin: "Scheduled", destination: "Scheduled",
  })[s ?? "unknown"];

  return (
    <div
      style={{
        background: "#FFFFFF",
        borderRadius: 12,
        border: "1px solid #E1E7EF",
        padding: "20px 24px",
        marginTop: 16,
        overflow: "hidden",
      }}
    >
      {/* Header */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: 16,
          flexWrap: "wrap",
          gap: 12,
        }}
      >
        <div>
          <h3 style={{ fontSize: 18, fontWeight: 700, color: "#142338", margin: "0 0 4px 0" }}>
            Station-wise Running Status
          </h3>
          <p style={{ fontSize: 13, color: "#687B90", margin: 0 }}>
            Scheduled, actual and estimated arrival and departure
          </p>
        </div>

        {/* Legend */}
        <div style={{ display: "flex", gap: 16, fontSize: 12, color: "#687B90", flexWrap: "wrap" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <div style={{ width: 10, height: 10, borderRadius: "50%", background: "#187044" }} />
            <span>Departed</span>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <div style={{ width: 10, height: 10, borderRadius: "50%", background: "#0769C9" }} />
            <span>Last Reported</span>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <div style={{ width: 10, height: 10, borderRadius: "50%", border: "2px solid #C5D3E2", background: "transparent" }} />
            <span>Upcoming</span>
          </div>
        </div>
      </div>

      {/* Table */}
      <div style={{ overflowX: "auto" }}>
        <table
          className="tracking-station-table"
          style={{ width: "100%", borderCollapse: "collapse", fontSize: 14 }}
        >
          <thead>
            <tr style={{ background: "#F3F6FA" }}>
              <th style={thStyle}>Station / Route</th>
              <th style={thStyle}>Arrival</th>
              <th style={thStyle}>Departure</th>
              <th style={thStyle}>Platform</th>
              <th style={thStyle}>Delay</th>
              <th style={thStyle}>Status</th>
            </tr>
          </thead>
          <tbody>
            {stops.map((stop, idx) => {
              const isCurrent = stop.status === "current";
              const platformObservedAt = stop.platformSource === "reported" && stop.observationTimestamp
                ? Date.parse(stop.observationTimestamp)
                : Number.NaN;
              const platformAgeSeconds = Number.isFinite(platformObservedAt)
                ? Math.max(0, Math.floor((Date.now() - platformObservedAt) / 1000))
                : null;

              const timeBlock = (
                sched: string | null | undefined,
                actual: string | null | undefined,
                expected: string | null | undefined,
                day: number | null | undefined,
                delay: number | undefined
              ) => (
                <>
                  <div style={{ fontSize: 12, color: "#687B90", marginBottom: 2 }}>Scheduled</div>
                  <div style={{ fontSize: 14, color: "#142338", marginBottom: 4 }}>
                    {formatStationTime(sched)}
                    {day != null && day > 0 && <span style={{ fontSize: 11, color: "#0769C9", marginLeft: 4 }}>+{day}d</span>}
                  </div>
                  {actual && (
                    <>
                      <div style={{ fontSize: 12, color: "#687B90", marginBottom: 2 }}>Actual</div>
                      <div style={{ fontSize: 14, color: delay == null ? "#142338" : delay > 0 ? "#A86208" : "#187044" }}>
                        {formatStationTime(actual)}
                      </div>
                    </>
                  )}
                  {!actual && expected && (
                    <>
                      <div style={{ fontSize: 12, color: "#687B90", marginBottom: 2 }}>Expected</div>
                      <div style={{ fontSize: 14, color: "#0769C9" }}>{formatStationTime(expected)}</div>
                    </>
                  )}
                  {!actual && !expected && sched && (
                    <div style={{ fontSize: 12, color: "#B7C3D0" }}>Actual —</div>
                  )}
                </>
              );

              return (
                <tr
                  key={`${stop.stationCode}-${idx}`}
                  style={{
                    background: isCurrent ? "#EDF6FF" : "transparent",
                    borderBottom: idx < stops.length - 1 ? "1px solid #E1E7EF" : "none",
                  }}
                >
                  {/* Station / Route with Timeline */}
                  <td style={tdStyle}>
                    <div style={{ display: "flex", alignItems: "flex-start", gap: 12 }}>
                      {/* Timeline Marker */}
                      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 4 }}>
                        {isCurrent ? (
                          <div
                            style={{
                              width: 24,
                              height: 24,
                              borderRadius: "50%",
                              background: "#0769C9",
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "center",
                              fontSize: 12,
                            }}
                          >
                            🚆
                          </div>
                        ) : (
                          <div
                            style={{
                              width: 12,
                              height: 12,
                              borderRadius: "50%",
                              background: stop.status === "departed" ? "#187044" : "transparent",
                              border:
                                stop.status === "departed"
                                  ? "none"
                                  : stop.status === "upcoming" || stop.status === "next"
                                  ? "2px solid #C5D3E2"
                                  : "2px solid #B7C3D0",
                            }}
                          />
                        )}
                        {idx < stops.length - 1 && (
                          <div
                            style={{
                              width: 2,
                              flex: 1,
                              minHeight: 20,
                              background: stop.status === "departed" ? "#187044" : "#C5D3E2",
                            }}
                          />
                        )}
                      </div>

                      {/* Station Info */}
                      <div style={{ flex: 1 }}>
                        <div style={{ fontWeight: 600, color: "#142338", marginBottom: 2 }}>
                          {stop.stationName}
                        </div>
                        <div style={{ fontSize: 12, color: "#687B90", marginBottom: 4 }}>
                          {stop.stationCode}
                        </div>
                        <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
                          {idx === 0 && (
                            <span style={{ fontSize: 11, background: "#187044", color: "#FFFFFF", padding: "2px 6px", borderRadius: 4, fontWeight: 600 }}>
                              Origin
                            </span>
                          )}
                          {idx === stops.length - 1 && (
                            <span style={{ fontSize: 11, background: "#687B90", color: "#FFFFFF", padding: "2px 6px", borderRadius: 4, fontWeight: 600 }}>
                              Terminus
                            </span>
                          )}
                          {isCurrent && (
                            <span style={{ fontSize: 11, background: "#0769C9", color: "#FFFFFF", padding: "2px 6px", borderRadius: 4, fontWeight: 600 }}>
                              Last Reported
                            </span>
                          )}
                          {stop.status === "next" && !isCurrent && (
                            <span style={{ fontSize: 11, background: "#EDF6FF", color: "#0769C9", padding: "2px 6px", borderRadius: 4, fontWeight: 600, border: "1px solid #C9E0F7" }}>
                              Next
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </td>

                  {/* Arrival */}
                  <td style={tdStyle}>{timeBlock(stop.scheduledArrival, stop.actualArrival, stop.expectedArrival, stop.arrivalDayOffset, stop.arrivalDelayMinutes)}</td>

                  {/* Departure */}
                  <td style={tdStyle}>{timeBlock(stop.scheduledDeparture, stop.actualDeparture, stop.expectedDeparture, stop.departureDayOffset, stop.departureDelayMinutes)}</td>

                  {/* Platform */}
                  <td style={tdStyle}>
                    <span className="tracking-cell-label">Platform: </span>
                    <div style={{ fontSize: 14, color: stop.platform == null ? "#687B90" : "#142338" }}>
                      {stop.platform ?? "Not Available"}
                    </div>
                    {stop.platformSource && stop.platformSource !== "live" && (
                      <div style={{ fontSize: 12, color: "#687B90" }}>
                        {stop.platformSource === "scheduled" ? "Scheduled"
                          : stop.platformSource === "provider-expected" ? "Provider expected" : (
                          <>
                            Rider reported{platformAgeSeconds !== null && platformAgeSeconds > 600 ? " · stale" : ""}
                            {Number.isFinite(platformObservedAt) && (
                              <> · {new Intl.DateTimeFormat("en-GB", {
                                timeZone: "Asia/Kolkata",
                                hour: "2-digit",
                                minute: "2-digit",
                              }).format(platformObservedAt)}</>
                            )}
                          </>
                        )}
                      </div>
                    )}
                  </td>

                  {/* Delay */}
                  <td style={tdStyle}>
                    <span className="tracking-cell-label">Delay: </span>
                    <StationDelay stop={stop} />
                  </td>

                  {/* Status */}
                  <td style={tdStyle}>
                    <div style={{ fontSize: 13, fontWeight: 600, color: stateColor(stop.status) }}>
                      {stateLabel(stop.status)}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Footer Note */}
      <div style={{ marginTop: 16, fontSize: 12, color: "#687B90" }}>
        — indicates information that is currently unavailable. Stations listed before the last reported position are shown as passed based on the verified reported location.
      </div>
    </div>
  );
}
