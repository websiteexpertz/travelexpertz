"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  Building2,
  CheckCircle2,
  Gift,
  Info,
  Loader2,
  MapPin,
  Percent,
  IndianRupee,
  Save,
  Send,
} from "lucide-react";

export interface DealFormRoom {
  id: string;
  name: string;
  price: number;
  weekdayPrice?: number;
  weekendPrice?: number;
  availability: number;
}

export interface DealFormProperty {
  _id: string;
  referenceId: string;
  name: string;
  type: "hotel" | "homestay";
  propertyType: string;
  location: string;
  image: string;
  status: string;
  active: boolean;
  isEligibleForPublicDeals: boolean;
  rooms: DealFormRoom[];
}

export interface InitialDealData {
  _id: string;
  title: string;
  description?: string;
  roomScope: "all" | "selected";
  applicableRoomIds: string[];
  discountType: "percentage" | "fixed" | "free_night";
  discountValue: number;
  freeNightConfig?: {
    paidNights: number;
    freeNights: number;
    applicationMode: "once" | "repeat";
    minimumEligibleStay: number;
  } | null;
  bookingStartDate: string;
  bookingEndDate: string;
  stayStartDate: string;
  stayEndDate: string;
  minimumNights?: number | null;
  applicableDays: "all" | "weekdays" | "weekends";
  maximumBookings?: number | null;
  additionalTerms?: string;
  publicationStatus?: "draft" | "published" | "paused";
  adminDisabled?: boolean;
}

interface DealFormProps {
  mode: "create" | "edit";
  property: DealFormProperty;
  initialDeal?: InitialDealData | null;
}

