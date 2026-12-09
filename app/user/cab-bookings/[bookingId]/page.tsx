"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  BadgeCheck,
  Briefcase,
  CalendarDays,
  Car,
  CheckCircle2,
  Clock,
  CreditCard,
  Download,
  FileText,
  Fuel,
  Headset,
  MapPin,
  Shield,
  Users,
} from "lucide-react";
import Header from "../../../components/Header";

interface CabBookingDetail {
  _id: string;
  bookingReference: string;
  status: string;
  paymentStatus: string;
  paymentGateway: string;
  paymentId: string;
  paymentMethod: string;
  paidAt: string | null;
  cashfreeOrderId: string;
  tripType: string;
  vehicleModel: string;
  vehicleCategory: string;
  vehicleFuelType: string;
  vehicleColor: string;
  vehicleImage: string;
  vehicleRegistration: string;
  cabIsAC: boolean | null;
  driverName: string;
  driverPhone: string;
  driverLicense: string;
  pickupLocation: string;
  dropoffLocation: string;
  stops: string[];
  pickupAt: string;
  returnAt: string | null;
  rentalPackage: string;
  passengers: number;
  luggage: number;
  seats: number;
  luggageCapacity: number;
  distanceKm: number;
  fareBase: number;
  farePerKm: number;
  fareSubtotal: number | null;
  driverAllowance: number;
  roofCarrierFare: number;
  governmentTax: number;
  governmentTaxPercent: number;
  estimatedFare: number;
  amountPaid: number;
  balanceDue: number;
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
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
}

function displayModel(model: string) {
  if (!model) return model;
  return model.charAt(0).toUpperCase() + model.slice(1);
}

function statusLabel(status: string) {
  return status ? status.charAt(0).toUpperCase() + status.slice(1) : "—";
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
      <div className="text-sm font-semibold text-[#101828] mt-0.5 break-words">{value || "—"}</div>
    </div>
  );
}

