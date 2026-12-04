import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import {
  TRAVELLER_NOTIFICATION_REGISTRY,
  TRAVELLER_NOTIFICATION_CATEGORY_METADATA,
  TRAVELLER_NOTIFICATION_TOTAL_EXPECTED,
} from "@/lib/traveller-notifications/registry";
import {
  getTravellerNotificationSender,
  isTravellerNotificationDeliveryEnabled,
  isTravellerNotificationSmtpConfigured,
  isTravellerNotificationTestMode,
} from "@/lib/traveller-notifications/transport";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Authorized health check for the traveller notification registry, delivery
 * gate and shared SMTP transport. Verifies configuration without sending email.
 */
export async function GET(request: NextRequest) {
  const unauthorized = requireAdmin(request);
  if (unauthorized) return unauthorized;

  const definitions = Object.values(TRAVELLER_NOTIFICATION_REGISTRY);
  const totalRegistered = definitions.length;
  const enabled = definitions.filter((d) => d.enabled).length;
  const disabled = definitions.filter((d) => !d.enabled);

  const byCategory = Object.entries(TRAVELLER_NOTIFICATION_CATEGORY_METADATA).map(
    ([category, meta]) => ({
      category,
      label: meta.label,
      expected: meta.expected,
      registered: definitions.filter((d) => d.category === category).length,
    })
  );

  const smtpConfigured = isTravellerNotificationSmtpConfigured();

  let sender: string | null = null;
  let senderError: string | null = null;
  try {
    sender = getTravellerNotificationSender();
  } catch (error) {
    senderError = error instanceof Error ? error.message : "INVALID_SENDER";
  }

  return NextResponse.json(
    {
      success: true,
      smtpConfigured,
      deliveryEnabled: isTravellerNotificationDeliveryEnabled(),
      testMode: isTravellerNotificationTestMode(),
      sender,
      senderError,
      registry: {
        totalExpected: TRAVELLER_NOTIFICATION_TOTAL_EXPECTED,
        totalRegistered,
        enabled,
        disabledCount: disabled.length,
        disabled: disabled.map((d) => ({
          eventType: d.eventType,
          requiredDependencies: d.requiredDependencies,
        })),
        byCategory,
      },
    },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  );
}
