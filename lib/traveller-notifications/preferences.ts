/**
 * Traveller Email Notification System — preference enforcement.
 *
 * Mandatory account-security and essential transactional emails are NEVER
 * blocked by optional marketing preferences (spec §29). Optional reminder and
 * promotional classes respect the traveller's stored preferences and default
 * to opt-out for promotional content.
 */
import { getDb } from "@/lib/db";
import type {
  TravellerNotificationCategory,
  TravellerNotificationDefinition,
} from "./types";

export const TRAVELLER_NOTIFICATION_PREFERENCES_COLLECTION =
  "travellerNotificationPreferences";

export interface TravellerNotificationPreferenceDoc {
  travellerId: string;
  travellerEmail: string;
  /** Explicit opt-in flag for promotional content (default false). */
  promotionalOptIn?: boolean;
  /** Per-category opt-out map (true = traveller has disabled the category). */
  disabledCategories?: Partial<Record<TravellerNotificationCategory, boolean>>;
  updatedAt: Date;
}

export interface PreferenceDecision {
  allowed: boolean;
  reason?: string;
}

export async function checkNotificationAllowed(
  definition: TravellerNotificationDefinition,
  travellerId: string | null
): Promise<PreferenceDecision> {
  // Mandatory security + essential transactional notifications are always sent.
  if (definition.preferenceClass === "MANDATORY") {
    return { allowed: true };
  }
  if (definition.preferenceClass === "ESSENTIAL_TRANSACTIONAL") {
    return { allowed: true };
  }

  const prefs = travellerId
    ? await loadTravellerPreferences(travellerId)
    : null;

  // Optional reminders default to allowed unless explicitly disabled.
  if (definition.preferenceClass === "OPTIONAL_REMINDER") {
    if (prefs?.disabledCategories?.[definition.category]) {
      return { allowed: false, reason: "CATEGORY_DISABLED_BY_TRAVELLER" };
    }
    return { allowed: true };
  }

  // Promotional content requires explicit opt-in consent.
  if (definition.preferenceClass === "OPTIONAL_PROMOTIONAL") {
    if (!prefs?.promotionalOptIn) {
      return { allowed: false, reason: "PROMOTIONAL_CONSENT_REQUIRED" };
    }
    if (prefs.disabledCategories?.[definition.category]) {
      return { allowed: false, reason: "CATEGORY_DISABLED_BY_TRAVELLER" };
    }
    return { allowed: true };
  }

  return { allowed: true };
}

export async function loadTravellerPreferences(
  travellerId: string
): Promise<TravellerNotificationPreferenceDoc | null> {
  const db = await getDb();
  const doc = await db
    .collection<TravellerNotificationPreferenceDoc>(
      TRAVELLER_NOTIFICATION_PREFERENCES_COLLECTION
    )
    .findOne({ travellerId });
  return doc || null;
}
