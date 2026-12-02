/* eslint-disable @typescript-eslint/no-explicit-any */
import { ObjectId, type Db } from "mongodb";

export const DESTINATION_EXPERIENCES_COLLECTION = "destinationExperiences";

export type DestinationLevel = "state" | "city";
export type ExperienceCategory =
  | "things_to_do"
  | "cafes_restaurants"
  | "attractions"
  | "shopping";
export type ExperienceStatus = "draft" | "published";

export const EXPERIENCE_CATEGORIES: ExperienceCategory[] = [
  "things_to_do",
  "cafes_restaurants",
  "attractions",
  "shopping",
];

export interface DestinationCountryItem {
  id: string;
  name: string;
}

export interface DestinationStateItem {
  id: string;
  name: string;
  countryName: string;
}

export interface DestinationCityItem {
  id: string;
  name: string;
  stateId: string;
  stateName: string;
  countryName: string;
}

export interface DestinationExperienceDoc {
  _id: ObjectId;
  destinationLevel: DestinationLevel;
  countryName: string;
  stateId: string;
  stateName: string;
  cityId: string | null;
  cityName: string | null;
  category: ExperienceCategory;
  title: string;
  slug: string;
  coverImage: string;
  galleryImages: string[];
  shortDescription: string;
  detailedDescription: string;
  address: string;
  googleMapsUrl: string;
  categoryDetails: Record<string, string>;
  displayOrder: number;
  isFeatured: boolean;
  status: ExperienceStatus;
  createdBy: string;
  updatedBy?: string;
  createdAt: Date;
  updatedAt: Date;
  publishedAt?: Date | null;
}

let indexesEnsured = false;

export async function ensureDestinationExperienceIndexes(db: Db): Promise<void> {
  if (indexesEnsured) return;
  try {
    const col = db.collection(DESTINATION_EXPERIENCES_COLLECTION);
    await Promise.all([
      col.createIndex({
        destinationLevel: 1,
        stateId: 1,
        cityId: 1,
        category: 1,
        status: 1,
        isFeatured: -1,
        displayOrder: 1,
      }),
      col.createIndex({ status: 1, destinationLevel: 1, stateName: 1, cityName: 1 }),
    ]);
    indexesEnsured = true;
  } catch (err) {
    console.error("[DestinationExperiences] Index error:", err);
  }
}

export function slugifyTitle(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 80);
}

export function sanitizeText(value: unknown, maxLen = 500): string {
  if (typeof value !== "string") return "";
  return value.replace(/[<>]/g, "").trim().slice(0, maxLen);
}

export function sanitizeSafeUrl(value: unknown): string {
  if (typeof value !== "string") return "";
  const trimmed = value.trim();
  if (!trimmed) return "";
  if (trimmed.startsWith("/api/files/") || trimmed.startsWith("/")) return trimmed;
  try {
    const u = new URL(trimmed);
    if (u.protocol === "http:" || u.protocol === "https:") return trimmed;
  } catch {
    // Invalid URL
  }
  return "";
}

/**
 * Loads canonical countries, states, and cities from existing MongoDB collections
 * (`hotel_destination_states` and `hotel_destinations`).
 */
