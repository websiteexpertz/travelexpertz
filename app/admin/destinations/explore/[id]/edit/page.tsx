"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import { AlertCircle, ArrowLeft, Loader2 } from "lucide-react";
import ExperienceForm, {
  type InitialExperienceData,
} from "../../components/ExperienceForm";

export default function EditDestinationExperiencePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");
  const [entry, setEntry] = useState<InitialExperienceData | null>(null);

  useEffect(() => {
    const loadEntry = async () => {
      setLoading(true);
      setErrorMsg("");
      try {
        const res = await fetch(`/api/admin/destination-experiences/${id}`, {
          credentials: "include",
          cache: "no-store",
        });
        const data = await res.json();
        if (!res.ok || !data.entry) {
          setErrorMsg(data.error || "Entry not found.");
          return;
        }
        setEntry(data.entry);
      } catch {
        setErrorMsg("Failed to load destination content.");
      } finally {
        setLoading(false);
      }
    };
    loadEntry();
  }, [id]);

  if (loading) {
    return (
      <div className="py-16 flex flex-col items-center gap-3 text-sm text-[#475569]">
        <Loader2 className="w-6 h-6 animate-spin text-[#0066CC]" />
        <span>Loading content entry...</span>
      </div>
    );
  }

  if (errorMsg || !entry) {
    return (
      <div className="max-w-xl mx-auto bg-white rounded-2xl border border-[#E2E8F0] p-6 space-y-4">
        <div className="flex items-start gap-2.5 text-sm text-[#DC2626]">
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
          <span>{errorMsg || "Entry unavailable."}</span>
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
      mode="edit"
      destination={{
        destinationLevel: entry.destinationLevel,
        countryName: entry.countryName,
        stateId: entry.stateId,
        stateName: entry.stateName,
        cityId: entry.cityId,
        cityName: entry.cityName,
      }}
      initialData={entry}
    />
  );
}
