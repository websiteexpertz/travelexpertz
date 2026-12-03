import { timingSafeEqual } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { ensureOwnerNotificationIndexes, purgeExpiredOwnerNotifications } from "@/lib/owner-notifications/persistence";
import { runOwnerNotificationWorker } from "@/lib/owner-notifications/delivery-worker";
import { runOwnerNotificationScheduler } from "@/lib/owner-notifications/scheduler";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const runtime = "nodejs";
export const maxDuration = 60;

function isAuthorized(request: NextRequest): boolean {
  const secret = process.env.OWNER_NOTIFICATION_CRON_SECRET;
  const authorization = request.headers.get("authorization");
  const match = authorization?.match(/^Bearer ([^\s]+)$/i);
  if (!secret || !match) return false;
  const supplied = Buffer.from(match[1], "utf8");
  const expected = Buffer.from(secret, "utf8");
  return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}

async function handle(request: NextRequest) {
  if (!process.env.OWNER_NOTIFICATION_CRON_SECRET) {
    return NextResponse.json(
      { error: "Owner notification cron authentication is not configured" },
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

    await ensureOwnerNotificationIndexes();
    const scheduler = await runOwnerNotificationScheduler(batchSize);
    const worker = await runOwnerNotificationWorker(batchSize);

    return NextResponse.json(
      {
        success: true,
        deliveryEnabled: worker.enabled,
        scheduler,
        worker,
        timestamp: new Date().toISOString(),
      },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    return NextResponse.json(
      { success: false, error: "Owner notification processing failed" },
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

/** Manual maintenance: purge records past the approved retention window. */
export async function DELETE(request: NextRequest) {
  if (!isAuthorized(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const purged = await purgeExpiredOwnerNotifications();
  return NextResponse.json({ success: true, purged }, { status: 200 });
}
