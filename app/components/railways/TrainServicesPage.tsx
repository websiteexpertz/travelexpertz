"use client";

import { useState } from "react";
import TrainBookingHero from "./TrainBookingHero";
import RailwayInfoSections from "./RailwayInfoSections";
import type { RailwayStation } from "@/lib/railways/railway-types";
import "./railways.css";

type Tab = "book" | "pnr" | "live";

/**
 * Full train services experience for /services?service=train.
 * Journey planning + IRCTC redirection + live tracking + content sections.
 */
export default function TrainServicesPage() {
  const [tab, setTab] = useState<Tab>("book");
  const [routeSeed, setRouteSeed] = useState<{ from: RailwayStation; to: RailwayStation } | null>(null);

  const handleSelectRoute = (from: RailwayStation, to: RailwayStation) => {
    setRouteSeed({ from, to });
    setTab("book");
    // Scroll to booking form after tab switch.
    setTimeout(() => {
      document.querySelector(".rw-booking-card")?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    }, 60);
  };

  return (
    <div className="rw-page">
      <TrainBookingHero activeTab={tab} onTabChange={setTab} routeSeed={routeSeed} />
      <RailwayInfoSections onSelectRoute={handleSelectRoute} />
    </div>
  );
}
