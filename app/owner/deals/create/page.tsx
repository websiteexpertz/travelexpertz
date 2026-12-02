"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertCircle, ArrowLeft, Loader2 } from "lucide-react";
import DealForm, { type DealFormProperty } from "../components/DealForm";

function CreateDealContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const propertyId = searchParams.get("propertyId") || "";

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");
  const [property, setProperty] = useState<DealFormProperty | null>(null);

  useEffect(() => {
    const loadProperty = async () => {
      setLoading(true);
      setErrorMsg("");
      try {
        const token =
          localStorage.getItem("ownerToken") || localStorage.getItem("token");
        const headers: Record<string, string> = {};
        if (token) headers["Authorization"] = `Bearer ${token}`;

        const res = await fetch("/api/owner/deals", {
          headers,
          credentials: "include",
          cache: "no-store",
        });

        if (res.status === 401) {
          router.push("/owner/auth/login");
          return;
        }

        const data = await res.json();
        if (!res.ok) {
          setErrorMsg(data.error || "Unable to load property details.");
          return;
        }

        const list: DealFormProperty[] = Array.isArray(data.properties)
          ? data.properties
          : [];
        const matched = propertyId
          ? list.find((p) => p._id === propertyId)
          : list[0];

        if (!matched) {
          setErrorMsg(
            "Property not found or does not belong to your account.",
          );
          return;
        }
        setProperty(matched);
      } catch {
        setErrorMsg("Failed to load property details.");
      } finally {
        setLoading(false);
      }
    };

    loadProperty();
  }, [propertyId, router]);

  if (loading) {
    return (
      <div className="py-16 flex flex-col items-center gap-3 text-sm text-[#475569]">
        <Loader2 className="w-6 h-6 animate-spin text-[#0066CC]" />
        <span>Loading property details...</span>
      </div>
    );
  }

  if (errorMsg || !property) {
    return (
      <div className="max-w-xl mx-auto bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
        <div className="flex items-start gap-2.5 text-sm text-[#DC2626]">
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
          <span>{errorMsg || "Property unavailable."}</span>
        </div>
        <Link
          href="/owner/deals"
          className="inline-flex items-center gap-2 text-sm font-semibold text-[#0066CC] hover:underline"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Deals</span>
        </Link>
      </div>
    );
  }

  return <DealForm mode="create" property={property} />;
}

export default function CreateDealPage() {
  return (
    <Suspense
      fallback={
        <div className="py-16 text-center text-sm text-slate-500">
          Loading Create Deal...
        </div>
      }
    >
      <CreateDealContent />
    </Suspense>
  );
}
