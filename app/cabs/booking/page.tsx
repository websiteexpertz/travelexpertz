"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import {
  Car,
  CalendarDays,
  Clock,
  MapPin,
  Users,
  Briefcase,
  Fuel,
  Shield,
  CreditCard,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  BadgeCheck,
  ChevronDown,
  Check,
  X,
} from "lucide-react";
import Header from "../../components/Header";

interface CabBooking {
  _id: string;
  bookingReference: string;
  status: string;
  paymentStatus: string;
  tripType: string;
  vehicleModel: string;
  vehicleCategory: string;
  vehicleFuelType: string;
  vehicleColor: string;
  pickupLocation: string;
  dropoffLocation: string;
  stops: string[];
  pickupAt: string;
  returnAt: string | null;
  rentalPackage: string;
  passengers: number;
  luggage: number;
  distanceKm: number;
  fareBase: number;
  farePerKm: number;
  driverAllowance: number;
  roofCarrierFare: number;
  governmentTax: number;
  governmentTaxPercent: number;
  estimatedFare: number;
  fareCurrency: string;
  fullName: string;
  email: string;
  phone: string;
  pickupAddress: string;
  dropAddress: string;
  specialRequests: string;
  createdAt: string;
}

const TRIP_LABELS: Record<string, string> = {
  "one-way": "Outstation One-Way",
  "round-trip": "Outstation Round Trip",
  "airport-transfer": "Airport Transfer",
  "hourly-rental": "Hourly Rental",
};

const money = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

function formatDateTime(value?: string | null) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
}

function formatDuration(minutes: number) {
  const hours = Math.floor(minutes / 60);
  const remaining = minutes % 60;
  return [hours ? `${hours} hr${hours === 1 ? "" : "s"}` : "", remaining ? `${remaining} min` : ""]
    .filter(Boolean)
    .join(" ");
}

function displayModel(model: string) {
  if (!model) return model;
  return model.charAt(0).toUpperCase() + model.slice(1);
}

function SectionCard({
  title,
  children,
  className = "",
}: {
  title: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`bg-white rounded-[10px] border border-[#E2E8F0] p-4 md:p-[18px] ${className}`}>
      <h2 className="text-base font-bold text-[#101828] mb-4">{title}</h2>
      {children}
    </div>
  );
}

function DetailRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <div className="text-[13px] text-[#64748B]">{label}</div>
      <div className="text-sm font-semibold text-[#101828] mt-0.5">{value || "—"}</div>
    </div>
  );
}

