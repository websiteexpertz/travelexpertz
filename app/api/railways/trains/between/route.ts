import { NextRequest, NextResponse } from "next/server";
import { GET as searchTimetable } from "../../search/route";
import type { TrainSearchResult } from "@/lib/railways/railway-db-types";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Compatibility endpoint for callers using from/to and number/name. */
export async function GET(request: NextRequest) {
  const response = await searchTimetable(request);
  if (!response.ok) return response;

  const { data } = await response.json();
  return NextResponse.json({
    trains: (data.trains as TrainSearchResult[]).map(train => ({
      number: train.trainNumber,
      name: train.trainName,
      fromCode: train.boardingStation.code,
      toCode: train.destinationStation.code,
      classes: train.availableClasses.length ? train.availableClasses.join(", ") : undefined,
    })),
    pagination: data.pagination,
    source: data.dataSource,
    disclaimer: data.disclaimer,
  });
}
