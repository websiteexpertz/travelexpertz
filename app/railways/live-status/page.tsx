import { Suspense } from "react";
import type { Metadata } from "next";
import Header from "@/app/components/Header";
import LiveTrainStatusPage from "@/components/railways/tracking/LiveTrainStatusPage";

/**
 * /railways/live-status — Dedicated Live Train Tracking Page
 *
 * Full-width professional railway tracking page with:
 * - Navy hero section with train search
 * - Train information card with 4-column status summary
 * - Horizontal journey progress indicator
 * - Complete station-wise running status table
 * - Connected vertical railway timeline
 */
export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<Record<string, string>>;
}): Promise<Metadata> {
  const sp = await searchParams;
  const trainNumber = sp.trainNumber || "";

  if (trainNumber) {
    return {
      title: `Live Status for Train ${trainNumber} | Yatra Expertz`,
      description: `Track live running status of train ${trainNumber} with real-time journey progress, station timings and updates.`,
      robots: { index: false },
    };
  }

  return {
    title: "Live Train Running Status | Yatra Expertz",
    description: "Track live train running status with real-time journey progress, station timings and running updates.",
    robots: { index: false },
  };
}

export default function RailwayLiveStatusPage() {
  return (
    <>
      <Header solidHeader={true} />
      <Suspense fallback={<div style={{ minHeight: "100vh", background: "#F3F6FA" }} />}>
        <LiveTrainStatusPage />
      </Suspense>
    </>
  );
}
