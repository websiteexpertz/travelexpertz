/**
 * Owner Email Notification System — notification preferences & frequency control.
 *
 * All 82 notifications remain in the approved registry. Owners may only opt out
 * of optional reminders, reports and promotional announcements; mandatory
 * security and legally required communications cannot be disabled.
 */
import { Collection, Db } from "mongodb";
import { getDb } from "@/lib/db";
import { OWNER_NOTIFICATION_PREFERENCES_COLLECTION } from "./persistence";
import { getOwnerNotificationDefinition } from "./registry";
import type { OwnerNotificationDefinition, PreferenceClass } from "./types";

export interface OwnerNotificationPreferenceDoc {
  ownerId: string;
  email: string;
  /** Event types the owner explicitly opted out of (optional classes only). */
  optedOutEventTypes: string[];
  /** Whether optional promotional communication is allowed at all. */
  promotionalOptIn: boolean;
  unsubscribedAt?: Date | null;
  updatedAt: Date;
}

/** Classes an owner is never allowed to disable. */
export const NON_OPTIONAL_CLASSES: PreferenceClass[] = [
  "MANDATORY",
  "ESSENTIAL_TRANSACTIONAL",
];

export function isPreferenceOptional(preferenceClass: PreferenceClass): boolean {
  return !NON_OPTIONAL_CLASSES.includes(preferenceClass);
}

async function preferencesCollection(db?: Db): Promise<Collection<OwnerNotificationPreferenceDoc>> {
  return (db || (await getDb())).collection<OwnerNotificationPreferenceDoc>(
    OWNER_NOTIFICATION_PREFERENCES_COLLECTION
  );
}

export async function getOwnerNotificationPreferences(
  ownerId: string
): Promise<OwnerNotificationPreferenceDoc | null> {
  const collection = await preferencesCollection();
  return collection.findOne({ ownerId });
}

export async function upsertOwnerNotificationPreferences(
  ownerId: string,
  email: string,
  update: Partial<Pick<OwnerNotificationPreferenceDoc, "optedOutEventTypes" | "promotionalOptIn">>
): Promise<OwnerNotificationPreferenceDoc> {
  const collection = await preferencesCollection();
  const optedOut = (update.optedOutEventTypes || []).filter((eventType) => {
    const definition = getOwnerNotificationDefinition(eventType);
    // Silently ignore attempts to opt out of non-optional communications.
    return definition ? isPreferenceOptional(definition.preferenceClass) : false;
  });

  const doc = await collection.findOneAndUpdate(
    { ownerId },
    {
      $set: {
        ownerId,
        email,
        optedOutEventTypes: optedOut,
        promotionalOptIn: update.promotionalOptIn ?? false,
        updatedAt: new Date(),
      },
      $setOnInsert: { unsubscribedAt: null },
    },
    { upsert: true, returnDocument: "after" }
  );
  return doc as OwnerNotificationPreferenceDoc;
}

export interface PreferenceDecision {
  allowed: boolean;
  reason?: string;
}

/**
 * Decides whether a notification may be delivered for the given owner.
 * Mandatory / essential transactional emails are always allowed.
 */
export async function checkNotificationAllowed(
  definition: OwnerNotificationDefinition,
  ownerId: string
): Promise<PreferenceDecision> {
  if (!isPreferenceOptional(definition.preferenceClass)) {
    return { allowed: true };
  }

  const prefs = await getOwnerNotificationPreferences(ownerId);
  if (!prefs) return { allowed: true };

  if (definition.preferenceClass === "OPTIONAL_PROMOTIONAL" && !prefs.promotionalOptIn) {
    return { allowed: false, reason: "PROMOTIONAL_OPT_IN_REQUIRED" };
  }

  if (prefs.optedOutEventTypes?.includes(definition.eventType)) {
    return { allowed: false, reason: "OWNER_OPTED_OUT" };
  }

  return { allowed: true };
}

/** Preference categories exposed to the owner-facing preferences API. */
export function describePreferencePolicy(eventType: string): {
  preferenceClass: PreferenceClass;
  optional: boolean;
} | null {
  const definition = getOwnerNotificationDefinition(eventType);
  if (!definition) return null;
  return {
    preferenceClass: definition.preferenceClass,
    optional: isPreferenceOptional(definition.preferenceClass),
  };
}
