"use client";

import { useState, useEffect, useMemo } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Car,
  CalendarDays,
  Clock,
  Check,
  X,
  Users,
  Briefcase,
  Fuel,
  ChevronDown,
  AlertCircle,
  Shield,
  CreditCard,
  Info,
  CheckCircle2,
  ArrowRight,
} from "lucide-react";
import Header from "../../components/Header";

type TripType = "one-way" | "round-trip" | "airport-transfer" | "hourly-rental";

interface Cab {
  _id: string;
  model: string;
  category: string;
  imageUrl: string;
  fuelType: string;
  seats: number;
  luggageCapacity: number;
  baseFare: number;
  perKmRate: number;
  driverAllowance: number;
  taxPercent: number;
}

interface RouteDetails {
  distanceKm: number;
  durationMinutes: number;
}

interface TravellerDetails {
  fullName: string;
  email: string;
  phone: string;
}

interface PickupDropDetails {
  pickupAddress: string;
  dropAddress: string;
  specialRequests: string;
}

const TRIP_LABELS: Record<TripType, string> = {
  "one-way": "Outstation One-Way",
  "round-trip": "Outstation Round Trip",
  "airport-transfer": "Airport Transfer",
  "hourly-rental": "Hourly Rental",
};

const KNOWN_ROUTES: Record<string, { distanceKm: number; durationMinutes: number }> = {
  "mumbai-pune": { distanceKm: 150, durationMinutes: 180 },
  "mumbai-nashik": { distanceKm: 165, durationMinutes: 210 },
  "pune-lonavala": { distanceKm: 65, durationMinutes: 90 },
  "mumbai-shirdi": { distanceKm: 240, durationMinutes: 300 },
  "delhi-jaipur": { distanceKm: 280, durationMinutes: 360 },
  "delhi-agra": { distanceKm: 210, durationMinutes: 270 },
  "delhi-dehradun": { distanceKm: 248, durationMinutes: 330 },
  "dehradun-mussoorie": { distanceKm: 35, durationMinutes: 60 },
  "haridwar-rishikesh": { distanceKm: 25, durationMinutes: 45 },
  "bengaluru-mysuru": { distanceKm: 145, durationMinutes: 180 },
};

function formatTime(value: string) {
  if (!value) return "";
  const [hours, minutes] = value.split(":").map(Number);
  const suffix = hours >= 12 ? "PM" : "AM";
  return `${String(hours % 12 || 12).padStart(2, "0")}:${String(minutes).padStart(2, "0")} ${suffix}`;
}

