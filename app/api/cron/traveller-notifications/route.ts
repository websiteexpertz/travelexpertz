import { timingSafeEqual } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { ensureTravellerNotificationIndexes } from "@/lib/traveller-notifications/persistence";
import { runTravellerDeliveryCycle } from "@/lib/traveller-notifications/delivery-worker";
import { runTravellerNotificationScheduler } from "@/lib/traveller-notifications/scheduler";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * Accepted bearer secrets, in priority order:
 *   1. TRAVELLER_NOTIFICATION_CRON_SECRET — explicit secret for external schedulers.
 *   2. CRON_SECRET — the platform (Vercel Cron) secret, which Vercel automatically
 *      sends as `Authorization: Bearer <CRON_SECRET>` when invoking a cron route.
 *
 * Accepting the platform CRON_SECRET is required because a custom environment
 * variable does NOT automatically configure Vercel cron authentication. The
 * endpoint remains disabled until at least one secret is configured.
 */
function configuredSecrets(): string[] {
  return [
    process.env.TRAVELLER_NOTIFICATION_CRON_SECRET,
    process.env.CRON_SECRET,
  ].filter((value): value is string => Boolean(value && value.trim()));
}

function isAuthorized(request: NextRequest): boolean {
  const secrets = configuredSecrets();
  const authorization = request.headers.get("authorization");
  const match = authorization?.match(/^Bearer ([^\s]+)$/i);
  if (secrets.length === 0 || !match) return false;
  const supplied = Buffer.from(match[1], "utf8");
  return secrets.some((secret) => {
    const expected = Buffer.from(secret, "utf8");
    return supplied.length === expected.length && timingSafeEqual(supplied, expected);
  });
}

async function handle(request: NextRequest) {
  if (configuredSecrets().length === 0) {
    return NextResponse.json(
      { error: "Traveller notification cron authentication is not configured" },
      { status: 503 }
    );
  }
  if (!isAuthorized(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const requestedBatchSize = Number(new URL(request.url).searchParams.get("batchSize"));
    const batchSize =
      Number.isInteger(requestedBatchSize) && requestedBatchSize > 0
        ? Math.min(requestedBatchSize, 50)
        : 25;

    await ensureTravellerNotificationIndexes();
    const scheduler = await runTravellerNotificationScheduler(batchSize);
    const worker = await runTravellerDeliveryCycle(batchSize);

    return NextResponse.json(
      {
        success: true,
        scheduler,
        worker,
        timestamp: new Date().toISOString(),
      },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    return NextResponse.json(
      { success: false, error: "Traveller notification processing failed" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  return handle(request);
}

export async function GET(request: NextRequest) {
  return handle(request);
}
