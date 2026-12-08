import { NextResponse } from "next/server";
import { getDatasetCapabilities, hasVerifiedRailwayClasses } from "@/lib/railways/dataset-version";
import { getRailwayProviderCapabilities, isRailwayApiConfigured } from "@/lib/railways/railway-api";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * GET /api/railways/capabilities
 * Returns what railway features are currently operational.
 */
export async function GET() {
  const [dataset, hasClasses] = await Promise.all([getDatasetCapabilities(), hasVerifiedRailwayClasses()]);
  const provider = getRailwayProviderCapabilities();
  return NextResponse.json({
    dataset,
    stationSearch: { enabled: dataset.stationSearchEnabled },
    trainSearch: { enabled: dataset.trainSearchEnabled },
    routeSearch: { enabled: dataset.routeSearchEnabled },
    timetable: { enabled: dataset.scheduleEnabled, sourceUpdatedAt: dataset.sourceUpdatedAt },
    verifiedClasses: { enabled: hasClasses },
    liveTracking: {
      enabled: provider.liveTracking,
      provider: isRailwayApiConfigured() ? "railway-engine" : null,
      verification: "per-journey",
    },
    stationDelays: { enabled: provider.stationDelays, verification: "per-journey" },
    platforms: { enabled: provider.platforms, verification: "per-journey", source: "provider-reported" },
    actualTimings: { enabled: provider.actualTimings, verification: "per-journey" },
    fare: { enabled: false, note: "Check on IRCTC" },
    availability: { enabled: false, note: "Check on IRCTC" },
  });
}