export async function listDestinationHierarchy(db: Db): Promise<{
  countries: DestinationCountryItem[];
  states: DestinationStateItem[];
  cities: DestinationCityItem[];
}> {
  const [stateDocs, destDocs] = await Promise.all([
    db.collection("hotel_destination_states").find({}).sort({ stateName: 1, cityName: 1, _id: 1 }).toArray(),
    db.collection("hotel_destinations").find({}).sort({ stateName: 1, cityName: 1, _id: 1 }).toArray(),
  ]);

  const countrySet = new Set<string>(["India"]);
  const stateByNorm = new Map<string, DestinationStateItem>();
  const stateHasCanonicalRow = new Set<string>();

  for (const s of stateDocs) {
    const name = String(s.stateName || "").trim();
    if (!name) continue;
    const countryName = String(s.country || "India").trim() || "India";
    countrySet.add(countryName);
    const key = `${countryName.toLowerCase()}::${name.toLowerCase()}`;
    const isCanonicalStateRow = !String(s.cityName || "").trim();
    if (!stateByNorm.has(key) || (isCanonicalStateRow && !stateHasCanonicalRow.has(key))) {
      stateByNorm.set(key, {
        id: String(s._id),
        name,
        countryName,
      });
      if (isCanonicalStateRow) {
        stateHasCanonicalRow.add(key);
      }
    }
  }

  const cities: DestinationCityItem[] = [];
  const cityKeySet = new Set<string>();

  for (const d of destDocs) {
    const sName = String(d.stateName || "").trim();
    const cName = String(d.cityName || "").trim();
    const countryName = String(d.country || "India").trim() || "India";
    countrySet.add(countryName);

    if (sName) {
      const sKey = `${countryName.toLowerCase()}::${sName.toLowerCase()}`;
      if (!stateByNorm.has(sKey)) {
        stateByNorm.set(sKey, {
          id: `state:${sName.toLowerCase()}`,
          name: sName,
          countryName,
        });
      }
      const stateRef = stateByNorm.get(sKey)!;

      if (cName) {
        const cKey = `${stateRef.id}::${cName.toLowerCase()}`;
        if (!cityKeySet.has(cKey)) {
          cityKeySet.add(cKey);
          cities.push({
            id: String(d._id),
            name: cName,
            stateId: stateRef.id,
            stateName: stateRef.name,
            countryName,
          });
        }
      }
    }
  }

  const countries = Array.from(countrySet)
    .sort((a, b) => a.localeCompare(b))
    .map((name) => ({ id: name, name }));
  const states = Array.from(stateByNorm.values()).sort((a, b) =>
    a.name.localeCompare(b.name),
  );
  cities.sort((a, b) => a.name.localeCompare(b.name));

  return { countries, states, cities };
}

/**
 * Validates and resolves canonical destination association using IDs.
 */
export async function validateDestinationSelection(
  db: Db,
  params: {
    destinationLevel: unknown;
    countryName: unknown;
    stateId: unknown;
    cityId?: unknown;
  },
): Promise<
  | {
      ok: true;
      destinationLevel: DestinationLevel;
      countryName: string;
      stateId: string;
      stateName: string;
      cityId: string | null;
      cityName: string | null;
    }
  | { ok: false; error: string }
> {
  const level: DestinationLevel =
    params.destinationLevel === "city" ? "city" : "state";
  const countryInput = sanitizeText(params.countryName, 100);
  const stateIdInput = String(params.stateId || "").trim();
  const cityIdInput = params.cityId ? String(params.cityId).trim() : "";

  const { countries, states, cities } = await listDestinationHierarchy(db);
  const matchedCountry = countries.find(
    (c) => c.name.toLowerCase() === countryInput.toLowerCase(),
  );
  if (!matchedCountry) {
    return { ok: false, error: "Valid country selection is required." };
  }

  const matchedState = states.find(
    (s) =>
      s.id === stateIdInput &&
      s.countryName.toLowerCase() === matchedCountry.name.toLowerCase(),
  );
  if (!matchedState) {
    return {
      ok: false,
      error: "Selected state does not exist or does not belong to the selected country.",
    };
  }

  if (level === "state") {
    return {
      ok: true,
      destinationLevel: "state",
      countryName: matchedCountry.name,
      stateId: matchedState.id,
      stateName: matchedState.name,
      cityId: null,
      cityName: null,
    };
  }

  if (!cityIdInput) {
    return { ok: false, error: "City selection is required for city-level content." };
  }

  const matchedCity = cities.find(
    (c) => c.id === cityIdInput && c.stateId === matchedState.id,
  );
  if (!matchedCity) {
    return {
      ok: false,
      error: "Selected city does not exist or does not belong to the selected state.",
    };
  }

  return {
    ok: true,
    destinationLevel: "city",
    countryName: matchedCountry.name,
    stateId: matchedState.id,
    stateName: matchedState.name,
    cityId: matchedCity.id,
    cityName: matchedCity.name,
  };
}

/**
 * Extracts and validates only category-relevant details.
 */
