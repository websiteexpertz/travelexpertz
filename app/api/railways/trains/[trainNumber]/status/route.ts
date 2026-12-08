import { NextRequest, NextResponse } from "next/server";
import { RAILWAY_LINKS } from "@/lib/railways/railway-links";
import { getTrainLiveStatus, isRailwayApiConfigured } from "@/lib/railways/railway-api";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * GET /api/railways/trains/[trainNumber]/status?date=YYYY-MM-DD
 * Live running status via the configured free provider.
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ trainNumber: string }> }
) {
  const { trainNumber } = await params;
  const date = request.nextUrl.searchParams.get("date") ?? undefined;

  if (!isRailwayApiConfigured()) {
    return NextResponse.json(
      {
        ok: false,
        providerConfigured: false,
        ntesUrl: RAILWAY_LINKS.ntes,
        error: {
          code: "RAILWAY_API_NOT_CONFIGURED",
          message: "Live train tracking is not configured on this environment.",
        },
      },
      { status: 503 }
    );
  }

  const res = await getTrainLiveStatus(trainNumber, date, request.nextUrl.searchParams.get("refresh") === "1");
  if (!res.ok) {
    const status =
      res.error?.code === "INVALID_DATE" || res.error?.code === "JOURNEY_DATE_UNSUPPORTED"
        ? 400
        : res.error?.code === "TRAIN_NOT_FOUND" || res.error?.code === "INVALID_TRAIN_NUMBER"
        ? 404
        : res.error?.retryable
          ? 503
          : 502;
    return NextResponse.json(
      { ok: false, providerConfigured: true, error: res.error, ntesUrl: RAILWAY_LINKS.ntes },
      { status }
    );
  }
  return NextResponse.json({
    ok: true,
    providerConfigured: true,
    data: res.data,
    freshness: res.freshness,
    fetchedAt: res.data?.fetchedAt,
  });
}
