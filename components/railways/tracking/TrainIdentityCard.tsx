"use client";

/**
 * TrainIdentityCard — Train header with icon, name, route, status, and refresh button
 */
import type { RailwayLiveStatus } from "@/lib/railways/railway-types";
import "./tracking.css";

interface TrainIdentityCardProps {
  trainNumber: string;
  trainName: string;
  origin: { code: string; name: string };
  destination: { code: string; name: string };
  journeyDate?: string;
  liveStatus: RailwayLiveStatus | null;
  onRefresh: () => void;
  refreshing: boolean;
}

function getStatusColor(status: string): string {
  const s = status.toLowerCase();
  if (s === "running") return "#0769C9";
  if (s === "on time") return "#187044";
  if (s === "delayed") return "#F59E0B";
  if (s === "not started") return "#687B90";
  if (s === "journey completed") return "#187044";
  if (s === "cancelled") return "#DC2626";
  if (s === "rescheduled") return "#F59E0B";
  if (s === "diverted") return "#8B5CF6";
  return "#687B90";
}

export default function TrainIdentityCard({
  trainNumber,
  trainName,
  origin,
  destination,
  journeyDate,
  liveStatus,
  onRefresh,
  refreshing,
}: TrainIdentityCardProps) {
  const status = liveStatus?.runningStatus
    ?.toLowerCase().split("_").map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(" ")
    ?? "Unknown";
  const statusColor = getStatusColor(status);

  return (
    <div
      className="tracking-identity-card"
      style={{
        background: "#FFFFFF",
        borderRadius: 12,
        border: "1px solid #E1E7EF",
        padding: "20px 24px",
        marginTop: 16,
        display: "flex",
        justifyContent: "space-between",
        alignItems: "flex-start",
        flexWrap: "wrap",
        gap: 20,
      }}
    >
      {/* Left: Train Identity */}
      <div style={{ display: "flex", gap: 16, alignItems: "flex-start", flex: 1, minWidth: 0 }}>
        {/* Train Icon */}
        <div
          style={{
            width: 50,
            height: 50,
            background: "#EDF6FF",
            borderRadius: 10,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            flexShrink: 0,
          }}
        >
          <span style={{ fontSize: 24 }}>🚆</span>
        </div>

        {/* Train Details */}
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 16, fontWeight: 600, color: "#142338", marginBottom: 4 }}>
            {trainNumber} · {trainName.split(" ").slice(0, 2).join(" ")}
          </div>
          <div style={{ fontSize: 22, fontWeight: 700, color: "#142338", marginBottom: 8 }}>
            {trainName}
          </div>
          <div style={{ fontSize: 14, color: "#687B90" }}>
            {origin.name} ({origin.code}) → {destination.name} ({destination.code})
          </div>
          {journeyDate && (
            <div style={{ fontSize: 12, color: "#687B90", marginTop: 4 }}>
              Journey Start Date:{" "}
              {new Date(`${journeyDate}T00:00:00`).toLocaleDateString("en-IN", {
                day: "numeric",
                month: "short",
                year: "numeric",
              })}
            </div>
          )}
        </div>
      </div>

      {/* Right: Status and Refresh */}
      <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 12 }}>
        {/* Running Status Badge */}
        <div
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 8,
            padding: "6px 12px",
            background: `${statusColor}15`,
            borderRadius: 20,
          }}
        >
          <span
            style={{
              width: 8,
              height: 8,
              borderRadius: "50%",
              background: statusColor,
            }}
          />
          <span style={{ fontSize: 13, fontWeight: 600, color: statusColor }}>
            {status}
          </span>
        </div>

        {/* Refresh Button */}
        <button
          type="button"
          onClick={onRefresh}
          disabled={refreshing}
          style={{
            padding: "8px 16px",
            fontSize: 13,
            fontWeight: 600,
            color: "#FFFFFF",
            background: refreshing ? "#687B90" : "#0769C9",
            border: "none",
            borderRadius: 6,
            cursor: refreshing ? "not-allowed" : "pointer",
          }}
        >
          {refreshing ? "Refreshing..." : "↻ Refresh Status"}
        </button>
      </div>
    </div>
  );
}
