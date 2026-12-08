"use client";

/**
 * LiveTrackingHero — Navy hero section with breadcrumbs and search form
 */
import { useRouter } from "next/navigation";
import TrainTrackingSearch from "./TrainTrackingSearch";
import "./tracking.css";

interface LiveTrackingHeroProps {
  trainNumber: string;
  date: string;
  onSearch: (trainNumber: string, date: string) => void;
  searching: boolean;
}

export default function LiveTrackingHero({
  trainNumber,
  date,
  onSearch,
  searching,
}: LiveTrackingHeroProps) {
  const router = useRouter();

  return (
    <div
      className="tracking-hero"
      style={{
        background: "#102C4C",
        width: "100%",
        paddingTop: 22,
        paddingBottom: 30,
      }}
    >
      <div
        style={{
          maxWidth: 1240,
          margin: "0 auto",
          padding: "0 24px",
        }}
      >
        {/* Breadcrumb Navigation */}
        <div style={{ marginBottom: 16 }}>
          <a
            href="/"
            style={{
              fontSize: 13,
              color: "rgba(255, 255, 255, 0.7)",
              textDecoration: "none",
            }}
          >
            Home
          </a>
          <span style={{ fontSize: 13, color: "rgba(255, 255, 255, 0.5)", margin: "0 8px" }}>
            /
          </span>
          <a
            href="/services?service=train"
            style={{
              fontSize: 13,
              color: "rgba(255, 255, 255, 0.7)",
              textDecoration: "none",
            }}
          >
            Trains
          </a>
          <span style={{ fontSize: 13, color: "rgba(255, 255, 255, 0.5)", margin: "0 8px" }}>
            /
          </span>
          <span style={{ fontSize: 13, color: "#FFFFFF", fontWeight: 600 }}>
            Live Train Status
          </span>
        </div>

        {/* Main Heading */}
        <h1
          style={{
            fontSize: 32,
            fontWeight: 700,
            color: "#FFFFFF",
            margin: "0 0 8px 0",
          }}
        >
          Live Train Running Status
        </h1>

        {/* Subtitle */}
        <p
          style={{
            fontSize: 14,
            color: "rgba(255, 255, 255, 0.7)",
            margin: "0 0 24px 0",
          }}
        >
          Check your train's journey progress, station timings and running updates.
        </p>

        {/* Search Form */}
        <TrainTrackingSearch
          trainNumber={trainNumber}
          date={date}
          onSearch={onSearch}
          searching={searching}
        />
      </div>
    </div>
  );
}