function formatDisplayDate(value: string) {
  if (!value) return "";
  const [y, m, d] = value.split("-").map(Number);
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${d} ${months[(m || 1) - 1]} ${y}`;
}

function formatDuration(minutes: number) {
  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;
  return [
    hours ? `${hours} hr${hours === 1 ? "" : "s"}` : "",
    remainingMinutes ? `${remainingMinutes} min` : "",
  ]
    .filter(Boolean)
    .join(" ");
}

const money = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

function quoteFor(cab: Cab, distanceKm: number, tripType: TripType) {
  const billedDistance = distanceKm * (tripType === "round-trip" ? 2 : 1);
  const subtotal = Math.round(
    cab.baseFare + billedDistance * cab.perKmRate + cab.driverAllowance
  );
  const tax = Math.round((subtotal * cab.taxPercent) / 100);
  return { billedDistance, subtotal, tax, total: subtotal + tax };
}

function displayModel(model: string) {
  if (!model) return model;
  return model.charAt(0).toUpperCase() + model.slice(1);
}

const inputCls =
  "w-full h-[42px] px-3 rounded-md border border-[#D5DDE7] bg-white text-sm text-[#101828] placeholder:text-[#94A3B8] focus:border-[#005FCC] focus:ring-2 focus:ring-[#005FCC]/15 outline-none transition-shadow";
const labelCls = "block text-[13px] font-medium text-[#334155] mb-1.5";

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

function CabReviewPageContent() {
  const router = useRouter();
  const [cab, setCab] = useState<Cab | null>(null);
  const [route, setRoute] = useState<RouteDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [booking, setBooking] = useState(false);
  const [formError, setFormError] = useState("");

  const [travellerDetails, setTravellerDetails] = useState<TravellerDetails>({
    fullName: "",
    email: "",
    phone: "",
  });

  const [pickupDropDetails, setPickupDropDetails] = useState<PickupDropDetails>({
    pickupAddress: "",
    dropAddress: "",
    specialRequests: "",
  });

  const [couponCode, setCouponCode] = useState("");
  const [couponMessage, setCouponMessage] = useState("");
  const [termsAccepted, setTermsAccepted] = useState(false);

  // Payment return state
  const [paymentReturn, setPaymentReturn] = useState<{
    status: "checking" | "paid" | "pending" | "failed" | "error";
    bookingReference?: string;
    amount?: number;
    message?: string;
  } | null>(null);

  const [params, setParams] = useState<URLSearchParams | null>(null);

  useEffect(() => {
    setParams(new URLSearchParams(window.location.search));
  }, []);

  const tripType = (params?.get("tripType") as TripType) || "one-way";
  const pickupLocation = params?.get("from") || "";
  const dropoffLocation = params?.get("to") || "";
  const pickupDate = params?.get("pickupDate") || "";
  const pickupTime = params?.get("pickupTime") || "";
  const returnDate = params?.get("returnDate") || "";
  const returnTime = params?.get("returnTime") || "";
  const rentalPackage = params?.get("rentalPackage") || "";
  const cabId = params?.get("cabId") || "";
  const returnBookingId = params?.get("cabBookingId") || "";
  const returnOrderId = params?.get("order_id") || "";

  const isPaymentReturn = Boolean(returnBookingId);

  // URLs for navigating back to earlier steps with journey params preserved
  const journeyParams = useMemo(() => {
    const p = new URLSearchParams();
    p.set("tripType", tripType);
    p.set("from", pickupLocation);
    p.set("to", dropoffLocation);
    p.set("pickupDate", pickupDate);
    p.set("pickupTime", pickupTime);
    if (tripType === "round-trip") {
      p.set("returnDate", returnDate);
      p.set("returnTime", returnTime);
    }
    if (tripType === "hourly-rental" && rentalPackage) {
      p.set("rentalPackage", rentalPackage);
    }
    return p;
  }, [tripType, pickupLocation, dropoffLocation, pickupDate, pickupTime, returnDate, returnTime, rentalPackage]);

  // Pre-fill traveller details from the authenticated profile when available
  useEffect(() => {
    if (isPaymentReturn) return;
    fetch("/api/user/profile")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!data) return;
        const name = data?.profile?.name || data?.user?.name || "";
        const email = data?.profile?.email || data?.user?.email || "";
        const phone = data?.user?.mobile || "";
        setTravellerDetails((current) => ({
          fullName: current.fullName || name,
          email: current.email || email,
          phone: current.phone || phone,
        }));
      })
      .catch(() => {});
  }, [isPaymentReturn]);

  useEffect(() => {
    if (!params) return;
    if (isPaymentReturn) {
      verifyReturnedPayment();
    } else {
      loadBookingDetails();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);

  const verifyReturnedPayment = async () => {
    setPaymentReturn({ status: "checking" });
    try {
      const res = await fetch("/api/payments/cashfree/cab/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bookingId: returnBookingId,
          orderId: returnOrderId || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.status === "PAID") {
        setPaymentReturn({
          status: "paid",
          bookingReference: data.bookingReference,
          amount: data.estimatedFare,
        });
      } else if (res.ok) {
        setPaymentReturn({
          status: data.status === "FAILED" ? "failed" : "pending",
          message: `Payment status: ${data.status || "PENDING"}`,
        });
      } else {
        setPaymentReturn({
          status: "error",
          message: data.error || "Could not verify payment status.",
        });
      }
    } catch {
      setPaymentReturn({ status: "error", message: "Network error while verifying payment." });
    }
  };

  const loadBookingDetails = async () => {
    if (!cabId) {
      setError("No cab selected");
      setLoading(false);
      return;
    }

    setLoading(true);
    setError("");

    try {
      const cabResponse = await fetch("/api/cabs");
      if (!cabResponse.ok) {
        throw new Error("Could not load cab details");
      }
      const cabsData = await cabResponse.json();
      const selectedCab = cabsData.find((c: Cab) => c._id === cabId);
      if (!selectedCab) {
        throw new Error("Selected cab not found");
      }
      setCab(selectedCab);

      try {
        const routeResponse = await fetch("/api/cab-route", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ pickupLocation, dropoffLocation }),
        });
        if (routeResponse.ok) {
          setRoute(await routeResponse.json());
        }
      } catch (routeErr) {
        console.warn("Route calculation failed, using fallback:", routeErr);
      }

      if (!route) {
        const routeKey = `${pickupLocation.toLowerCase()}-${dropoffLocation.toLowerCase()}`;
        setRoute(KNOWN_ROUTES[routeKey] || null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load booking details");
    } finally {
      setLoading(false);
    }
  };

  const handleApplyCoupon = () => {
    setCouponMessage("Coupon codes are not supported for cab bookings yet.");
  };

  const formReady = useMemo(() => {
    return (
      travellerDetails.fullName.trim().length > 0 &&
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(travellerDetails.email.trim()) &&
      travellerDetails.phone.trim().length >= 10 &&
      pickupDropDetails.pickupAddress.trim().length > 0 &&
      pickupDropDetails.dropAddress.trim().length > 0
    );
  }, [travellerDetails, pickupDropDetails]);

  const handleContinueToBook = async () => {
    setFormError("");
    if (!termsAccepted) {
      setFormError("Please accept the Terms and Conditions to continue.");
      return;
    }
    if (!formReady) {
      setFormError("Please complete all required traveller and address fields.");
      return;
    }
    if (!cab || !route) {
      setFormError("Booking details are incomplete. Please go back and select a cab again.");
      return;
    }

    setBooking(true);

    try {
      const response = await fetch("/api/cab-bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cabId: cab._id,
          tripType,
          pickupLocation,
          dropoffLocation,
          pickupDate,
          pickupTime,
          returnDate: tripType === "round-trip" ? returnDate : undefined,
          returnTime: tripType === "round-trip" ? returnTime : undefined,
          rentalPackage: tripType === "hourly-rental" ? rentalPackage : undefined,
          fullName: travellerDetails.fullName,
          email: travellerDetails.email,
          phone: travellerDetails.phone,
          pickupAddress: pickupDropDetails.pickupAddress,
          dropAddress: pickupDropDetails.dropAddress,
          specialRequests: pickupDropDetails.specialRequests,
          passengers: cab.seats || 4,
          luggage: cab.luggageCapacity || 2,
        }),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.error || "Could not create booking");
      }

      router.push(`/cabs/booking?id=${encodeURIComponent(data.bookingId)}`);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Could not complete booking");
      setBooking(false);
    }
  };

  const shell = (children: React.ReactNode) => (
    <main className="min-h-screen bg-[#F5F7FA]">
      <Header currentPage="cabs" solidHeader />
      {children}
    </main>
  );

  // ---------- Payment return view ----------
  if (isPaymentReturn) {
    return shell(
      <div className="max-w-[1240px] mx-auto px-4 md:px-6 py-10">
        <div className="max-w-lg mx-auto bg-white rounded-[10px] border border-[#E2E8F0] p-8 text-center">
          {paymentReturn?.status === "checking" && (
            <>
              <div className="w-12 h-12 border-4 border-[#E2E8F0] border-t-[#005FCC] rounded-full animate-spin mx-auto mb-4" />
              <h1 className="text-xl font-bold text-[#101828]">Verifying your payment…</h1>
              <p className="text-sm text-[#64748B] mt-2">Please wait while we confirm your cab booking payment.</p>
            </>
          )}
          {paymentReturn?.status === "paid" && (
            <>
              <CheckCircle2 className="w-14 h-14 text-[#15803D] mx-auto mb-4" />
              <h1 className="text-xl font-bold text-[#101828]">Booking Confirmed</h1>
              <p className="text-sm text-[#64748B] mt-2">
                Your cab booking{paymentReturn.bookingReference ? ` (${paymentReturn.bookingReference})` : ""} has been confirmed
                {paymentReturn.amount ? ` for ${money.format(paymentReturn.amount)}` : ""}.
              </p>
              <div className="mt-6 flex flex-col sm:flex-row gap-3 justify-center">
                {returnBookingId && (
                  <Link
                    href={`/user/cab-bookings/${returnBookingId}`}
                    className="inline-flex items-center justify-center h-11 px-6 rounded-md bg-[#005FCC] hover:bg-[#004EAD] text-white text-sm font-semibold transition-colors"
                  >
                    Booking Details
                  </Link>
                )}
                <Link
                  href="/cabs"
                  className="inline-flex items-center justify-center h-11 px-6 rounded-md border border-[#D5DDE7] bg-white text-[#101828] text-sm font-semibold hover:bg-[#F5F7FA] transition-colors"
                >
                  Book Another Cab
                </Link>
              </div>
            </>
          )}
          {(paymentReturn?.status === "pending" || paymentReturn?.status === "failed" || paymentReturn?.status === "error") && (
            <>
              <AlertCircle className={`w-14 h-14 mx-auto mb-4 ${paymentReturn.status === "failed" ? "text-[#DC2626]" : "text-[#D97706]"}`} />
              <h1 className="text-xl font-bold text-[#101828]">
                {paymentReturn.status === "failed" ? "Payment Failed" : "Payment Pending"}
              </h1>
              <p className="text-sm text-[#64748B] mt-2">
                {paymentReturn.message || "Your payment is still being processed. You can check the status in your bookings."}
              </p>
              <div className="mt-6 flex flex-col sm:flex-row gap-3 justify-center">
                <button
                  onClick={verifyReturnedPayment}
                  className="inline-flex items-center justify-center h-11 px-6 rounded-md bg-[#005FCC] hover:bg-[#004EAD] text-white text-sm font-semibold transition-colors"
                >
                  Check Status Again
                </button>
                <Link
                  href={returnBookingId ? `/user/cab-bookings?booking=${returnBookingId}` : "/user/cab-bookings"}
                  className="inline-flex items-center justify-center h-11 px-6 rounded-md border border-[#D5DDE7] bg-white text-[#101828] text-sm font-semibold hover:bg-[#F5F7FA] transition-colors"
                >
                  View My Bookings
                </Link>
              </div>
            </>
          )}
        </div>
      </div>
    );
  }

  if (loading) {
    return shell(
      <div className="max-w-[1240px] mx-auto px-4 md:px-6 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_360px] gap-5">
          <div className="space-y-4">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="bg-white rounded-[10px] border border-[#E2E8F0] p-[18px] h-[160px] animate-pulse" />
            ))}
          </div>
          <div className="bg-white rounded-[10px] border border-[#E2E8F0] p-5 h-[380px] animate-pulse hidden lg:block" />
        </div>
      </div>
    );
  }

  if (error || !cab || !route) {
    return shell(
      <div className="max-w-[1240px] mx-auto px-4 md:px-6 py-8">
        <div className="bg-red-50 border border-red-200 rounded-[10px] p-6 text-center max-w-lg mx-auto">
          <p className="text-[#DC2626] font-medium">{error || "Could not load booking details"}</p>
          <button
            onClick={() => router.push("/cabs")}
            className="mt-4 text-[#005FCC] hover:underline font-semibold text-sm"
          >
            Back to search
          </button>
        </div>
      </div>
    );
  }

  const quote = quoteFor(cab, route.distanceKm, tripType);
  const totalPayable = quote.total;

  const steps = [
    { label: "Search", href: `/cabs?${journeyParams.toString()}`, done: true },
    { label: "Select Cab", href: `/cabs/listing?${journeyParams.toString()}`, done: true },
    { label: "Review", href: null, done: false },
  ];

  return shell(
    <div className="max-w-[1240px] mx-auto px-4 md:px-6 pt-5 md:pt-6 pb-10">
      {/* Heading */}
      <h1 className="text-[26px] md:text-[28px] font-bold text-[#101828] leading-tight">
        Review Your Cab Booking
      </h1>
      <p className="text-sm text-[#64748B] mt-1.5">
        Review your trip details and provide your information to continue.
      </p>

      {/* Progress indicator */}
      <div className="flex items-center justify-center gap-0 mt-6 mb-6 max-w-[520px] mx-auto">
        {steps.map((step, index) => (
          <div key={step.label} className="flex items-center flex-1 last:flex-none">
            <div className="flex flex-col items-center gap-1.5 shrink-0">
              {step.href ? (
                <a
                  href={step.href}
                  className="w-7 h-7 rounded-full bg-[#005FCC] flex items-center justify-center hover:bg-[#004EAD] transition-colors"
                  aria-label={`Go to ${step.label}`}
                >
                  <Check className="w-3.5 h-3.5 text-white" />
                </a>
              ) : (
                <span className="w-7 h-7 rounded-full bg-[#005FCC] flex items-center justify-center text-white text-xs font-bold">
                  3
                </span>
              )}
              <span
                className={`text-xs ${step.done ? "text-[#64748B]" : "text-[#005FCC] font-semibold"}`}
              >
                {step.label}
              </span>
            </div>
            {index < steps.length - 1 && (
              <div className="flex-1 h-px bg-[#005FCC]/40 mx-3 mb-5" />
            )}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_360px] gap-5 items-start">
        {/* Left column */}
        <div className="min-w-0 space-y-4">
          {/* Selected Cab */}
          <SectionCard title="Selected Cab">
            <div className="flex gap-4 items-center">
              <div className="w-[150px] h-[95px] bg-[#F8FAFC] rounded-lg border border-[#E2E8F0]/70 flex items-center justify-center p-2 shrink-0 overflow-hidden">
                {cab.imageUrl ? (
                  <img
                    src={cab.imageUrl}
                    alt={`${displayModel(cab.model)} cab`}
                    className="max-h-full max-w-full object-contain"
                  />
                ) : (
                  <Car className="w-14 h-14 text-[#CBD5E1]" />
                )}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[11px] font-bold uppercase tracking-wide bg-[#EAF3FF] text-[#005FCC] px-2 py-0.5 rounded">
                    {cab.category}
                  </span>
                </div>
                <h3 className="text-lg font-bold text-[#101828] mt-1.5 truncate">
                  {displayModel(cab.model)} or similar
                </h3>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-1.5 text-[13px] text-[#475569]">
                  <span className="inline-flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-[#94A3B8]" />
                    {cab.seats} Seats
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Briefcase className="w-3.5 h-3.5 text-[#94A3B8]" />
                    {cab.luggageCapacity} Bags
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Fuel className="w-3.5 h-3.5 text-[#94A3B8]" />
                    {cab.fuelType}
                  </span>
                </div>
              </div>
            </div>
          </SectionCard>

          {/* Trip Details */}
          <SectionCard title="Trip Details">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              {/* Timeline */}
              <div>
                <div className="flex gap-3">
                  <div className="flex flex-col items-center">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#005FCC] mt-1.5 shrink-0" />
                    <span className="flex-1 w-px bg-[#D5DDE7] my-1" />
                    <span className="w-2.5 h-2.5 rounded-full bg-[#94A3B8] shrink-0" />
                  </div>
                  <div className="flex-1 min-w-0 space-y-4">
                    <div>
                      <div className="text-[15px] font-semibold text-[#101828] truncate">
                        {pickupLocation}
                      </div>
                      <div className="text-xs text-[#64748B]">Pickup</div>
                    </div>
                    <div>
                      <div className="text-[15px] font-semibold text-[#101828] truncate">
                        {dropoffLocation}
                      </div>
                      <div className="text-xs text-[#64748B]">Drop</div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Schedule */}
              <div className="space-y-3 text-sm">
                <div className="flex items-start gap-2.5">
                  <CalendarDays className="w-4 h-4 text-[#005FCC] mt-0.5 shrink-0" />
                  <div>
                    <div className="text-[13px] text-[#64748B]">Pickup Date</div>
                    <div className="font-semibold text-[#101828]">{formatDisplayDate(pickupDate)}</div>
                  </div>
                </div>
                <div className="flex items-start gap-2.5">
                  <Clock className="w-4 h-4 text-[#005FCC] mt-0.5 shrink-0" />
                  <div>
                    <div className="text-[13px] text-[#64748B]">Pickup Time</div>
                    <div className="font-semibold text-[#101828]">{formatTime(pickupTime)}</div>
                  </div>
                </div>
                <div>
                  <div className="text-[13px] text-[#64748B]">Trip Type</div>
                  <div className="font-semibold text-[#101828]">{TRIP_LABELS[tripType]}</div>
                </div>
                {tripType === "round-trip" && (
                  <div className="pt-2 border-t border-[#E2E8F0]">
                    <div className="text-[13px] text-[#64748B]">Return</div>
                    <div className="font-semibold text-[#101828]">
                      {formatDisplayDate(returnDate)} · {formatTime(returnTime)}
                    </div>
                  </div>
                )}
                {tripType === "hourly-rental" && rentalPackage && (
                  <div>
                    <div className="text-[13px] text-[#64748B]">Rental Package</div>
                    <div className="font-semibold text-[#101828]">{rentalPackage}</div>
                  </div>
                )}
              </div>
            </div>

            {/* Meta strip */}
            <div className="mt-4 pt-3 border-t border-[#E2E8F0] flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[13px] text-[#475569]">
              <span>
                Distance: <span className="font-semibold text-[#101828]">{route.distanceKm} km</span>
              </span>
              <span className="text-[#D5DDE7]">|</span>
              <span>
                Duration: <span className="font-semibold text-[#101828]">{formatDuration(route.durationMinutes)}</span>
              </span>
              <span className="text-[#D5DDE7]">|</span>
              <span>
                Billed: <span className="font-semibold text-[#101828]">{quote.billedDistance} km</span>
              </span>
              <span className="text-[#D5DDE7]">|</span>
              <span>
                Per km: <span className="font-semibold text-[#101828]">₹{cab.perKmRate}</span>
              </span>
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
                  {quote.billedDistance} km journey distance
                </p>
                <p className="flex items-center gap-2">
                  <Check className="w-3.5 h-3.5 text-[#15803D] shrink-0" />
                  Per-kilometre fare of ₹{cab.perKmRate}/km
                </p>
                {cab.driverAllowance > 0 && (
                  <p className="flex items-center gap-2">
                    <Check className="w-3.5 h-3.5 text-[#15803D] shrink-0" />
                    Driver allowance of {money.format(cab.driverAllowance)}
                  </p>
                )}
                {cab.taxPercent > 0 && (
                  <p className="flex items-center gap-2">
                    <Check className="w-3.5 h-3.5 text-[#15803D] shrink-0" />
                    Government taxes ({cab.taxPercent}%)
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

          {/* Traveller Details */}
          <SectionCard title="Traveller Details">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className={labelCls} htmlFor="fullName">
                  Full Name <span className="text-[#DC2626]">*</span>
                </label>
                <input
                  id="fullName"
                  type="text"
                  value={travellerDetails.fullName}
                  onChange={(e) => setTravellerDetails({ ...travellerDetails, fullName: e.target.value })}
                  className={inputCls}
                  placeholder="Enter your full name"
                  autoComplete="name"
                />
              </div>
              <div>
                <label className={labelCls} htmlFor="email">
                  Email Address <span className="text-[#DC2626]">*</span>
                </label>
                <input
                  id="email"
                  type="email"
                  value={travellerDetails.email}
                  onChange={(e) => setTravellerDetails({ ...travellerDetails, email: e.target.value })}
                  className={inputCls}
                  placeholder="Enter your email"
                  autoComplete="email"
                />
              </div>
              <div className="sm:col-span-2">
                <label className={labelCls} htmlFor="phone">
                  Mobile Number <span className="text-[#DC2626]">*</span>
                </label>
                <input
                  id="phone"
                  type="tel"
                  value={travellerDetails.phone}
                  onChange={(e) => setTravellerDetails({ ...travellerDetails, phone: e.target.value })}
                  className={inputCls}
                  placeholder="Enter your mobile number"
                  autoComplete="tel"
                />
              </div>
            </div>
          </SectionCard>

          {/* Pickup and Drop Details */}
          <SectionCard title="Pickup and Drop Details">
            <div className="space-y-3">
              <div>
                <label className={labelCls} htmlFor="pickupAddress">
                  Pickup Address ({pickupLocation || "Pickup"}) <span className="text-[#DC2626]">*</span>
                </label>
                <input
                  id="pickupAddress"
                  type="text"
                  value={pickupDropDetails.pickupAddress}
                  onChange={(e) => setPickupDropDetails({ ...pickupDropDetails, pickupAddress: e.target.value })}
                  className={inputCls}
                  placeholder="Enter complete pickup address"
                  autoComplete="street-address"
                />
              </div>
              <div>
                <label className={labelCls} htmlFor="dropAddress">
                  Drop Address ({dropoffLocation || "Drop"}) <span className="text-[#DC2626]">*</span>
                </label>
                <input
                  id="dropAddress"
                  type="text"
                  value={pickupDropDetails.dropAddress}
                  onChange={(e) => setPickupDropDetails({ ...pickupDropDetails, dropAddress: e.target.value })}
                  className={inputCls}
                  placeholder="Enter complete drop address"
                  autoComplete="street-address"
                />
              </div>
              <div className="pt-3 border-t border-[#E2E8F0]">
                <label className={labelCls} htmlFor="specialRequests">
                  Special Requests (Optional)
                </label>
                <textarea
                  id="specialRequests"
                  value={pickupDropDetails.specialRequests}
                  onChange={(e) => setPickupDropDetails({ ...pickupDropDetails, specialRequests: e.target.value })}
                  rows={3}
                  className="w-full px-3 py-2.5 rounded-md border border-[#D5DDE7] bg-white text-sm text-[#101828] placeholder:text-[#94A3B8] focus:border-[#005FCC] focus:ring-2 focus:ring-[#005FCC]/15 outline-none transition-shadow resize-y min-h-[80px]"
                  placeholder="Any special requests for the driver"
                />
              </div>
            </div>
          </SectionCard>

          {/* Terms */}
          <label className="flex items-start gap-3 p-4 bg-white rounded-[10px] border border-[#E2E8F0] cursor-pointer hover:border-[#005FCC]/40 transition-colors">
            <input
              type="checkbox"
              checked={termsAccepted}
              onChange={(e) => setTermsAccepted(e.target.checked)}
              className="mt-0.5 w-4 h-4 accent-[#005FCC] cursor-pointer"
            />
            <span className="text-[13px] text-[#475569] leading-relaxed">
              I agree to the{" "}
              <a href="/terms-and-conditions" target="_blank" rel="noreferrer" className="text-[#005FCC] font-semibold hover:underline">
                Terms and Conditions
              </a>{" "}
              and the applicable{" "}
              <a href="/cancellation-policy" target="_blank" rel="noreferrer" className="text-[#005FCC] font-semibold hover:underline">
                Cancellation Policy
              </a>
              .
            </span>
          </label>

          {formError && (
            <p className="flex items-center gap-2 text-[13px] text-[#DC2626] font-medium">
              <AlertCircle className="w-4 h-4 shrink-0" />
              {formError}
            </p>
          )}
        </div>

        {/* Right column - Fare Breakup */}
        <div className="lg:sticky lg:top-24">
          <div className="bg-white rounded-[10px] border border-[#E2E8F0] p-[18px] shadow-sm">
            <h2 className="text-base font-bold text-[#101828] mb-4">Fare Breakup</h2>
            <div className="space-y-2.5 text-sm">
              <div className="flex justify-between text-[13px]">
                <span className="text-[#64748B]">Base Fare</span>
                <span className="font-medium text-[#101828]">{money.format(cab.baseFare)}</span>
              </div>
              <div className="flex justify-between text-[13px]">
                <span className="text-[#64748B]">
                  Distance ({quote.billedDistance} km)
                </span>
                <span className="font-medium text-[#101828]">
                  {money.format(quote.billedDistance * cab.perKmRate)}
                </span>
              </div>
              {cab.driverAllowance > 0 && (
                <div className="flex justify-between text-[13px]">
                  <span className="text-[#64748B]">Driver Allowance</span>
                  <span className="font-medium text-[#101828]">{money.format(cab.driverAllowance)}</span>
                </div>
              )}
              <div className="flex justify-between text-[13px]">
                <span className="text-[#64748B]">Taxes and Fees</span>
                <span className="font-medium text-[#101828]">{money.format(quote.tax)}</span>
              </div>
              <div className="border-t border-[#E2E8F0] pt-3 flex justify-between items-baseline">
                <span className="text-sm font-bold text-[#101828]">Total Payable</span>
                <span className="text-[22px] font-bold text-[#005FCC] leading-none">
                  {money.format(totalPayable)}
                </span>
              </div>
            </div>

            {/* Coupon */}
            <div className="mt-5 pt-4 border-t border-[#E2E8F0]">
              <label className="block text-[13px] font-medium text-[#334155] mb-2">
                Have a Coupon?
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={couponCode}
                  onChange={(e) => {
                    setCouponCode(e.target.value);
                    setCouponMessage("");
                  }}
                  className={`${inputCls} flex-1`}
                  placeholder="Enter coupon code"
                />
                <button
                  onClick={handleApplyCoupon}
                  disabled={!couponCode.trim()}
                  className="h-[42px] px-4 rounded-md bg-[#005FCC] hover:bg-[#004EAD] text-white text-[13px] font-semibold transition-colors disabled:bg-[#E2E8F0] disabled:text-[#94A3B8] disabled:cursor-not-allowed"
                >
                  Apply
                </button>
              </div>
              {couponMessage && (
                <p className="mt-2 text-xs text-[#B45309] flex items-center gap-1.5">
                  <Info className="w-3.5 h-3.5 shrink-0" />
                  {couponMessage}
                </p>
              )}
            </div>

            {/* Continue to Book */}
            <button
              onClick={handleContinueToBook}
              disabled={booking}
              className="w-full mt-5 h-[44px] rounded-md bg-[#005FCC] hover:bg-[#004EAD] text-white text-sm font-semibold transition-colors disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2"
            >
              {booking ? (
                <>
                  <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  Processing...
                </>
              ) : (
                <>
                  <CreditCard className="w-4 h-4" />
                  CONTINUE TO BOOK
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
            {!termsAccepted && !booking && (
              <p className="mt-2 text-center text-xs text-[#94A3B8]">
                Accept the terms above to continue
              </p>
            )}

            <div className="mt-4 flex items-center justify-center gap-1.5 text-xs text-[#64748B]">
              <Shield className="w-3.5 h-3.5 text-[#15803D]" />
              <span>Subject to verified cab availability</span>
            </div>
            <div className="mt-1.5 flex items-center justify-center gap-1.5 text-xs text-[#64748B]">
              <CreditCard className="w-3.5 h-3.5 text-[#005FCC]" />
              <span>Secure payment via Cashfree</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function CabReviewPage() {
  return <CabReviewPageContent />;
}
