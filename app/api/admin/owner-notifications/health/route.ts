import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { validateRegistryCoverage } from "@/lib/owner-notifications/registry";
import {
  getOwnerNotificationSender,
  isOwnerNotificationDeliveryEnabled,
  isOwnerNotificationSmtpConfigured,
  isOwnerNotificationTestMode,
  verifyOwnerNotificationTransport,
} from "@/lib/owner-notifications/transport";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Authorized health check for the dedicated partner transport and registry.
 * Verifies SMTP authorization without sending any email.
 */
export async function GET(request: NextRequest) {
  const unauthorized = requireAdmin(request);
  if (unauthorized) return unauthorized;

  const coverage = validateRegistryCoverage();
  const smtpConfigured = isOwnerNotificationSmtpConfigured();

  let sender: string | null = null;
  let senderError: string | null = null;
  try {
    sender = smtpConfigured ? getOwnerNotificationSender() : null;
  } catch (error) {
    senderError = error instanceof Error ? error.message : "INVALID_SENDER";
  }

  const verification = smtpConfigured
    ? await verifyOwnerNotificationTransport()
    : { ok: false, error: "SMTP_NOT_CONFIGURED" };

  return NextResponse.json(
    {
      success: true,
      smtpConfigured,
      deliveryEnabled: isOwnerNotificationDeliveryEnabled(),
      testMode: isOwnerNotificationTestMode(),
      sender,
      senderError,
      verification,
      registry: coverage,
    },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  );
}
