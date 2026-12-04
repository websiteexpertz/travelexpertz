import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { requireAdmin } from "@/lib/admin-auth";
import { maskEmail } from "@/lib/traveller-notifications/escaping";
import {
  TRAVELLER_NOTIFICATION_DELIVERIES_COLLECTION,
  TRAVELLER_NOTIFICATIONS_COLLECTION,
  getDuplicatePreventedCount,
} from "@/lib/traveller-notifications/persistence";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const VALID_STATUSES = [
  "QUEUED",
  "SCHEDULED",
  "PROCESSING",
  "SMTP_ACCEPTED",
  "RETRY_SCHEDULED",
  "PERMANENTLY_FAILED",
  "SUPPRESSED",
  "BOUNCED",
  "DELIVERED",
  "DELIVERY_UNCERTAIN",
];

/**
 * Authorized administrative monitoring for the traveller notification system.
 * Read-only; sensitive recipient data is masked. Access is restricted to
 * authorized admin roles (requireAdmin).
 */
export async function GET(request: NextRequest) {
  const unauthorized = requireAdmin(request);
  if (unauthorized) return unauthorized;

  const { searchParams } = new URL(request.url);
  const category = searchParams.get("category");
  const status = searchParams.get("status");
  const search = searchParams.get("search");
  const limit = Math.min(Number(searchParams.get("limit")) || 50, 200);

  const db = await getDb();
  const notifications = db.collection(TRAVELLER_NOTIFICATIONS_COLLECTION);
  const deliveries = db.collection(TRAVELLER_NOTIFICATION_DELIVERIES_COLLECTION);

  const filter: Record<string, unknown> = {};
  if (category) filter.category = category;
  if (status && VALID_STATUSES.includes(status)) filter.status = status;
  if (search) {
    const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    filter.$or = [
      { eventType: { $regex: escaped, $options: "i" } },
      { travellerEmail: { $regex: escaped, $options: "i" } },
      { subject: { $regex: escaped, $options: "i" } },
    ];
  }

  const statusAgg = await notifications
    .aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }])
    .toArray();

  const byStatus: Record<string, number> = {};
  let totalEvents = 0;
  for (const row of statusAgg) {
    byStatus[String(row._id)] = row.count as number;
    totalEvents += row.count as number;
  }

  const retryAgg = await deliveries
    .aggregate([
      { $match: { attemptCount: { $gt: 1 } } },
      { $group: { _id: null, attempts: { $sum: "$attemptCount" } } },
    ])
    .toArray();

  const rows = await notifications
    .find(filter)
    .sort({ createdAt: -1 })
    .limit(limit)
    .project({
      eventType: 1,
      category: 1,
      status: 1,
      statusReason: 1,
      travellerId: 1,
      travellerEmail: 1,
      subject: 1,
      scheduledAt: 1,
      createdAt: 1,
      bookingId: 1,
      paymentId: 1,
    })
    .toArray();

  return NextResponse.json(
    {
      success: true,
      summary: {
        totalEvents,
        queued: byStatus.QUEUED || 0,
        scheduled: byStatus.SCHEDULED || 0,
        processing: byStatus.PROCESSING || 0,
        smtpAccepted: byStatus.SMTP_ACCEPTED || 0,
        delivered: byStatus.DELIVERED || 0,
        failed: byStatus.PERMANENTLY_FAILED || 0,
        retryScheduled: byStatus.RETRY_SCHEDULED || 0,
        suppressed: byStatus.SUPPRESSED || 0,
        uncertain: byStatus.DELIVERY_UNCERTAIN || 0,
        bounced: byStatus.BOUNCED || 0,
        retryAttempts: (retryAgg[0]?.attempts as number) || 0,
        duplicatesPrevented: await getDuplicatePreventedCount(),
      },
      notifications: rows.map((row) => ({
        id: (row._id as { toString(): string }).toString(),
        eventType: row.eventType,
        category: row.category,
        status: row.status,
        statusReason: row.statusReason || null,
        travellerId: row.travellerId || null,
        travellerEmail: maskEmail(row.travellerEmail as string),
        subject: row.subject,
        bookingId: row.bookingId || null,
        paymentId: row.paymentId || null,
        scheduledAt: row.scheduledAt || null,
        createdAt: row.createdAt,
      })),
    },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  );
}
