"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AlertCircle, ArrowLeft, Loader2 } from "lucide-react";
import ExperienceForm, {
  type ExperienceCategory,
  type ExperienceFormDestination,
} from "../components/ExperienceForm";

function CreateExperienceContent() {
  const searchParams = useSearchParams();
  const level = searchParams.get("level") === "city" ? "city" : "state";
  const country = searchParams.get("country") || "";
  const stateId = searchParams.get("stateId") || "";
  const cityId = searchParams.get("cityId") || "";
  const category =
    (searchParams.get("category") as ExperienceCategory) || "things_to_do";

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");
  const [destination, setDestination] = useState<ExperienceFormDestination | null>(
    null,
  );

  useEffect(() => {
    const loadDestination = async () => {
      setLoading(true);
      setErrorMsg("");
      try {
        const res = await fetch(
          "/api/admin/destination-experiences?includeHierarchy=1",
          { credentials: "include", cache: "no-store" },
        );
        const data = await res.json();
        if (!res.ok) {
          setErrorMsg(data.error || "Failed to load destinations.");
          return;
        }
        const h = data.hierarchy || { countries: [], states: [], cities: [] };
        const matchedState =
          (h.states || []).find((s: any) => s.id === stateId) ||
          (h.states || [])[0];

        if (!matchedState) {
          setErrorMsg("No valid state found. Please create a state first.");
          return;
        }

        if (level === "city") {
          const matchedCity = (h.cities || []).find(
            (c: any) => c.id === cityId && c.stateId === matchedState.id,
          );
          if (!matchedCity) {
            setErrorMsg(
              "Invalid city selection. Please return and select a valid city.",
            );
            return;
          }
          setDestination({
            destinationLevel: "city",
            countryName: country || matchedState.countryName,
            stateId: matchedState.id,
            stateName: matchedState.name,
            cityId: matchedCity.id,
            cityName: matchedCity.name,
          });
        } else {
          setDestination({
            destinationLevel: "state",
            countryName: country || matchedState.countryName,
            stateId: matchedState.id,
            stateName: matchedState.name,
            cityId: null,
            cityName: null,
          });
        }
      } catch {
        setErrorMsg("Network error while loading destination.");
      } finally {
        setLoading(false);
      }
    };
    loadDestination();
  }, [level, country, stateId, cityId]);

  if (loading) {
    return (
      <div className="py-16 flex flex-col items-center gap-3 text-sm text-[#475569]">
        <Loader2 className="w-6 h-6 animate-spin text-[#0066CC]" />
        <span>Loading destination form...</span>
      </div>
    );
  }

  if (errorMsg || !destination) {
    return (
      <div className="max-w-xl mx-auto bg-white rounded-2xl border border-[#E2E8F0] p-6 space-y-4">
        <div className="flex items-start gap-2.5 text-sm text-[#DC2626]">
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
          <span>{errorMsg || "Destination not found."}</span>
        </div>
        <Link
          href="/admin/destinations/explore"
          className="inline-flex items-center gap-2 text-sm font-semibold text-[#0066CC]"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Explore Destinations</span>
        </Link>
      </div>
    );
  }

  return (
    <ExperienceForm
      mode="create"
      destination={destination}
      initialCategory={category}
    />
  );
}

export default function CreateDestinationExperiencePage() {
  return (
    <Suspense
      fallback={
        <div className="py-16 text-center text-sm text-[#64748B]">
          Loading Create Form...
        </div>
      }
    >
      <CreateExperienceContent />
    </Suspense>
  );
}
