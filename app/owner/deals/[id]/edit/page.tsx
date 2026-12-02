"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, ArrowLeft, Loader2 } from "lucide-react";
import DealForm, {
  type DealFormProperty,
  type InitialDealData,
} from "../../components/DealForm";

export default function EditDealPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");
  const [property, setProperty] = useState<DealFormProperty | null>(null);
  const [deal, setDeal] = useState<InitialDealData | null>(null);

  useEffect(() => {
    const loadDeal = async () => {
      setLoading(true);
      setErrorMsg("");
      try {
        const token =
          localStorage.getItem("ownerToken") || localStorage.getItem("token");
        const headers: Record<string, string> = {};
        if (token) headers["Authorization"] = `Bearer ${token}`;

        const res = await fetch(`/api/owner/deals/${id}`, {
          headers,
          credentials: "include",
          cache: "no-store",
        });

        if (res.status === 401) {
          router.push("/owner/auth/login");
          return;
        }

        const data = await res.json();
        if (!res.ok || !data.deal || !data.property) {
          setErrorMsg(data.error || "Deal not found or access denied.");
          return;
        }

        setDeal(data.deal);
        setProperty(data.property);
      } catch {
        setErrorMsg("Failed to load deal details.");
      } finally {
        setLoading(false);
      }
    };

    loadDeal();
  }, [id, router]);

  if (loading) {
    return (
      <div className="py-16 flex flex-col items-center gap-3 text-sm text-[#475569]">
        <Loader2 className="w-6 h-6 animate-spin text-[#0066CC]" />
        <span>Loading deal details...</span>
      </div>
    );
  }

  if (errorMsg || !property || !deal) {
    return (
      <div className="max-w-xl mx-auto bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
        <div className="flex items-start gap-2.5 text-sm text-[#DC2626]">
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
          <span>{errorMsg || "Deal unavailable."}</span>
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

  return <DealForm mode="edit" property={property} initialDeal={deal} />;
}