export function sanitizeCategoryDetails(
  category: ExperienceCategory,
  rawDetails: unknown,
): Record<string, string> {
  const src =
    rawDetails && typeof rawDetails === "object"
      ? (rawDetails as Record<string, unknown>)
      : {};

  if (category === "things_to_do") {
    return {
      duration: sanitizeText(src.duration, 120),
      bestTimeToVisit: sanitizeText(src.bestTimeToVisit, 120),
      approximateCost: sanitizeText(src.approximateCost, 80),
      activityType: sanitizeText(src.activityType, 120),
    };
  }

  if (category === "cafes_restaurants") {
    return {
      cuisine: sanitizeText(src.cuisine, 120),
      costForTwo: sanitizeText(src.costForTwo, 80),
      openingHours: sanitizeText(src.openingHours, 120),
      foodSpeciality: sanitizeText(src.foodSpeciality, 160),
    };
  }

  if (category === "attractions") {
    return {
      openingHours: sanitizeText(src.openingHours, 120),
      entryFee: sanitizeText(src.entryFee, 80),
      visitDuration: sanitizeText(src.visitDuration, 120),
      bestTimeToVisit: sanitizeText(src.bestTimeToVisit, 120),
    };
  }

  // shopping
  return {
    famousFor: sanitizeText(src.famousFor, 160),
    marketTimings: sanitizeText(src.marketTimings, 120),
    priceRange: sanitizeText(src.priceRange, 80),
    shoppingCategory: sanitizeText(src.shoppingCategory, 120),
  };
}

export async function revalidateExploreCaches(): Promise<void> {
  try {
    const { revalidatePath } = await import("next/cache");
    revalidatePath("/hotels/search");
    revalidatePath("/homestays/search");
    revalidatePath("/destinations");
  } catch {
    // Ignore outside Next.js request context
  }
}

/**
 * Resolves a public location search string (e.g., "Mathura, Uttar Pradesh, India" or "Uttarakhand, India")
 * strictly to either a city or a state without fuzzy cross-contamination.
 */
export async function resolvePublicLocationDestination(
  db: Db,
  locationText: string,
): Promise<
  | { destinationLevel: "city"; stateId: string; stateName: string; cityId: string; cityName: string; label: string }
  | { destinationLevel: "state"; stateId: string; stateName: string; cityId: null; cityName: null; label: string }
  | null
> {
  const raw = locationText.trim();
  if (!raw) return null;

  const { states, cities } = await listDestinationHierarchy(db);
  const parts = raw
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);

  const primary = parts[0]?.toLowerCase() || "";
  const secondary = parts[1]?.toLowerCase() || "";

  // 1. Check exact city match (disambiguating with state if provided)
  if (primary) {
    const cityMatches = cities.filter((c) => c.name.toLowerCase() === primary);
    if (cityMatches.length === 1) {
      const c = cityMatches[0];
      return {
        destinationLevel: "city",
        stateId: c.stateId,
        stateName: c.stateName,
        cityId: c.id,
        cityName: c.name,
        label: `${c.name}, ${c.stateName}, ${c.countryName}`,
      };
    }
    if (cityMatches.length > 1 && secondary) {
      const disambiguated = cityMatches.find(
        (c) => c.stateName.toLowerCase() === secondary,
      );
      if (disambiguated) {
        return {
          destinationLevel: "city",
          stateId: disambiguated.stateId,
          stateName: disambiguated.stateName,
          cityId: disambiguated.id,
          cityName: disambiguated.name,
          label: `${disambiguated.name}, ${disambiguated.stateName}, ${disambiguated.countryName}`,
        };
      }
    }
  }

  // 2. Check exact state match
  const stateMatch = states.find(
    (s) =>
      s.name.toLowerCase() === primary ||
      (secondary && s.name.toLowerCase() === secondary && !cities.some((c) => c.name.toLowerCase() === primary)),
  );
  if (stateMatch) {
    return {
      destinationLevel: "state",
      stateId: stateMatch.id,
      stateName: stateMatch.name,
      cityId: null,
      cityName: null,
      label: `${stateMatch.name}, ${stateMatch.countryName}`,
    };
  }

  return null;
}