const formatInr = (value: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(Math.max(0, Math.round(value)));

function computeNightDiscount(
  price: number,
  discountType: "percentage" | "fixed",
  discountValue: number,
) {
  if (!Number.isFinite(price) || price <= 0 || !Number.isFinite(discountValue) || discountValue <= 0) {
    return { discountedPrice: price, savings: 0 };
  }
  if (discountType === "percentage") {
    const pct = Math.min(Math.max(discountValue, 0), 99.99);
    const savings = Math.round((price * pct) / 100);
    const discountedPrice = Math.max(1, price - savings);
    return { discountedPrice, savings: price - discountedPrice };
  }
  const savings = Math.min(discountValue, Math.max(0, price - 1));
  return { discountedPrice: price - savings, savings };
}

export default function DealForm({ mode, property, initialDeal }: DealFormProps) {
  const router = useRouter();

  const todayStr = useMemo(() => {
    const now = new Date();
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Kolkata",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(now);
    const y = parts.find((p) => p.type === "year")?.value || "2026";
    const m = parts.find((p) => p.type === "month")?.value || "01";
    const d = parts.find((p) => p.type === "day")?.value || "01";
    return `${y}-${m}-${d}`;
  }, []);

  const [title, setTitle] = useState(initialDeal?.title || "");
  const [roomScope, setRoomScope] = useState<"all" | "selected">(
    initialDeal?.roomScope || "all",
  );
  const [selectedRoomIds, setSelectedRoomIds] = useState<string[]>(
    initialDeal?.applicableRoomIds?.length
      ? initialDeal.applicableRoomIds
      : property.rooms.map((r) => r.id),
  );
  const [discountType, setDiscountType] = useState<"percentage" | "fixed" | "free_night">(
    initialDeal?.discountType || "percentage",
  );
  const [discountValue, setDiscountValue] = useState<string>(
    initialDeal?.discountValue && initialDeal?.discountType !== "free_night"
      ? String(initialDeal.discountValue)
      : "20",
  );

  // Free Night Offer fields
  const [paidNights, setPaidNights] = useState<string>(
    initialDeal?.freeNightConfig?.paidNights
      ? String(initialDeal.freeNightConfig.paidNights)
      : "2",
  );
  const [freeNights, setFreeNights] = useState<string>(
    initialDeal?.freeNightConfig?.freeNights
      ? String(initialDeal.freeNightConfig.freeNights)
      : "1",
  );
  const [applicationMode, setApplicationMode] = useState<"once" | "repeat">(
    initialDeal?.freeNightConfig?.applicationMode || "once",
  );

  const [bookingStartDate, setBookingStartDate] = useState(
    initialDeal?.bookingStartDate || todayStr,
  );
  const [bookingEndDate, setBookingEndDate] = useState(
    initialDeal?.bookingEndDate || "",
  );
  const [stayStartDate, setStayStartDate] = useState(
    initialDeal?.stayStartDate || todayStr,
  );
  const [stayEndDate, setStayEndDate] = useState(
    initialDeal?.stayEndDate || "",
  );
  const [minimumNights, setMinimumNights] = useState(
    initialDeal?.minimumNights ? String(initialDeal.minimumNights) : "",
  );
  const [maximumBookings, setMaximumBookings] = useState(
    initialDeal?.maximumBookings ? String(initialDeal.maximumBookings) : "",
  );
  const [applicableDays, setApplicableDays] = useState<"all" | "weekdays" | "weekends">(
    initialDeal?.applicableDays || "all",
  );
  const [description, setDescription] = useState(initialDeal?.description || "");
  const [additionalTerms, setAdditionalTerms] = useState(
    initialDeal?.additionalTerms || "",
  );

  const [submitting, setSubmitting] = useState<"draft" | "publish" | null>(null);
  const [errorMsg, setErrorMsg] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  const activeRooms = useMemo(() => {
    if (roomScope === "all") return property.rooms;
    return property.rooms.filter((r) => selectedRoomIds.includes(r.id));
  }, [roomScope, selectedRoomIds, property.rooms]);

  const numericDiscount = Number(discountValue);
  const numPaid = Math.max(0, Math.floor(Number(paidNights) || 0));
  const numFree = Math.max(0, Math.floor(Number(freeNights) || 0));
  const cycleLength = numPaid + numFree;
  const referenceRoom = activeRooms[0] || property.rooms[0];

  const primaryPreview = useMemo(() => {
    if (!referenceRoom || discountType === "free_night") {
      return { original: 0, savings: 0, final: 0 };
    }
    const { discountedPrice, savings } = computeNightDiscount(
      referenceRoom.price,
      discountType,
      numericDiscount,
    );
    return {
      original: referenceRoom.price,
      savings,
      final: discountedPrice,
    };
  }, [referenceRoom, discountType, numericDiscount]);

  const freeNightPreview = useMemo(() => {
    if (!referenceRoom || numPaid <= 0 || numFree <= 0) {
      return null;
    }
    const originalTotal = referenceRoom.price * cycleLength;
    const discountTotal = referenceRoom.price * numFree;
    const finalTotal = referenceRoom.price * numPaid;
    return {
      roomRate: referenceRoom.price,
      totalNights: cycleLength,
      paidNights: numPaid,
      freeNights: numFree,
      originalTotal,
      discountTotal,
      finalTotal,
    };
  }, [referenceRoom, numPaid, numFree, cycleLength]);

  const toggleRoom = (roomId: string) => {
    setSelectedRoomIds((prev) =>
      prev.includes(roomId) ? prev.filter((id) => id !== roomId) : [...prev, roomId],
    );
  };

  const handleSubmit = async (action: "draft" | "publish") => {
    setErrorMsg("");
    setSuccessMsg("");

    if (!title.trim() || title.trim().length < 3) {
      setErrorMsg("Please enter a deal title (at least 3 characters).");
      return;
    }
    if (roomScope === "selected" && selectedRoomIds.length === 0) {
      setErrorMsg("Select at least one room type.");
      return;
    }

    if (discountType === "free_night") {
      if (!Number.isInteger(Number(paidNights)) || Number(paidNights) < 1) {
        setErrorMsg("Number of paid nights must be a positive whole number.");
        return;
      }
      if (!Number.isInteger(Number(freeNights)) || Number(freeNights) < 1) {
        setErrorMsg("Number of free nights must be a positive whole number.");
        return;
      }
    } else {
      if (!Number.isFinite(numericDiscount) || numericDiscount <= 0) {
        setErrorMsg("Enter a valid discount greater than zero.");
        return;
      }
      if (discountType === "percentage" && numericDiscount >= 100) {
        setErrorMsg("Percentage discount must be less than 100%.");
        return;
      }
    }

    if (!bookingStartDate || !bookingEndDate || bookingEndDate < bookingStartDate) {
      setErrorMsg("Please select a valid booking start and end date.");
      return;
    }
    if (!stayStartDate || !stayEndDate || stayEndDate < stayStartDate) {
      setErrorMsg("Please select a valid stay start and end date.");
      return;
    }

    setSubmitting(action);
    try {
      const token =
        localStorage.getItem("ownerToken") || localStorage.getItem("token");
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (token) headers["Authorization"] = `Bearer ${token}`;

      const payload = {
        propertyId: property._id,
        title: title.trim(),
        roomScope,
        applicableRoomIds:
          roomScope === "selected"
            ? selectedRoomIds
            : property.rooms.map((r) => r.id),
        discountType,
        discountValue: discountType === "free_night" ? numFree : numericDiscount,
        ...(discountType === "free_night"
          ? {
              paidNights: numPaid,
              freeNights: numFree,
              applicationMode,
            }
          : {}),
        bookingStartDate,
        bookingEndDate,
        stayStartDate,
        stayEndDate,
        minimumNights:
          discountType === "free_night"
            ? cycleLength
            : minimumNights
              ? Number(minimumNights)
              : null,
        maximumBookings: maximumBookings ? Number(maximumBookings) : null,
        applicableDays,
        description: description.trim(),
        additionalTerms: additionalTerms.trim(),
        action,
      };

      const url =
        mode === "create"
          ? "/api/owner/deals"
          : `/api/owner/deals/${initialDeal?._id}`;
      const method = mode === "create" ? "POST" : "PATCH";

      const res = await fetch(url, {
        method,
        headers,
        credentials: "include",
        body: JSON.stringify(payload),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMsg(data.error || "Unable to save deal. Please check your inputs.");
        return;
      }

      setSuccessMsg(
        action === "publish"
          ? "Deal published successfully! Redirecting to Deals Management..."
          : "Deal saved as draft! Redirecting to Deals Management...",
      );
      setTimeout(() => {
        router.push("/owner/deals?tab=deals");
      }, 900);
    } catch {
      setErrorMsg("Network error while saving deal. Please try again.");
    } finally {
      setSubmitting(null);
    }
  };

  const discountTypeCards = [
    {
      id: "percentage" as const,
      title: "Percentage Discount",
      subtitle: "Percent off per night",
      icon: Percent,
    },
    {
      id: "fixed" as const,
      title: "Fixed Amount Discount",
      subtitle: "Flat ₹ off per room / night",
      icon: IndianRupee,
    },
    {
      id: "free_night" as const,
      title: "Free Night Offer",
      subtitle: "Complimentary nights on stay",
      icon: Gift,
    },
  ];

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex items-center justify-between gap-4">
        <Link
          href="/owner/deals"
          className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-[#0066CC] transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Deals</span>
        </Link>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 sm:p-7 space-y-6">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-[#0F172A]">
            {mode === "create" ? "Create New Deal" : "Edit Deal"}
          </h2>
          <p className="text-sm text-[#475569] mt-1">
            Configure a special offer for your property.
          </p>
        </div>

        {/* Selected Property Banner */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-xl bg-slate-50 border border-slate-200">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-16 h-16 rounded-xl bg-slate-200 overflow-hidden shrink-0 flex items-center justify-center">
              {property.image ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={property.image}
                  alt={property.name}
                  className="w-full h-full object-cover"
                />
              ) : (
                <Building2 className="w-6 h-6 text-slate-400" />
              )}
            </div>
            <div className="min-w-0">
              <p className="text-base font-bold text-[#0F172A] truncate">
                {property.name}
              </p>
              <p className="text-xs text-[#475569] flex items-center gap-1 mt-0.5 truncate">
                <MapPin className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                <span>{property.location || "Location configured"}</span>
              </p>
              <div className="mt-1.5 flex flex-wrap items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full ${
                    property.isEligibleForPublicDeals
                      ? "bg-emerald-50 text-[#15803D] border border-emerald-200"
                      : "bg-amber-50 text-[#D97706] border border-amber-200"
                  }`}
                >
                  {property.isEligibleForPublicDeals ? (
                    <>
                      <CheckCircle2 className="w-3 h-3" />
                      <span>Approved Property</span>
                    </>
                  ) : (
                    <>
                      <AlertCircle className="w-3 h-3" />
                      <span>
                        {property.status.charAt(0).toUpperCase() + property.status.slice(1)} Property (Draft Only)
                      </span>
                    </>
                  )}
                </span>
                <span className="text-[11px] text-slate-500 font-medium">
                  {property.referenceId}
                </span>
              </div>
            </div>
          </div>
        </div>

        {!property.isEligibleForPublicDeals && (
          <div className="flex items-start gap-3 p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-sm">
            <AlertCircle className="w-5 h-5 text-[#D97706] shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Property not yet approved for public deals</p>
              <p className="text-xs text-amber-800 mt-0.5">
                You can configure and save this deal as a Draft right now. Publication to the live Yatra Expertz website will unlock automatically once Super Admin approves your property.
              </p>
            </div>
          </div>
        )}

        {initialDeal?.adminDisabled && (
          <div className="flex items-start gap-3 p-4 rounded-xl bg-red-50 border border-red-200 text-red-900 text-sm">
            <AlertCircle className="w-5 h-5 text-[#DC2626] shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Disabled by Super Admin</p>
              <p className="text-xs text-red-700 mt-0.5">
                This deal was disabled by an administrator and cannot be modified or reactivated without Super Admin authorization.
              </p>
            </div>
          </div>
        )}

        {errorMsg && (
          <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-red-50 border border-red-200 text-sm text-[#DC2626]">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {successMsg && (
          <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-[#15803D]">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{successMsg}</span>
          </div>
        )}

        {/* Deal Title */}
        <div>
          <label className="block text-sm font-semibold text-[#0F172A] mb-1.5">
            Deal Title <span className="text-[#DC2626]">*</span>
          </label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g., Winter Special Offer"
            maxLength={120}
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0066CC]/25 focus:border-[#0066CC]"
          />
        </div>

        {/* Applicable Rooms */}
        <div className="space-y-3">
          <label className="block text-sm font-semibold text-[#0F172A]">
            Applicable Rooms <span className="text-[#DC2626]">*</span>
          </label>
          <div className="flex flex-wrap gap-4">
            <label className="inline-flex items-center gap-2 cursor-pointer text-sm text-[#0F172A] font-medium">
              <input
                type="radio"
                name="roomScope"
                checked={roomScope === "all"}
                onChange={() => setRoomScope("all")}
                className="accent-[#0066CC] w-4 h-4"
              />
              <span>All Room Types</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer text-sm text-[#0F172A] font-medium">
              <input
                type="radio"
                name="roomScope"
                checked={roomScope === "selected"}
                onChange={() => setRoomScope("selected")}
                className="accent-[#0066CC] w-4 h-4"
              />
              <span>Selected Room Types</span>
            </label>
          </div>

          {property.rooms.length === 0 ? (
            <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
              No rooms with valid pricing found on this property. Add room pricing in My Properties first.
            </div>
          ) : roomScope === "selected" ? (
            <div className="space-y-2 pt-1">
              {property.rooms.map((room) => {
                const checked = selectedRoomIds.includes(room.id);
                return (
                  <label
                    key={room.id}
                    className={`flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl border cursor-pointer transition-colors ${
                      checked
                        ? "border-[#0066CC] bg-blue-50/40"
                        : "border-slate-200 bg-white hover:bg-slate-50"
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleRoom(room.id)}
                        className="accent-[#0066CC] w-4 h-4 rounded"
                      />
                      <span className="text-sm font-semibold text-[#0F172A]">
                        {room.name}
                      </span>
                    </div>
                    <div className="flex items-center gap-3 text-sm">
                      <span className="text-[#475569]">
                        {formatInr(room.price)} / night
                      </span>
                      {checked && discountType !== "free_night" && numericDiscount > 0 && (
                        <span className="font-bold text-[#15803D]">
                          →{" "}
                          {formatInr(
                            computeNightDiscount(room.price, discountType, numericDiscount)
                              .discountedPrice,
                          )}{" "}
                          / night
                        </span>
                      )}
                    </div>
                  </label>
                );
              })}
            </div>
          ) : null}
        </div>

        <hr className="border-slate-200" />

        {/* Discount Configuration — 3 Equal Selectable Cards */}
        <div className="space-y-4">
          <div>
            <h3 className="text-base font-bold text-[#0F172A]">
              Discount Configuration
            </h3>
            <p className="text-xs text-[#475569] mt-0.5">
              Select the type of offer you want to provide.
            </p>
          </div>

          <div
            role="radiogroup"
            aria-label="Discount type"
            className="grid grid-cols-1 sm:grid-cols-3 gap-3.5"
          >
            {discountTypeCards.map((card) => {
              const Icon = card.icon;
              const selected = discountType === card.id;
              return (
                <button
                  key={card.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => setDiscountType(card.id)}
                  style={{
                    backgroundColor: selected ? "#EFF6FF" : "#FFFFFF",
                    border: selected ? "2px solid #0066CC" : "1px solid #E2E8F0",
                    borderRadius: "12px",
                  }}
                  className="p-4 flex flex-col items-center text-center justify-between gap-2.5 min-h-[126px] cursor-pointer transition-all focus:outline-none focus:ring-2 focus:ring-[#0066CC]/30"
                >
                  <Icon
                    className="w-6 h-6"
                    style={{ color: selected ? "#0066CC" : "#64748B" }}
                  />
                  <div>
                    <div
                      className="text-sm font-bold"
                      style={{ color: selected ? "#0066CC" : "#0F172A" }}
                    >
                      {card.title}
                    </div>
                    <div
                      className="text-[11px] mt-0.5"
                      style={{ color: selected ? "#0066CC" : "#475569" }}
                    >
                      {card.subtitle}
                    </div>
                  </div>
                  <span
                    className={`w-4 h-4 rounded-full border-2 flex items-center justify-center ${
                      selected ? "border-[#0066CC]" : "border-slate-300"
                    }`}
                  >
                    {selected && (
                      <span className="w-2 h-2 rounded-full bg-[#0066CC]" />
                    )}
                  </span>
                </button>
              );
            })}
          </div>

          {/* PERCENTAGE OR FIXED AMOUNT CONFIGURATION */}
          {discountType !== "free_night" ? (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                <div>
                  <label className="block text-xs font-semibold text-[#475569] mb-1.5">
                    Original Room Rate {referenceRoom ? `(${referenceRoom.name})` : ""}
                  </label>
                  <input
                    type="text"
                    readOnly
                    value={
                      referenceRoom
                        ? `${formatInr(referenceRoom.price)} / night — Read Only`
                        : "No room selected"
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-100 text-sm font-medium text-slate-600 cursor-not-allowed"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                    Discount Value <span className="text-[#DC2626]">*</span>{" "}
                    <span className="text-slate-400 font-normal">
                      {discountType === "percentage" ? "(1% – 99%)" : "(₹ per room per night)"}
                    </span>
                  </label>
                  <div className="relative">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500">
                      {discountType === "percentage" ? (
                        <Percent className="w-4 h-4" />
                      ) : (
                        <IndianRupee className="w-4 h-4" />
                      )}
                    </span>
                    <input
                      type="number"
                      min={1}
                      max={discountType === "percentage" ? 99 : undefined}
                      step="any"
                      value={discountValue}
                      onChange={(e) => setDiscountValue(e.target.value)}
                      placeholder={discountType === "percentage" ? "20" : "500"}
                      className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0066CC]/25 focus:border-[#0066CC]"
                    />
                  </div>
                </div>
              </div>

              {referenceRoom && (
                <div
                  className="p-4 sm:p-5 space-y-3"
                  style={{
                    backgroundColor: "#F0FDF4",
                    border: "1px solid #BBF7D0",
                    borderRadius: "12px",
                  }}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-[#15803D]">
                      Discounted Price Preview
                    </span>
                    <span className="text-xs font-medium text-emerald-700">
                      {referenceRoom.name}
                    </span>
                  </div>

                  <div className="space-y-1.5 text-sm">
                    <div className="flex items-center justify-between text-[#475569]">
                      <span>Original Room Price</span>
                      <span className="line-through font-medium">
                        {formatInr(primaryPreview.original)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[#15803D] font-medium">
                      <span>
                        Discount (
                        {discountType === "percentage"
                          ? `${numericDiscount || 0}%`
                          : `₹${numericDiscount || 0} / night`}
                        )
                      </span>
                      <span>−{formatInr(primaryPreview.savings)}</span>
                    </div>
                  </div>

                  <div className="border-t border-[#BBF7D0] pt-3 flex items-baseline justify-between">
                    <div>
                      <span className="text-sm font-bold text-[#0F172A]">New Deal Price</span>
                      <p className="text-[11px] text-[#475569]">
                        Per room per night · Before applicable taxes
                      </p>
                    </div>
                    <span className="text-2xl font-extrabold text-[#15803D]">
                      {formatInr(primaryPreview.final)}
                    </span>
                  </div>

                  {activeRooms.length > 1 && (
                    <div className="pt-2 border-t border-[#BBF7D0]/80 space-y-1.5">
                      <p className="text-xs font-semibold text-emerald-800">
                        All Applicable Room Types Preview:
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {activeRooms.map((r) => {
                          const calc = computeNightDiscount(
                            r.price,
                            discountType,
                            numericDiscount,
                          );
                          return (
                            <div
                              key={r.id}
                              className="flex items-center justify-between text-xs bg-white/80 border border-emerald-200 rounded-lg px-3 py-2"
                            >
                              <span className="font-semibold text-[#0F172A] truncate pr-2">
                                {r.name}
                              </span>
                              <span className="shrink-0">
                                <span className="line-through text-slate-400 mr-1.5">
                                  {formatInr(r.price)}
                                </span>
                                <span className="font-bold text-[#15803D]">
                                  {formatInr(calc.discountedPrice)}
                                </span>
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </>
          ) : (
            /* FREE NIGHT OFFER CONFIGURATION & INTERACTIVE NIGHT PREVIEW */
            <div className="space-y-5 pt-1">
              <div className="space-y-3">
                <h4 className="text-sm font-bold text-[#0F172A]">
                  Free Night Offer Configuration
                </h4>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                      Number of Paid Nights <span className="text-[#DC2626]">*</span>
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={60}
                      step={1}
                      value={paidNights}
                      onChange={(e) => setPaidNights(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0066CC]/25 focus:border-[#0066CC]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                      Number of Free Nights <span className="text-[#DC2626]">*</span>
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={30}
                      step={1}
                      value={freeNights}
                      onChange={(e) => setFreeNights(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0066CC]/25 focus:border-[#0066CC]"
                    />
                  </div>
                </div>

                {/* Dynamically Generated Offer Text Card */}
                {numPaid > 0 && numFree > 0 && (
                  <div className="p-4 rounded-xl bg-[#EFF6FF] border border-blue-200 text-center space-y-1">
                    <div className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-white text-[#0066CC] shadow-2xs mb-1">
                      <Gift className="w-4 h-4" />
                    </div>
                    <p className="text-base font-extrabold text-[#0066CC]">
                      Book {numPaid} {numPaid === 1 ? "Night" : "Nights"}, Get {numFree} Free!
                    </p>
                    <p className="text-xs font-medium text-slate-600">
                      Stay {cycleLength} {cycleLength === 1 ? "night" : "nights"}, pay for only {numPaid}.
                    </p>
                  </div>
                )}
              </div>

              {/* Offer Application Options */}
              <div className="space-y-2.5">
                <h4 className="text-sm font-bold text-[#0F172A]">
                  Offer Application
                </h4>
                <label className="flex items-start gap-3 p-3 rounded-xl border border-slate-200 cursor-pointer hover:bg-slate-50">
                  <input
                    type="radio"
                    name="applicationMode"
                    checked={applicationMode === "once"}
                    onChange={() => setApplicationMode("once")}
                    className="accent-[#0066CC] w-4 h-4 mt-0.5"
                  />
                  <div>
                    <span className="text-sm font-semibold text-[#0F172A] block">
                      Once per booking
                    </span>
                    <span className="text-xs text-[#475569]">
                      Apply the free night offer only once per eligible room (e.g., max {numFree} free {numFree === 1 ? "night" : "nights"} even on longer stays).
                    </span>
                  </div>
                </label>

                <label className="flex items-start gap-3 p-3 rounded-xl border border-slate-200 cursor-pointer hover:bg-slate-50">
                  <input
                    type="radio"
                    name="applicationMode"
                    checked={applicationMode === "repeat"}
                    onChange={() => setApplicationMode("repeat")}
                    className="accent-[#0066CC] w-4 h-4 mt-0.5"
                  />
                  <div>
                    <span className="text-sm font-semibold text-[#0F172A] block">
                      Repeat for every eligible stay cycle
                    </span>
                    <span className="text-xs text-[#475569]">
                      Allow additional free nights for each complete {cycleLength}-night stay cycle.
                    </span>
                  </div>
                </label>
              </div>

              {/* Interactive Offer Price Preview */}
              {freeNightPreview && (
                <div
                  className="p-4 sm:p-5 space-y-4"
                  style={{
                    backgroundColor: "#F0FDF4",
                    border: "1px solid #BBF7D0",
                    borderRadius: "12px",
                  }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="text-sm font-bold text-[#15803D] block">
                        Offer Price Preview
                      </span>
                      <span className="text-xs font-semibold text-emerald-800">
                        Book {freeNightPreview.paidNights} {freeNightPreview.paidNights === 1 ? "Night" : "Nights"}, Get {freeNightPreview.freeNights} Free
                      </span>
                    </div>
                    <span className="text-xs font-medium text-emerald-700">
                      {referenceRoom?.name} · {formatInr(freeNightPreview.roomRate)} / night
                    </span>
                  </div>

                  {/* Night-by-Night Visual Cards (up to 7 shown directly + summary if longer) */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
                    {Array.from({ length: Math.min(freeNightPreview.totalNights, 8) }).map((_, idx) => {
                      const isFree = idx >= freeNightPreview.paidNights;
                      return (
                        <div
                          key={idx}
                          style={{
                            backgroundColor: isFree ? "#DCFCE7" : "#EFF6FF",
                            border: isFree ? "1px solid #86EFAC" : "1px solid #BFDBFE",
                          }}
                          className="rounded-xl p-3 text-center space-y-1"
                        >
                          <div className="text-[10px] font-bold tracking-wider text-slate-500 uppercase">
                            NIGHT {idx + 1}
                          </div>
                          <div
                            className="text-sm font-extrabold"
                            style={{ color: isFree ? "#15803D" : "#0F172A" }}
                          >
                            {isFree ? "FREE" : formatInr(freeNightPreview.roomRate)}
                          </div>
                          <div
                            className="text-[11px] font-semibold"
                            style={{ color: isFree ? "#15803D" : "#475569" }}
                          >
                            {isFree ? "Complimentary" : "Paid"}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="space-y-1.5 text-sm">
                    <div className="flex items-center justify-between text-[#475569]">
                      <span>Total Stay Duration</span>
                      <span className="font-semibold text-[#0F172A]">
                        {freeNightPreview.totalNights} Nights ({freeNightPreview.paidNights} Paid · {freeNightPreview.freeNights} Free)
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[#475569]">
                      <span>Original Accommodation Price</span>
                      <span className="line-through font-medium">
                        {formatInr(freeNightPreview.originalTotal)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[#15803D] font-semibold">
                      <span>Complimentary Night Discount</span>
                      <span>−{formatInr(freeNightPreview.discountTotal)}</span>
                    </div>
                  </div>

                  <div className="border-t border-[#BBF7D0] pt-3 flex items-baseline justify-between">
                    <div>
                      <span className="text-sm font-bold text-[#0F172A]">
                        Final Accommodation Price
                      </span>
                      <p className="text-[11px] text-[#475569]">
                        You are offering {freeNightPreview.freeNights} complimentary {freeNightPreview.freeNights === 1 ? "night" : "nights"}. Before applicable taxes and other charges.
                      </p>
                    </div>
                    <span className="text-2xl font-extrabold text-[#15803D]">
                      {formatInr(freeNightPreview.finalTotal)}
                    </span>
                  </div>

                  {activeRooms.length > 1 && (
                    <div className="pt-2 border-t border-[#BBF7D0]/80 space-y-1.5">
                      <p className="text-xs font-semibold text-emerald-800">
                        Reference Preview Across Selected Rooms ({cycleLength}-Night Stay):
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {activeRooms.map((r) => (
                          <div
                            key={r.id}
                            className="flex items-center justify-between text-xs bg-white/80 border border-emerald-200 rounded-lg px-3 py-2"
                          >
                            <span className="font-semibold text-[#0F172A] truncate pr-2">
                              {r.name}
                            </span>
                            <span className="shrink-0">
                              <span className="line-through text-slate-400 mr-1.5">
                                {formatInr(r.price * cycleLength)}
                              </span>
                              <span className="font-bold text-[#15803D]">
                                {formatInr(r.price * numPaid)}
                              </span>
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <p className="text-[11px] text-emerald-800/80 flex items-center gap-1.5">
                    <Info className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      Reference price preview. Where nightly rates vary by season or weekday/weekend, the lowest-priced eligible night(s) in each cycle are made complimentary by the server pricing engine.
                    </span>
                  </p>
                </div>
              )}
            </div>
          )}
        </div>

        <hr className="border-slate-200" />

        {/* Deal Validity */}
        <div className="space-y-4">
          <h3 className="text-base font-bold text-[#0F172A]">Deal Validity</h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                Booking Start Date <span className="text-[#DC2626]">*</span>
              </label>
              <input
                type="date"
                value={bookingStartDate}
                onChange={(e) => setBookingStartDate(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0066CC]/25 focus:border-[#0066CC]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                Booking End Date <span className="text-[#DC2626]">*</span>
              </label>
              <input
                type="date"
                value={bookingEndDate}
                min={bookingStartDate}
                onChange={(e) => setBookingEndDate(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0066CC]/25 focus:border-[#0066CC]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                Stay Start Date <span className="text-[#DC2626]">*</span>
              </label>
              <input
                type="date"
                value={stayStartDate}
                onChange={(e) => setStayStartDate(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0066CC]/25 focus:border-[#0066CC]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                Stay End Date <span className="text-[#DC2626]">*</span>
              </label>
              <input
                type="date"
                value={stayEndDate}
                min={stayStartDate}
                onChange={(e) => setStayEndDate(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0066CC]/25 focus:border-[#0066CC]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                {discountType === "free_night"
                  ? "Minimum Eligible Stay"
                  : "Minimum Stay (Nights)"}
              </label>
              {discountType === "free_night" ? (
                <input
                  type="text"
                  readOnly
                  value={`${cycleLength} Nights — Automatic`}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-100 text-sm font-semibold text-slate-700 cursor-not-allowed"
                />
              ) : (
                <input
                  type="number"
                  min={1}
                  max={90}
                  value={minimumNights}
                  onChange={(e) => setMinimumNights(e.target.value)}
                  placeholder="Optional (e.g., 2)"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0066CC]/25 focus:border-[#0066CC]"
                />
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                Maximum Deal Bookings
              </label>
              <input
                type="number"
                min={1}
                value={maximumBookings}
                onChange={(e) => setMaximumBookings(e.target.value)}
                placeholder="Optional (e.g., 50)"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0066CC]/25 focus:border-[#0066CC]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#0F172A] mb-2">
              Applicable Days
            </label>
            <div className="flex flex-wrap gap-4">
              {(
                [
                  { id: "all", label: "All Days" },
                  { id: "weekdays", label: "Weekdays (Mon–Fri)" },
                  { id: "weekends", label: "Weekends (Sat–Sun)" },
                ] as const
              ).map((opt) => (
                <label
                  key={opt.id}
                  className="inline-flex items-center gap-2 cursor-pointer text-sm text-[#0F172A] font-medium"
                >
                  <input
                    type="radio"
                    name="applicableDays"
                    checked={applicableDays === opt.id}
                    onChange={() => setApplicableDays(opt.id)}
                    className="accent-[#0066CC] w-4 h-4"
                  />
                  <span>{opt.label}</span>
                </label>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">
              Deal Description
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe what makes this offer special for travellers..."
              maxLength={1000}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0066CC]/25 focus:border-[#0066CC]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">
              Additional Terms &amp; Conditions
            </label>
            <textarea
              rows={2}
              value={additionalTerms}
              onChange={(e) => setAdditionalTerms(e.target.value)}
              placeholder="Optional deal-specific terms (platform cancellation and refund policies always apply)."
              maxLength={1500}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0066CC]/25 focus:border-[#0066CC]"
            />
          </div>

          <p className="text-xs text-[#475569] bg-slate-50 border border-slate-200 rounded-xl p-3">
            Eligible published deals will automatically appear on the live Yatra Expertz website during their configured validity period (Asia/Kolkata time).
          </p>
        </div>

        <hr className="border-slate-200" />

        {/* Action Buttons */}
        <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-3">
          <Link
            href="/owner/deals"
            className="inline-flex items-center justify-center px-5 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold text-[#475569] hover:bg-slate-50 transition-colors"
          >
            Cancel
          </Link>

          <button
            type="button"
            disabled={Boolean(submitting) || Boolean(initialDeal?.adminDisabled)}
            onClick={() => handleSubmit("draft")}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl border border-[#0066CC] text-sm font-semibold text-[#0066CC] bg-white hover:bg-blue-50 disabled:opacity-50 transition-colors"
          >
            {submitting === "draft" ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Save className="w-4 h-4" />
            )}
            <span>Save as Draft</span>
          </button>

          <button
            type="button"
            disabled={
              Boolean(submitting) ||
              !property.isEligibleForPublicDeals ||
              Boolean(initialDeal?.adminDisabled)
            }
            onClick={() => handleSubmit("publish")}
            className="inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl bg-[#0066CC] hover:bg-blue-700 text-sm font-semibold text-white shadow-xs disabled:opacity-50 transition-colors"
          >
            {submitting === "publish" ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Send className="w-4 h-4" />
            )}
            <span>{mode === "create" ? "Publish Deal" : "Save & Publish"}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