export default function CabBookingDetailPage() {
  const params = useParams();
  const router = useRouter();
  const bookingId = String(params?.bookingId || "");
  const [booking, setBooking] = useState<CabBookingDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [requiresSignIn, setRequiresSignIn] = useState(false);

  const loadBooking = useCallback(async () => {
    if (!bookingId) {
      setError("No booking reference provided.");
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/user/cab-bookings/${encodeURIComponent(bookingId)}`, {
        cache: "no-store",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 401) {
          setRequiresSignIn(true);
          setLoading(false);
          return;
        }
        throw new Error(data.error || "Could not load this booking.");
      }
      setRequiresSignIn(false);
      setBooking(data.booking);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load this booking.");
    } finally {
      setLoading(false);
    }
  }, [bookingId]);

  useEffect(() => {
    void loadBooking();
  }, [loadBooking]);

  // Unauthenticated visitors use the existing site sign-in page; the booking
  // details URL is preserved through its validated redirect parameter.
  useEffect(() => {
    if (requiresSignIn && bookingId) {
      router.replace(
        `/auth/login?redirect=${encodeURIComponent(`/user/cab-bookings/${bookingId}`)}`,
      );
    }
  }, [requiresSignIn, bookingId, router]);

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
              <div key={i} className="bg-white rounded-[10px] border border-[#E2E8F0] p-[18px] h-[180px] animate-pulse" />
            ))}
          </div>
          <div className="bg-white rounded-[10px] border border-[#E2E8F0] p-5 h-[420px] animate-pulse hidden lg:block" />
        </div>
      </div>,
    );
  }

  if (requiresSignIn && !booking) {
    return shell(
      <div className="flex items-center justify-center py-24">
        <div className="w-10 h-10 border-4 border-[#E2E8F0] border-t-[#005FCC] rounded-full animate-spin" />
      </div>,
    );
  }

  if (error || !booking) {
    return shell(
      <div className="max-w-[1240px] mx-auto px-4 md:px-6 py-8">
        <div className="bg-red-50 border border-red-200 rounded-[10px] p-6 text-center max-w-lg mx-auto">
          <AlertCircle className="w-10 h-10 text-[#DC2626] mx-auto mb-3" />
          <p className="text-[#DC2626] font-medium">{error || "Booking not found"}</p>
          <div className="mt-4 flex items-center justify-center gap-4 text-sm">
            <Link href="/user/cab-bookings" className="text-[#005FCC] hover:underline font-semibold">
              My Cab Bookings
            </Link>
            <Link href="/cabs" className="text-[#64748B] hover:underline">
              Book a cab
            </Link>
          </div>
        </div>
      </div>,
    );
  }

  const isPaid = booking.paymentStatus === "paid";
  const isCancelled = booking.status === "cancelled";
  const billedKm = Number(booking.distanceKm || 0) * (booking.tripType === "round-trip" ? 2 : 1);
  const distanceCharge = Math.round(billedKm * (Number(booking.farePerKm) || 0));
  const subtotal = booking.fareSubtotal ?? booking.fareBase + distanceCharge + (booking.driverAllowance || 0);

  const actionBtn =
    "w-full h-[42px] rounded-md text-sm font-semibold transition-colors flex items-center justify-center gap-2";
  const primaryBtn = `${actionBtn} bg-[#005FCC] hover:bg-[#004EAD] text-white`;
  const successBtn = `${actionBtn} bg-[#15803D] hover:bg-[#166534] text-white`;
  const outlineBtn = `${actionBtn} border border-[#D5DDE7] bg-white text-[#101828] hover:bg-[#F5F7FA]`;

  return shell(
    <div className="max-w-[1240px] mx-auto px-4 md:px-6 pt-5 md:pt-6 pb-10">
      {/* Heading */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link
            href="/user/cab-bookings"
            className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#005FCC] hover:underline mb-1.5"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            My Cab Bookings
          </Link>
          <h1 className="text-[26px] md:text-[28px] font-bold text-[#101828] leading-tight">
            Booking Details
          </h1>
          <p className="text-sm text-[#64748B] mt-1.5">
            Booking reference {booking.bookingReference} · Booked on {formatDateTime(booking.createdAt)}
          </p>
        </div>
        <div className="bg-white border border-[#E2E8F0] rounded-lg px-3.5 py-2 text-right">
          <div className="text-[11px] uppercase tracking-wide text-[#64748B] font-semibold">Status</div>
          <div className="text-sm font-bold text-[#101828]">{statusLabel(booking.status)}</div>
        </div>
      </div>

      {/* Payment confirmation banner */}
      {isPaid ? (
        <div className="mt-5 flex items-center gap-3 bg-[#F0FDF4] border border-[#BBF7D0] rounded-[10px] px-4 py-3.5">
          <CheckCircle2 className="w-5 h-5 text-[#15803D] shrink-0" />
          <div>
            <p className="text-sm font-semibold text-[#15803D]">Payment Successful</p>
            <p className="text-xs text-[#166534]">
              {money.format(booking.amountPaid)} paid via {booking.paymentMethod || "Cashfree"}
              {booking.paidAt ? ` on ${formatDateTime(booking.paidAt)}` : ""}.
            </p>
          </div>
        </div>
      ) : isCancelled ? (
        <div className="mt-5 flex items-center gap-3 bg-red-50 border border-red-200 rounded-[10px] px-4 py-3.5">
          <AlertCircle className="w-5 h-5 text-[#DC2626] shrink-0" />
          <div>
            <p className="text-sm font-semibold text-[#DC2626]">Booking Cancelled</p>
            <p className="text-xs text-[#991B1B]">This booking is no longer active.</p>
          </div>
        </div>
      ) : (
        <div className="mt-5 flex items-center gap-3 bg-[#FFFBEB] border border-[#FDE68A] rounded-[10px] px-4 py-3.5">
          <Clock className="w-5 h-5 text-[#B45309] shrink-0" />
          <div>
            <p className="text-sm font-semibold text-[#92400E]">Awaiting Payment</p>
            <p className="text-xs text-[#B45309]">
              Complete the payment from the booking page to confirm this cab.
            </p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_360px] gap-5 items-start mt-5">
        {/* Left column */}
        <div className="min-w-0 space-y-4">
          {/* Journey Information */}
          <SectionCard title="Journey Information">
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
                    <div className="text-[15px] font-semibold text-[#101828] truncate">{booking.pickupLocation}</div>
                    <div className="text-xs text-[#64748B]">Pickup</div>
                  </div>
                  {(booking.stops || []).map((stop, i) => (
                    <div key={i}>
                      <div className="text-sm font-medium text-[#334155] truncate">{stop}</div>
                      <div className="text-xs text-[#64748B]">Stop {i + 1}</div>
                    </div>
                  ))}
                  <div>
                    <div className="text-[15px] font-semibold text-[#101828] truncate">{booking.dropoffLocation}</div>
                    <div className="text-xs text-[#64748B]">Drop-off</div>
                  </div>
                </div>
              </div>

              <div className="space-y-3 text-sm">
                <div className="flex items-start gap-2.5">
                  <CalendarDays className="w-4 h-4 text-[#005FCC] mt-0.5 shrink-0" />
                  <div>
                    <div className="text-[13px] text-[#64748B]">Trip Type</div>
                    <div className="font-semibold text-[#101828]">
                      {TRIP_LABELS[booking.tripType] || booking.tripType}
                      {booking.rentalPackage ? ` · ${booking.rentalPackage}` : ""}
                    </div>
                  </div>
                </div>
                <div className="flex items-start gap-2.5">
                  <Clock className="w-4 h-4 text-[#005FCC] mt-0.5 shrink-0" />
                  <div>
                    <div className="text-[13px] text-[#64748B]">Pickup Date & Time</div>
                    <div className="font-semibold text-[#101828]">{formatDateTime(booking.pickupAt)}</div>
                  </div>
                </div>
                {booking.returnAt && (
                  <div className="flex items-start gap-2.5">
                    <Clock className="w-4 h-4 text-[#005FCC] mt-0.5 shrink-0" />
                    <div>
                      <div className="text-[13px] text-[#64748B]">Return Date & Time</div>
                      <div className="font-semibold text-[#101828]">{formatDateTime(booking.returnAt)}</div>
                    </div>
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

          {/* Vehicle Information */}
          <SectionCard title="Vehicle Information">
            <div className="flex gap-4 items-center">
              <div className="w-[150px] h-[95px] bg-[#F8FAFC] rounded-lg border border-[#E2E8F0]/70 flex items-center justify-center p-2 shrink-0 overflow-hidden">
                {booking.vehicleImage ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={booking.vehicleImage}
                    alt={`${displayModel(booking.vehicleModel)} cab`}
                    className="max-h-full max-w-full object-contain"
                  />
                ) : (
                  <Car className="w-14 h-14 text-[#CBD5E1]" />
                )}
              </div>
              <div className="min-w-0">
                <span className="text-[11px] font-bold uppercase tracking-wide bg-[#EAF3FF] text-[#005FCC] px-2 py-0.5 rounded">
                  {booking.vehicleCategory}
                </span>
                <h3 className="text-base font-bold text-[#101828] mt-1.5">
                  {displayModel(booking.vehicleModel) || "Cab"} or similar
                </h3>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-1 text-[13px] text-[#475569]">
                  <span className="inline-flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-[#94A3B8]" />
                    {booking.seats || booking.passengers} Seats
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Briefcase className="w-3.5 h-3.5 text-[#94A3B8]" />
                    {booking.luggageCapacity ?? booking.luggage} Bags
                  </span>
                  {booking.vehicleFuelType && (
                    <span className="inline-flex items-center gap-1.5">
                      <Fuel className="w-3.5 h-3.5 text-[#94A3B8]" />
                      {booking.vehicleFuelType}
                    </span>
                  )}
                  {booking.cabIsAC !== null && booking.cabIsAC !== undefined && (
                    <span className="inline-flex items-center gap-1.5">
                      <BadgeCheck className="w-3.5 h-3.5 text-[#94A3B8]" />
                      {booking.cabIsAC ? "AC" : "Non-AC"}
                    </span>
                  )}
                </div>
              </div>
            </div>
            {(booking.driverName || booking.vehicleRegistration) && (
              <div className="mt-4 pt-4 border-t border-[#E2E8F0] grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                {booking.driverName && (
                  <DetailRow
                    label="Driver"
                    value={`${booking.driverName}${booking.driverPhone ? ` · ${booking.driverPhone}` : ""}`}
                  />
                )}
                {booking.vehicleRegistration && (
                  <DetailRow label="Vehicle Number" value={booking.vehicleRegistration} />
                )}
              </div>
            )}
          </SectionCard>

          {/* Traveller Information */}
          <SectionCard title="Traveller Information">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              <DetailRow label="Full Name" value={booking.fullName} />
              <DetailRow label="Email" value={booking.email} />
              <DetailRow label="Mobile" value={booking.phone} />
              <DetailRow label="Booking Date" value={formatDateTime(booking.createdAt)} />
            </div>
            {(booking.pickupAddress || booking.dropAddress) && (
              <div className="mt-4 pt-4 border-t border-[#E2E8F0] space-y-3 text-sm">
                {booking.pickupAddress && (
                  <div className="flex items-start gap-2.5">
                    <MapPin className="w-4 h-4 text-[#005FCC] mt-0.5 shrink-0" />
                    <div>
                      <div className="text-[13px] text-[#64748B]">Pickup Address</div>
                      <div className="font-medium text-[#101828]">{booking.pickupAddress}</div>
                    </div>
                  </div>
                )}
                {booking.dropAddress && (
                  <div className="flex items-start gap-2.5">
                    <MapPin className="w-4 h-4 text-[#94A3B8] mt-0.5 shrink-0" />
                    <div>
                      <div className="text-[13px] text-[#64748B]">Drop Address</div>
                      <div className="font-medium text-[#101828]">{booking.dropAddress}</div>
                    </div>
                  </div>
                )}
              </div>
            )}
            {booking.specialRequests && (
              <div className="mt-4 pt-4 border-t border-[#E2E8F0]">
                <div className="text-[13px] text-[#64748B]">Additional Instructions</div>
                <div className="text-sm font-medium text-[#101828] mt-0.5">{booking.specialRequests}</div>
              </div>
            )}
          </SectionCard>
        </div>

        {/* Right column - Fare, Payment & Actions */}
        <div className="lg:sticky lg:top-24 space-y-4">
          <div className="bg-white rounded-[10px] border border-[#E2E8F0] p-[18px] shadow-sm">
            <h2 className="text-base font-bold text-[#101828] mb-4">Fare Summary</h2>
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
                <span className="text-sm font-bold text-[#101828]">Total Amount</span>
                <span className="text-[22px] font-bold text-[#005FCC] leading-none">
                  {money.format(booking.estimatedFare)}
                </span>
              </div>
              {booking.fareSubtotal != null && booking.fareSubtotal !== subtotal && (
                <div className="flex justify-between text-[13px]">
                  <span className="text-[#64748B]">Fare Subtotal</span>
                  <span className="font-medium text-[#101828]">{money.format(booking.fareSubtotal)}</span>
                </div>
              )}
            </div>
          </div>

          <div className="bg-white rounded-[10px] border border-[#E2E8F0] p-[18px] shadow-sm">
            <h2 className="text-base font-bold text-[#101828] mb-4">Payment Details</h2>
            <div className="space-y-2.5 text-sm">
              <div className="flex justify-between text-[13px]">
                <span className="text-[#64748B]">Booking Amount</span>
                <span className="font-medium text-[#101828]">{money.format(booking.estimatedFare)}</span>
              </div>
              <div className="flex justify-between text-[13px]">
                <span className="text-[#64748B]">Amount Paid</span>
                <span className={`font-semibold ${isPaid ? "text-[#15803D]" : "text-[#101828]"}`}>
                  {money.format(booking.amountPaid)}
                </span>
              </div>
              <div className="flex justify-between text-[13px]">
                <span className="text-[#64748B]">Remaining Balance</span>
                <span className="font-medium text-[#101828]">{money.format(booking.balanceDue)}</span>
              </div>
              <div className="border-t border-[#E2E8F0] pt-3 space-y-2">
                <div className="flex justify-between text-[13px]">
                  <span className="text-[#64748B]">Payment Method</span>
                  <span className="font-medium text-[#101828] capitalize">
                    {booking.paymentMethod || (isPaid ? "Cashfree" : "—")}
                  </span>
                </div>
                <div className="flex justify-between text-[13px]">
                  <span className="text-[#64748B]">Payment Date & Time</span>
                  <span className="font-medium text-[#101828]">{formatDateTime(booking.paidAt)}</span>
                </div>
                <div className="flex justify-between text-[13px]">
                  <span className="text-[#64748B]">Payment Status</span>
                  <span className={`font-semibold ${isPaid ? "text-[#15803D]" : "text-[#B45309]"}`}>
                    {isPaid ? "Paid (Verified)" : statusLabel(booking.paymentStatus)}
                  </span>
                </div>
                {booking.cashfreeOrderId && (
                  <div className="flex justify-between text-[13px] gap-3">
                    <span className="text-[#64748B] shrink-0">Cashfree Order ID</span>
                    <span className="font-medium text-[#101828] text-right break-all">{booking.cashfreeOrderId}</span>
                  </div>
                )}
                {booking.paymentId && (
                  <div className="flex justify-between text-[13px] gap-3">
                    <span className="text-[#64748B] shrink-0">Transaction Ref</span>
                    <span className="font-medium text-[#101828] text-right break-all">{booking.paymentId}</span>
                  </div>
                )}
              </div>
            </div>

            <div className="mt-5 space-y-2.5">
              <a
                href={`/api/user/cab-bookings/${booking._id}/voucher`}
                className={isPaid ? successBtn : primaryBtn}
              >
                <Download className="w-4 h-4" />
                DOWNLOAD BOOKING VOUCHER
              </a>
              {isPaid && (
                <a
                  href={`/api/user/cab-bookings/${booking._id}/invoice`}
                  className={outlineBtn}
                >
                  <FileText className="w-4 h-4" />
                  DOWNLOAD INVOICE
                </a>
              )}
              <Link href="/user/cab-bookings" className={outlineBtn}>
                <Car className="w-4 h-4" />
                VIEW MY BOOKINGS
              </Link>
              <Link
                href={`/traveller/support?booking=${encodeURIComponent(booking.bookingReference)}`}
                className={outlineBtn}
              >
                <Headset className="w-4 h-4" />
                CONTACT SUPPORT
              </Link>
              <Link href="/" className={outlineBtn}>
                <ArrowLeft className="w-4 h-4" />
                BACK TO HOME
              </Link>
            </div>

            <div className="mt-4 space-y-1.5">
              <div className="flex items-center justify-center gap-1.5 text-xs text-[#64748B]">
                <Shield className="w-3.5 h-3.5 text-[#15803D]" />
                <span>All amounts in INR</span>
              </div>
              <div className="flex items-center justify-center gap-1.5 text-xs text-[#64748B]">
                <CreditCard className="w-3.5 h-3.5 text-[#005FCC]" />
                <span>Secured by Cashfree Payments</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>,
  );
}
