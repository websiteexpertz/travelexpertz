import { NextRequest, NextResponse } from "next/server";
import { searchTrainsBetweenStations } from "@/lib/railways/route-search";
import { stationCode } from "@/lib/railways/station-codes";
import { isJourneyDate } from "@/lib/railways/station-running-status";
import { getDatasetCapabilities } from "@/lib/railways/dataset-version";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * GET /api/railways/search
 *
 * Query params:
 *   srcStn    - source station code (required)
 *   destStn   - destination station code (required)
 *   date      - journey date YYYYMMDD (required, must be today or future in IST)
 *   classCode - travel class filter (optional, "" = all)
 *   quota     - booking quota (optional, informational only)
 *   page      - page number (optional, default 1)
 *   limit     - page size (optional, default 20, max 50)
 *
 * Data sources (in priority order):
 *   1. MongoDB railway_trains + railway_schedules (when dataset is active)
 *   2. Service unavailable with IRCTC redirect
 */
export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams;

  const srcStn   = (sp.get("srcStn") || sp.get("from") || "").trim().toUpperCase();
  const destStn  = (sp.get("destStn") || sp.get("to")  || "").trim().toUpperCase();
  const dateParam = (sp.get("date") || "").trim();
  const classCode = (sp.get("classCode") || "").trim().toUpperCase();
  const quota     = (sp.get("quota") || "GN").trim().toUpperCase();
  const page      = Math.max(1, parseInt(sp.get("page") || "1", 10));
  const limit     = Math.min(50, Math.max(1, parseInt(sp.get("limit") || "20", 10)));

  // --- Input validation ---
  if (!srcStn || !destStn) {
    return NextResponse.json(
      { ok: false, error: { code: "MISSING_STATIONS", message: "srcStn and destStn are required." } },
      { status: 400 }
    );
  }
  if (!/^[A-Z0-9]{2,8}$/.test(srcStn)) {
    return NextResponse.json(
      { ok: false, error: { code: "INVALID_SRC_STN", message: `Invalid source station code: ${srcStn}` } },
      { status: 400 }
    );
  }
  if (!/^[A-Z0-9]{2,8}$/.test(destStn)) {
    return NextResponse.json(
      { ok: false, error: { code: "INVALID_DEST_STN", message: `Invalid destination station code: ${destStn}` } },
      { status: 400 }
    );
  }
  if (stationCode(srcStn) === stationCode(destStn)) {
    return NextResponse.json(
      { ok: false, error: { code: "SAME_STATION", message: "Source and destination cannot be the same station." } },
      { status: 400 }
    );
  }

  const todayIST = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", dateStyle: "short" }).format(new Date());
  const boardingDateISO = /^\d{8}$/.test(dateParam)
    ? `${dateParam.slice(0, 4)}-${dateParam.slice(4, 6)}-${dateParam.slice(6)}`
    : dateParam || todayIST;
  if (!isJourneyDate(boardingDateISO) || boardingDateISO < todayIST) {
    return NextResponse.json(
      { ok: false, error: { code: "INVALID_DATE", message: "Choose a valid boarding date from today onward." } },
      { status: 400 }
    );
  }

  try {
    const [result, capabilities] = await Promise.all([
      searchTrainsBetweenStations({ srcStn, destStn, boardingDateISO, classCode, page, limit }),
      getDatasetCapabilities(),
    ]);

    if (result.error || result.dataSource === "unavailable") {
      return NextResponse.json({
        ok: false,
        error: result.error
          ? { code: result.error, message: "One or both stations are outside the current timetable dataset." }
          : { code: "SEARCH_UNAVAILABLE", message: "Scheduled trains are currently unavailable. Check official railway services." },
        irctcSearchUrl: "https://www.irctc.co.in/nget/train-search",
      }, { status: result.error ? 404 : 503 });
    }

    return NextResponse.json({
      ok: true,
      data: {
        journey: { srcStn: stationCode(srcStn), destStn: stationCode(destStn), date: boardingDateISO, classCode: classCode || null, quota },
        trains: result.trains,
        pagination: { page: result.page, limit: result.limit, total: result.total },
        dataType: "SCHEDULED_TIMETABLE",
        dataSource: result.dataSource,
        datasetVersion: result.datasetVersion ?? capabilities.dataVersion,
        sourceUpdatedAt: capabilities.sourceUpdatedAt,
        capabilities: {
          scheduledSearch: true,
          liveTracking: false,
          liveFare: false,
          liveAvailability: false,
        },
        disclaimer: result.disclaimer,
      },
    });
  } catch (err) {
    console.error("[/api/railways/search]", err);
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "SEARCH_ERROR",
          message: "Train search is temporarily unavailable. Please search on IRCTC.",
        },
        irctcSearchUrl: "https://www.irctc.co.in/nget/train-search",
      },
      { status: 503 }
    );
  }
}
