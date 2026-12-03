import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import {
  OWNER_NOTIFICATION_REGISTRY,
  isOwnerNotificationEvent,
} from "@/lib/owner-notifications/registry";
import { previewAllNotifications, previewNotification } from "@/lib/owner-notifications/preview";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Local template preview for all 82 notifications. Performs no SMTP delivery and
 * uses representative sample data only. Restricted to authorized admins.
 */
export async function GET(request: NextRequest) {
  const unauthorized = requireAdmin(request);
  if (unauthorized) return unauthorized;

  const { searchParams } = new URL(request.url);
  const event = searchParams.get("event");

  if (event) {
    if (!isOwnerNotificationEvent(event)) {
      return NextResponse.json({ error: "Unknown event type" }, { status: 404 });
    }
    return NextResponse.json(
      { success: true, preview: previewNotification(event) },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  }

  const previews = previewAllNotifications().map((preview) => ({
    eventType: preview.eventType,
    category: preview.category,
    enabled: preview.enabled,
    subject: preview.subject,
  }));

  return NextResponse.json(
    { success: true, total: Object.keys(OWNER_NOTIFICATION_REGISTRY).length, previews },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  );
}
