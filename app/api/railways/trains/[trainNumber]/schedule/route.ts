import { NextRequest, NextResponse } from "next/server";
import { getStagingVersion } from "@/lib/railways/dataset-version";
import { isJourneyDate } from "@/lib/railways/station-running-status";
import { getTrainScheduleFromDb } from "@/lib/railways/schedule-service";
import { getTrainSchedule, isRailwayApiConfigured } from "@/lib/railways/railway-api";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * GET /api/railways/trains/[trainNumber]/schedule
 *
 * Returns the complete ordered stop list for the given train.
 *
 * Data sources (in priority order):
 *   1. MongoDB railway_schedules collection (when dataset is imported)
 *   2. Railway Engine live API (when RAILWAY_API_KEY is configured)
 *   3. 503 with NTES fallback link
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ trainNumber: string }> }
) {
  const { trainNumber } = await params;
  const num = trainNumber.trim();
  if (!/^\d{4,6}$/.test(num)) {
    return NextResponse.json(
      { ok: false, error: { code: "INVALID_TRAIN_NUMBER", message: "Enter a valid 4–6 digit train number." } },
      { status: 400 }
    );
  }

  const date = request.nextUrl.searchParams.get("date")
    ?? new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", dateStyle: "short" }).format(new Date());
  if (!isJourneyDate(date)) {
    return NextResponse.json({ ok: false, error: { code: "INVALID_DATE", message: "Enter a valid originating date." } }, { status: 400 });
  }
  const dbSchedule = await getTrainScheduleFromDb(num, date);
  if (dbSchedule) {
    const version = await getStagingVersion(dbSchedule.dataVersion);
    const first = dbSchedule.stops[0];
    const last = dbSchedule.stops[dbSchedule.stops.length - 1];
    return NextResponse.json({
      ok: true,
      source: "mongodb",
      data: {
        trainNumber: dbSchedule.trainNumber,
        trainName: dbSchedule.trainName,
        dataVersion: dbSchedule.dataVersion,
        sourceUpdatedAt: version?.sourceUpdatedAt ?? null,
        runningDays: dbSchedule.runningDays,
        availableClasses: dbSchedule.availableClasses,
        classSource: dbSchedule.classSource,
        timetableSource: dbSchedule.timetableSource,
        origin: first
          ? { code: first.stationCode, name: first.stationName }
          : undefined,
        destination: last
          ? { code: last.stationCode, name: last.stationName }
          : undefined,
        stops: dbSchedule.stops.map((s) => ({
          stationCode: s.stationCode,
          stationName: s.stationName,
          sequence: s.sequence,
          scheduledArrival: s.arrivalTime,
          scheduledDeparture: s.departureTime,
          day: s.arrivalDayOffset ?? s.departureDayOffset,
          arrivalDayOffset: s.arrivalDayOffset,
          departureDayOffset: s.departureDayOffset,
          haltMinutes: s.haltMinutes,
          halt: s.haltMinutes != null && s.haltMinutes > 0,
          distanceKm: s.distanceKm,
          eventSource: s.eventSource,
        })),
      },
    });
  }

  // 2. Try Railway Engine API
  if (isRailwayApiConfigured()) {
    const res = await getTrainSchedule(num, date);
    if (res.ok && res.data) {
      return NextResponse.json({ ok: true, source: "railway-engine", data: res.data });
    }
  }

  return NextResponse.json(
    {
      ok: false,
      providerConfigured: false,
      error: { code: "SCHEDULE_UNAVAILABLE", message: "Train schedule not available." },
      ntesUrl: "https://enquiry.indianrail.gov.in/ntes/train-enquiry.html",
    },
    { status: 503 }
  );
}
