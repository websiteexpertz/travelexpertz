"use client";

import Link from "next/link";
import { ArrowRight, Compass, Lock } from "lucide-react";

export type ExploreBackSource =
  | "states"
  | "cities"
  | "edit-state"
  | "edit-city"
  | "state-properties"
  | "city-properties";

export interface ManageExploreDestinationsProps {
  level: "state" | "city";
  destinationId?: string | null;
  destinationName?: string;
  stateId?: string | null;
  stateName?: string;
  cityName?: string;
  countryName?: string;
  from?: ExploreBackSource;
  variant?: "inline" | "card";
  fullWidth?: boolean;
  justSaved?: boolean;
  showCategories?: boolean;
  subtitle?: string;
}

const CATEGORY_LABELS = [
  "Things to Do",
  "Famous Cafés & Restaurants",
  "Famous Attractions",
  "Shopping",
];

export function buildExploreDestinationsHref({
  level,
  destinationId,
  stateId,
  stateName,
  cityName,
  countryName,
  from,
}: Pick<
  ManageExploreDestinationsProps,
  | "level"
  | "destinationId"
  | "stateId"
  | "stateName"
  | "cityName"
  | "countryName"
  | "from"
>): string {
  const params = new URLSearchParams();
  params.set("level", level);

  if (level === "state") {
    if (destinationId) params.set("stateId", destinationId);
    if (stateName) params.set("stateName", stateName);
  } else {
    if (destinationId) params.set("cityId", destinationId);
    if (stateId) params.set("stateId", stateId);
    if (stateName) params.set("stateName", stateName);
    if (cityName) params.set("cityName", cityName);
  }

  if (countryName) params.set("country", countryName);
  if (from) params.set("from", from);

  return `/admin/destinations/explore?${params.toString()}`;
}

export default function ManageExploreDestinations({
  level,
  destinationId,
  destinationName,
  stateId,
  stateName,
  cityName,
  countryName,
  from,
  variant = "inline",
  fullWidth = false,
  justSaved = false,
  showCategories = true,
  subtitle,
}: ManageExploreDestinationsProps) {
  const hasCanonicalId = Boolean(destinationId && destinationId.trim());
  const canNavigate =
    hasCanonicalId ||
    Boolean(
      (level === "state" && stateName?.trim()) ||
        (level === "city" && stateName?.trim() && cityName?.trim()),
    );

  const href = canNavigate
    ? buildExploreDestinationsHref({
        level,
        destinationId: destinationId?.trim() || undefined,
        stateId: stateId?.trim() || undefined,
        stateName: stateName?.trim() || undefined,
        cityName: cityName?.trim() || undefined,
        countryName: countryName?.trim() || undefined,
        from,
      })
    : "#";

  const displayLabel =
    destinationName?.trim() ||
    (level === "city" ? cityName?.trim() : stateName?.trim()) ||
    "this destination";

  if (variant === "card") {
    return (
      <div
        className="rounded-xl border border-[#CBD5E1] bg-white p-5 space-y-4"
        style={{ boxShadow: "0 1px 3px rgba(15, 23, 42, 0.06)" }}
      >
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#EFF6FF] border border-[#BFDBFE] flex items-center justify-center shrink-0">
            <Compass className="w-5 h-5 text-[#0066CC]" />
          </div>
          <div className="min-w-0">
            <h4 className="m-0 text-base font-bold text-[#0F172A]">
              Explore Destinations
            </h4>
            <p className="mt-1 mb-0 text-sm text-[#475569]">
              {!canNavigate
                ? "Save this destination before adding activities, restaurants, attractions or shopping content."
                : justSaved
                  ? "Destination successfully saved. You can now manage its travel experiences."
                  : subtitle || `Manage travel experiences for ${displayLabel}.`}
            </p>
          </div>
        </div>

        {canNavigate && showCategories && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {CATEGORY_LABELS.map((cat) => (
              <div
                key={cat}
                className="px-2.5 py-1.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] text-xs font-medium text-[#334155] truncate"
              >
                ◈ {cat}
              </div>
            ))}
          </div>
        )}

        {canNavigate ? (
          <Link
            href={href}
            className="w-full inline-flex items-center justify-between gap-2 rounded-[10px] bg-[#0066CC] hover:bg-[#0052A3] text-white px-4 py-3 text-sm font-semibold no-underline transition-colors"
          >
            <span className="inline-flex items-center gap-2">
              <Compass className="w-[18px] h-[18px] shrink-0" />
              <span>Manage Explore Destinations</span>
            </span>
            <ArrowRight className="w-[18px] h-[18px] shrink-0" />
          </Link>
        ) : (
          <button
            type="button"
            disabled
            className="w-full inline-flex items-center justify-between gap-2 rounded-[10px] bg-[#F1F5F9] border border-[#CBD5E1] text-[#64748B] px-4 py-3 text-sm font-semibold cursor-not-allowed"
          >
            <span className="inline-flex items-center gap-2">
              <Lock className="w-4 h-4 shrink-0" />
              <span>Manage Explore Destinations — Disabled</span>
            </span>
          </button>
        )}
      </div>
    );
  }

  // Inline button variant (Section 10 design specifications)
  if (!canNavigate) {
    return (
      <button
        type="button"
        disabled
        title="Save this destination first to manage Explore Destinations"
        className={`${
          fullWidth ? "w-full" : "w-full sm:w-auto"
        } inline-flex items-center justify-between gap-2 rounded-[10px] bg-[#F1F5F9] border border-[#CBD5E1] text-[#64748B] px-3.5 py-2.5 text-[14px] font-semibold cursor-not-allowed`}
      >
        <span className="inline-flex items-center gap-2">
          <Lock className="w-[18px] h-[18px] shrink-0" />
          <span>Manage Explore Destinations</span>
        </span>
      </button>
    );
  }

  return (
    <Link
      href={href}
      title={`Add activities, attractions, restaurants and shopping for ${displayLabel}`}
      className={`${
        fullWidth ? "w-full" : "w-full sm:w-auto"
      } inline-flex items-center justify-between gap-2.5 rounded-[10px] bg-[#EFF6FF] hover:bg-[#DBEAFE] border border-[#BFDBFE] text-[#0066CC] px-3.5 py-2.5 text-[14px] font-semibold no-underline transition-colors`}
    >
      <span className="inline-flex items-center gap-2 min-w-0">
        <Compass className="w-[18px] h-[18px] text-[#0066CC] shrink-0" />
        <span className="truncate">Manage Explore Destinations</span>
      </span>
      <ArrowRight className="w-[18px] h-[18px] text-[#0066CC] shrink-0" />
    </Link>
  );
}
