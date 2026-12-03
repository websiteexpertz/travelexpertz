import { NextRequest, NextResponse } from "next/server";
import { verifyAndReconcileOwner } from "@/lib/owner-auth";
import {
  getOwnerNotificationPreferences,
  isPreferenceOptional,
  upsertOwnerNotificationPreferences,
} from "@/lib/owner-notifications/preferences";
import { OWNER_NOTIFICATION_REGISTRY } from "@/lib/owner-notifications/registry";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Returns the optional events an owner may manage (mandatory ones excluded). */
function manageableEvents() {
  return Object.values(OWNER_NOTIFICATION_REGISTRY)
    .filter((definition) => isPreferenceOptional(definition.preferenceClass))
    .map((definition) => ({
      eventType: definition.eventType,
      category: definition.category,
      preferenceClass: definition.preferenceClass,
    }));
}

export async function GET(request: NextRequest) {
  const auth = await verifyAndReconcileOwner(request);
  if (!auth.success || !auth.owner) {
    return NextResponse.json({ error: auth.error || "Unauthorized" }, { status: auth.status || 401 });
  }

  const prefs = await getOwnerNotificationPreferences(auth.owner.id);
  return NextResponse.json(
    {
      success: true,
      preferences: {
        optedOutEventTypes: prefs?.optedOutEventTypes || [],
        promotionalOptIn: prefs?.promotionalOptIn || false,
      },
      manageableEvents: manageableEvents(),
      notice:
        "Security and essential transactional notifications cannot be disabled.",
    },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  );
}

export async function PUT(request: NextRequest) {
  const auth = await verifyAndReconcileOwner(request);
  if (!auth.success || !auth.owner) {
    return NextResponse.json({ error: auth.error || "Unauthorized" }, { status: auth.status || 401 });
  }

  let body: { optedOutEventTypes?: unknown; promotionalOptIn?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const optedOutEventTypes = Array.isArray(body.optedOutEventTypes)
    ? body.optedOutEventTypes.filter((value): value is string => typeof value === "string")
    : [];

  const prefs = await upsertOwnerNotificationPreferences(
    auth.owner.id,
    auth.owner.email,
    {
      optedOutEventTypes,
      promotionalOptIn: body.promotionalOptIn === true,
    }
  );

  return NextResponse.json(
    {
      success: true,
      preferences: {
        optedOutEventTypes: prefs.optedOutEventTypes,
        promotionalOptIn: prefs.promotionalOptIn,
      },
    },
    { status: 200 }
  );
}