export default function CabBookingDetailsPage() {
  const [booking, setBooking] = useState<CabBooking | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [paying, setPaying] = useState(false);
  const [paymentError, setPaymentError] = useState("");
  const [bookingId, setBookingId] = useState("");

  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("id") || "";
    setBookingId(id);
    if (!id) {
      setError("No booking reference provided.");
      setLoading(false);
      return;
    }
    fetch(`/api/cab-bookings?id=${encodeURIComponent(id)}`, { cache: "no-store" })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || "Could not load booking details.");
        setBooking(data.booking);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load booking details."))
      .finally(() => setLoading(false));
  }, []);

  const isPaid = booking?.paymentStatus === "paid" || booking?.status === "confirmed";
  const isCancelled = booking?.status === "cancelled";
  const canPay = Boolean(booking && !isPaid && !isCancelled);

  const handleProceedToPayment = async () => {
    if (!booking) return;
    setPaymentError("");
    setPaying(true);
    try {
      const response = await fetch("/api/payments/cashfree/cab", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bookingId: booking._id }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.error || "Could not initialize payment.");
      }

      if (data.mock && data.redirectUrl) {
        window.location.href = data.redirectUrl;
        return;
      }

      const { load } = await import("@cashfreepayments/cashfree-js");
      const cashfree = await load({
        mode: process.env.NEXT_PUBLIC_CASHFREE_ENV === "production" ? "production" : "sandbox",
      });
      if (!cashfree) {
        throw new Error("Payment checkout could not be loaded. Please try again.");
      }
      await cashfree.checkout({
        paymentSessionId: data.paymentSessionId,
        redirectTarget: "_self",
      });
    } catch (err) {
      setPaymentError(err instanceof Error ? err.message : "Could not start payment.");
      setPaying(false);
    }
  };

  const shell = (children: React.ReactNode) => (
    <main className="min-h-screen bg-[#F5F7FA]">
      <Header currentPage="cabs" solidHeader />
      {children}
    </main>
  );

  if (loading) {
    return shell(
      <div className="max-w-[1240px] mx-auto px-4 md:px-6 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_360px] gap-5">
          <div className="space-y-4">
            {[0, 1, 2].map((i) => (
              <div key={i} className="bg-white rounded-[10px] border border-[#E2E8F0] p-[18px] h-[170px] animate-pulse" />
            ))}
          </div>
          <div className="bg-white rounded-[10px] border border-[#E2E8F0] p-5 h-[360px] animate-pulse hidden lg:block" />
        </div>
      </div>
    );
  }

  if (error || !booking) {
    return shell(
      <div className="max-w-[1240px] mx-auto px-4 md:px-6 py-8">
        <div className="bg-red-50 border border-red-200 rounded-[10px] p-6 text-center max-w-lg mx-auto">
          <AlertCircle className="w-10 h-10 text-[#DC2626] mx-auto mb-3" />
          <p className="text-[#DC2626] font-medium">{error || "Booking not found"}</p>
          <a
            href="/cabs"
            className="mt-4 inline-block text-[#005FCC] hover:underline font-semibold text-sm"
          >
            Back to cab search
          </a>
        </div>
      </div>
    );
  }

  const billedKm = booking.distanceKm * (booking.tripType === "round-trip" ? 2 : 1);
  const distanceCharge = Math.round(billedKm * booking.farePerKm);

  return shell(
    <div className="max-w-[1240px] mx-auto px-4 md:px-6 pt-5 md:pt-6 pb-10">
      {/* Heading */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-[26px] md:text-[28px] font-bold text-[#101828] leading-tight">
            Booking Details
          </h1>
          <p className="text-sm text-[#64748B] mt-1.5">
            Review your cab booking and complete the payment to confirm it.
          </p>
        </div>
        <div className="bg-white border border-[#E2E8F0] rounded-lg px-3.5 py-2 text-right">
          <div className="text-[11px] uppercase tracking-wide text-[#64748B] font-semibold">Booking Ref</div>
          <div className="text-sm font-bold text-[#101828]">{booking.bookingReference}</div>
        </div>
      </div>

      {/* Status banner */}
      {isPaid ? (
        <div className="mt-5 flex items-center gap-3 bg-[#F0FDF4] border border-[#BBF7D0] rounded-[10px] px-4 py-3.5">
          <CheckCircle2 className="w-5 h-5 text-[#15803D] shrink-0" />
          <div>
            <p className="text-sm font-semibold text-[#15803D]">Booking Confirmed</p>
            <p className="text-xs text-[#166534]">Your payment was received successfully.</p>
          </div>
        </div>
      ) : isCancelled ? (
        <div className="mt-5 flex items-center gap-3 bg-red-50 border border-red-200 rounded-[10px] px-4 py-3.5">
          <AlertCircle className="w-5 h-5 text-[#DC2626] shrink-0" />
          <div>
            <p className="text-sm font-semibold text-[#DC2626]">Booking Cancelled</p>
            <p className="text-xs text-[#991B1B]">This booking request is no longer active.</p>
          </div>
        </div>
      ) : (
        <div className="mt-5 flex items-center gap-3 bg-[#FFFBEB] border border-[#FDE68A] rounded-[10px] px-4 py-3.5">
          <Clock className="w-5 h-5 text-[#B45309] shrink-0" />
          <div>
            <p className="text-sm font-semibold text-[#92400E]">Awaiting Payment</p>
            <p className="text-xs text-[#B45309]">
              Your booking request is saved. Complete the payment to confirm the cab.
            </p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_360px] gap-5 items-start mt-5">
        {/* Left column */}
        <div className="min-w-0 space-y-4">
          {/* Trip Details */}
          <SectionCard title="Trip Details">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div className="flex gap-3">
                <div className="flex flex-col items-center">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#005FCC] mt-1.5 shrink-0" />
                  <span className="flex-1 w-px bg-[#D5DDE7] my-1" />
                  {(booking.stops?.length ?? 0) > 0 && (
                    <>
                      <span className="w-2 h-2 rounded-full bg-[#94A3B8] my-0.5" />
                      <span className="flex-1 w-px bg-[#D5DDE7] my-0.5" />
                    </>
                  )}
                  <span className="w-2.5 h-2.5 rounded-full bg-[#94A3B8] shrink-0" />
                </div>
                <div className="flex-1 min-w-0 space-y-3.5">
                  <div>
                    <div className="text-[15px] font-semibold text-[#101828] truncate">
                      {booking.pickupLocation}
                    </div>
                    <div className="text-xs text-[#64748B]">Pickup</div>
                  </div>
                  {(booking.stops || []).map((stop, i) => (
                    <div key={i}>
                      <div className="text-sm font-medium text-[#334155] truncate">{stop}</div>
                      <div className="text-xs text-[#64748B]">Stop {i + 1}</div>
                    </div>
                  ))}
                  <div>
                    <div className="text-[15px] font-semibold text-[#101828] truncate">
                      {booking.dropoffLocation}
                    </div>
                    <div className="text-xs text-[#64748B]">Drop</div>
                  </div>
                </div>
              </div>

              <div className="space-y-3 text-sm">
                <div className="flex items-start gap-2.5">
                  <CalendarDays className="w-4 h-4 text-[#005FCC] mt-0.5 shrink-0" />
                  <div>
                    <div className="text-[13px] text-[#64748B]">Pickup</div>
                    <div className="font-semibold text-[#101828]">{formatDateTime(booking.pickupAt)}</div>
                  </div>
                </div>
                {booking.returnAt && (
                  <div className="flex items-start gap-2.5">
                    <CalendarDays className="w-4 h-4 text-[#005FCC] mt-0.5 shrink-0" />
                    <div>
                      <div className="text-[13px] text-[#64748B]">Return</div>
                      <div className="font-semibold text-[#101828]">{formatDateTime(booking.returnAt)}</div>
                    </div>
                  </div>
                )}
                <div>
                  <div className="text-[13px] text-[#64748B]">Trip Type</div>
                  <div className="font-semibold text-[#101828]">
                    {TRIP_LABELS[booking.tripType] || booking.tripType}
                  </div>
                </div>
                {booking.rentalPackage && (
                  <div>
                    <div className="text-[13px] text-[#64748B]">Rental Package</div>
                    <div className="font-semibold text-[#101828]">{booking.rentalPackage}</div>
                  </div>
                )}
                <div className="pt-2 border-t border-[#E2E8F0] grid grid-cols-3 gap-3">
                  <DetailRow label="Passengers" value={booking.passengers} />
                  <DetailRow label="Luggage" value={booking.luggage} />
                  <DetailRow label="Distance" value={`${booking.distanceKm} km`} />
                </div>
              </div>
            </div>
          </SectionCard>

          {/* Vehicle */}
          <SectionCard title="Vehicle">
            <div className="flex items-center gap-4">
              <div className="w-[110px] h-[80px] bg-[#F8FAFC] rounded-lg border border-[#E2E8F0]/70 flex items-center justify-center shrink-0 overflow-hidden">
                <Car className="w-12 h-12 text-[#CBD5E1]" />
              </div>
              <div className="min-w-0">
                <span className="text-[11px] font-bold uppercase tracking-wide bg-[#EAF3FF] text-[#005FCC] px-2 py-0.5 rounded">
                  {booking.vehicleCategory}
                </span>
                <h3 className="text-base font-bold text-[#101828] mt-1.5">
                  {displayModel(booking.vehicleModel)} or similar
                </h3>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-1 text-[13px] text-[#475569]">
                  <span className="inline-flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-[#94A3B8]" />
                    {booking.passengers} Passengers
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Briefcase className="w-3.5 h-3.5 text-[#94A3B8]" />
                    {booking.luggage} Bags
                  </span>
                  {booking.vehicleFuelType && (
                    <span className="inline-flex items-center gap-1.5">
                      <Fuel className="w-3.5 h-3.5 text-[#94A3B8]" />
                      {booking.vehicleFuelType}
                    </span>
                  )}
                </div>
              </div>
            </div>
          </SectionCard>

          {/* Fare information accordions */}
          <div className="bg-white rounded-[10px] border border-[#E2E8F0] divide-y divide-[#E2E8F0]">
            <details open className="group">
              <summary className="px-4 md:px-[18px] py-3.5 cursor-pointer flex items-center justify-between text-[15px] font-semibold text-[#101828] list-none [&::-webkit-details-marker]:hidden">
                <span className="flex items-center gap-2">
                  <Check className="w-4 h-4 text-[#15803D]" />
                  Fare Inclusions
                </span>
                <ChevronDown className="w-4 h-4 text-[#64748B] transition-transform group-open:rotate-180" />
              </summary>
              <div className="px-4 md:px-[18px] pb-4 space-y-2 text-[13px] text-[#475569]">
                <p className="flex items-center gap-2">
                  <Check className="w-3.5 h-3.5 text-[#15803D] shrink-0" />
                  Cab with professional driver
                </p>
                <p className="flex items-center gap-2">
                  <Check className="w-3.5 h-3.5 text-[#15803D] shrink-0" />
                  {billedKm} km journey distance
                </p>
                <p className="flex items-center gap-2">
                  <Check className="w-3.5 h-3.5 text-[#15803D] shrink-0" />
                  Per-kilometre fare of {money.format(booking.farePerKm)}/km
                </p>
                {booking.driverAllowance > 0 && (
                  <p className="flex items-center gap-2">
                    <Check className="w-3.5 h-3.5 text-[#15803D] shrink-0" />
                    Driver allowance of {money.format(booking.driverAllowance)}
                  </p>
                )}
                {booking.governmentTaxPercent > 0 && (
                  <p className="flex items-center gap-2">
                    <Check className="w-3.5 h-3.5 text-[#15803D] shrink-0" />
                    Government taxes ({booking.governmentTaxPercent}%)
                  </p>
                )}
              </div>
            </details>

            <details className="group">
              <summary className="px-4 md:px-[18px] py-3.5 cursor-pointer flex items-center justify-between text-[15px] font-semibold text-[#101828] list-none [&::-webkit-details-marker]:hidden">
                <span className="flex items-center gap-2">
                  <X className="w-4 h-4 text-[#DC2626]" />
                  Fare Exclusions
                </span>
                <ChevronDown className="w-4 h-4 text-[#64748B] transition-transform group-open:rotate-180" />
              </summary>
              <div className="px-4 md:px-[18px] pb-4 space-y-2 text-[13px] text-[#475569]">
                <p className="flex items-center gap-2">
                  <X className="w-3.5 h-3.5 text-[#DC2626] shrink-0" />
                  Toll charges
                </p>
                <p className="flex items-center gap-2">
                  <X className="w-3.5 h-3.5 text-[#DC2626] shrink-0" />
                  Parking charges
                </p>
                <p className="flex items-center gap-2">
                  <X className="w-3.5 h-3.5 text-[#DC2626] shrink-0" />
                  Night surcharge, if applicable
                </p>
                <p className="flex items-center gap-2">
                  <X className="w-3.5 h-3.5 text-[#DC2626] shrink-0" />
                  Driver food and personal expenses
                </p>
              </div>
            </details>

            <details className="group">
              <summary className="px-4 md:px-[18px] py-3.5 cursor-pointer flex items-center justify-between text-[15px] font-semibold text-[#101828] list-none [&::-webkit-details-marker]:hidden">
                <span className="flex items-center gap-2">
                  <Shield className="w-4 h-4 text-[#005FCC]" />
                  Cancellation Policy
                </span>
                <ChevronDown className="w-4 h-4 text-[#64748B] transition-transform group-open:rotate-180" />
              </summary>
              <div className="px-4 md:px-[18px] pb-4 space-y-2.5 text-[13px] text-[#475569]">
                <p className="leading-relaxed">
                  Free cancellation up to 24 hours before pickup time. Cancellation within 24 hours will incur a 10% charge of the total fare.
                </p>
                <p className="flex items-start gap-2 text-[#B45309] bg-[#FFFBEB] border border-[#FDE68A] p-2.5 rounded-md">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>No refund for no-show or cancellation within 2 hours of pickup.</span>
                </p>
              </div>
            </details>
          </div>

          {/* Traveller */}
          <SectionCard title="Traveller Details">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              <DetailRow label="Full Name" value={booking.fullName} />
              <DetailRow label="Email" value={booking.email} />
              <DetailRow label="Mobile" value={booking.phone} />
              <DetailRow label="Booked On" value={formatDateTime(booking.createdAt)} />
            </div>
          </SectionCard>

          {/* Pickup & Drop addresses */}
          <SectionCard title="Pickup and Drop Addresses">
            <div className="space-y-3 text-sm">
              <div className="flex items-start gap-2.5">
                <MapPin className="w-4 h-4 text-[#005FCC] mt-0.5 shrink-0" />
                <div>
                  <div className="text-[13px] text-[#64748B]">Pickup Address ({booking.pickupLocation})</div>
                  <div className="font-medium text-[#101828]">{booking.pickupAddress || "—"}</div>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <MapPin className="w-4 h-4 text-[#94A3B8] mt-0.5 shrink-0" />
                <div>
                  <div className="text-[13px] text-[#64748B]">Drop Address ({booking.dropoffLocation})</div>
                  <div className="font-medium text-[#101828]">{booking.dropAddress || "—"}</div>
                </div>
              </div>
              {booking.specialRequests && (
                <div className="pt-3 border-t border-[#E2E8F0]">
                  <div className="text-[13px] text-[#64748B]">Special Requests</div>
                  <div className="font-medium text-[#101828]">{booking.specialRequests}</div>
                </div>
              )}
            </div>
          </SectionCard>
        </div>

        {/* Right column - Fare & Payment */}
        <div className="lg:sticky lg:top-24">
          <div className="bg-white rounded-[10px] border border-[#E2E8F0] p-[18px] shadow-sm">
            <h2 className="text-base font-bold text-[#101828] mb-4">Fare Breakup</h2>
            <div className="space-y-2.5 text-sm">
              <div className="flex justify-between text-[13px]">
                <span className="text-[#64748B]">Base Fare</span>
                <span className="font-medium text-[#101828]">{money.format(booking.fareBase)}</span>
              </div>
              <div className="flex justify-between text-[13px]">
                <span className="text-[#64748B]">Distance ({billedKm} km)</span>
                <span className="font-medium text-[#101828]">{money.format(distanceCharge)}</span>
              </div>
              {booking.driverAllowance > 0 && (
                <div className="flex justify-between text-[13px]">
                  <span className="text-[#64748B]">Driver Allowance</span>
                  <span className="font-medium text-[#101828]">{money.format(booking.driverAllowance)}</span>
                </div>
              )}
              {booking.roofCarrierFare > 0 && (
                <div className="flex justify-between text-[13px]">
                  <span className="text-[#64748B]">Roof Carrier</span>
                  <span className="font-medium text-[#101828]">{money.format(booking.roofCarrierFare)}</span>
                </div>
              )}
              <div className="flex justify-between text-[13px]">
                <span className="text-[#64748B]">
                  Taxes &amp; Fees{booking.governmentTaxPercent ? ` (${booking.governmentTaxPercent}%)` : ""}
                </span>
                <span className="font-medium text-[#101828]">{money.format(booking.governmentTax)}</span>
              </div>
              <div className="border-t border-[#E2E8F0] pt-3 flex justify-between items-baseline">
                <span className="text-sm font-bold text-[#101828]">Total Payable</span>
                <span className="text-[22px] font-bold text-[#005FCC] leading-none">
                  {money.format(booking.estimatedFare)}
                </span>
              </div>
            </div>

            {canPay ? (
              <>
                <button
                  onClick={handleProceedToPayment}
                  disabled={paying}
                  className="w-full mt-5 h-[44px] rounded-md bg-[#005FCC] hover:bg-[#004EAD] text-white text-sm font-semibold transition-colors disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                >
                  {paying ? (
                    <>
                      <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      Processing...
                    </>
                  ) : (
                    <>
                      <CreditCard className="w-4 h-4" />
                      PROCEED TO PAYMENT
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
                {paymentError && (
                  <p className="mt-2.5 text-xs text-[#DC2626] flex items-start gap-1.5">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-px" />
                    {paymentError}
                  </p>
                )}
                <div className="mt-4 space-y-1.5">
                  <div className="flex items-center justify-center gap-1.5 text-xs text-[#64748B]">
                    <Shield className="w-3.5 h-3.5 text-[#15803D]" />
                    <span>Subject to verified cab availability</span>
                  </div>
                  <div className="flex items-center justify-center gap-1.5 text-xs text-[#64748B]">
                    <BadgeCheck className="w-3.5 h-3.5 text-[#005FCC]" />
                    <span>Secure payment via Cashfree</span>
                  </div>
                </div>
              </>
            ) : isPaid ? (
              <div className="mt-5 space-y-2.5">
                <Link
                  href={`/user/cab-bookings/${booking._id}`}
                  className="w-full h-[44px] rounded-md bg-[#15803D] hover:bg-[#166534] text-white text-sm font-semibold transition-colors flex items-center justify-center gap-2"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  BOOKING DETAILS
                </Link>
                <Link
                  href="/user/cab-bookings"
                  className="w-full h-[44px] rounded-md border border-[#D5DDE7] bg-white text-[#101828] text-sm font-semibold hover:bg-[#F5F7FA] transition-colors flex items-center justify-center gap-2"
                >
                  VIEW MY BOOKINGS
                </Link>
              </div>
            ) : null}
          </div>

          {/* Payment status note */}
          <div className="mt-4 bg-white rounded-[10px] border border-[#E2E8F0] p-4">
            <h3 className="text-[13px] font-bold text-[#101828] mb-2">Payment Status</h3>
            <div className="flex items-center justify-between text-[13px]">
              <span className="text-[#64748B]">Status</span>
              <span
                className={`font-semibold ${
                  isPaid ? "text-[#15803D]" : isCancelled ? "text-[#DC2626]" : "text-[#B45309]"
                }`}
              >
                {isPaid
                  ? "Paid"
                  : isCancelled
                    ? "Cancelled"
                    : booking.paymentStatus === "pending"
                      ? "Payment Pending"
                      : "Unpaid"}
              </span>
            </div>
            <p className="mt-2 text-xs text-[#64748B] leading-relaxed">
              {isPaid
                ? "Payment received. Your booking is confirmed."
                : isCancelled
                  ? "This booking was cancelled."
                  : "Complete the payment to confirm your cab booking. Unpaid bookings may be released automatically."}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
