"use client";

import { load } from "@cashfreepayments/cashfree-js";
import {
  Accessibility,
  AlertCircle,
  ArrowLeft,
  Baby,
  BedDouble,
  Building2,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  Clock3,
  FileCheck2,
  FileText,
  Headset,
  IdCard,
  Info,
  LockKeyhole,
  MapPin,
  Moon,
  PawPrint,
  Percent,
  ShieldCheck,
  Star,
  Users,
  Wine,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import Header from "../../components/Header";
import BookingAuthModal from "../../components/BookingAuthModal";
import { checkBookingSession } from "../../components/bookingReviewClient";
import styles from "./ReviewBooking.module.css";

type BookingQuote = {
  property: {
    id: string;
    type: "hotel" | "homestay";
    name: string;
    category?: string;
    starCategory?: number;
    rating?: number;
    reviewCount?: number;
    location?: string;
    address?: string;
    images: string[];
    checkInTime?: string;
    checkOutTime?: string;
    policies: Record<string, string | string[] | null>;
    requiredPoliciesMissing: string[];
  };
  room: {
    id: string;
    name: string;
    bedType?: string;
    size?: number;
    maxGuests?: number;
    roomView?: string;
    mealPlan?: string;
    amenities: string[];
    images: string[];
    cancellationPolicy?: string;
  };
  rooms?: Array<{
    id: string;
    name: string;
    bedType?: string;
    size?: number;
    maxGuests?: number;
    roomView?: string;
    mealPlan?: string;
    amenities: string[];
    images: string[];
    nightlyRate: number;
    roomCount: number;
    isEntireProperty?: boolean;
  }>;
  selection: {
    propertyType: "hotel" | "homestay";
    propertyId: string;
    roomId: string;
    checkIn: string;
    checkOut: string;
    rooms: number;
    guests: number;
    roomItems?: Array<{ roomId: string; roomCount: number }>;
    nights: number;
  };
  pricing: {
    currency: "INR";
    nightlyRate: number;
    roomCount: number;
    nights: number;
    originalAccommodation?: number;
    accommodation: number;
    taxes: number;
    taxBreakdown?: {
      totalTax: number;
      components: Array<{
        rate: number;
        label: string;
        taxableAmount: number;
        taxAmount: number;
      }>;
    };
    roomCharges?: Array<{
      roomId: string;
      name: string;
      nightlyRate: number;
      roomCount: number;
      nights: number;
      originalAmount: number;
      discountAmount: number;
      amount: number;
      dealTitle?: string;
      taxBreakdown: {
        totalTax: number;
        components: Array<{
          rate: number;
          label: string;
          taxableAmount: number;
          taxAmount: number;
        }>;
      };
    }>;
    taxConfigVersion?: string;
    calculatedAt?: string;
    otherCharges: number;
    discount: number;
    additionalCharges: number;
    total: number;
    fullPaymentAmount: number;
    advancePaymentAmount: number | null;
    balanceAtProperty: number | null;
  };
  appliedDeal?: {
    dealId: string;
    title: string;
    discountType: "percentage" | "fixed" | "free_night";
    discountValue: number;
    discountAmount: number;
    freeNightConfig?: {
      paidNights: number;
      freeNights: number;
      applicationMode: "once" | "repeat";
      minimumEligibleStay: number;
    } | null;
    paidNights?: number;
    freeNights?: number;
    complimentaryDates?: string[];
    nightlyBreakdown?: Array<{
      date: string;
      rate: number;
      isFree: boolean;
      discount: number;
    }>;
    bookingEndDate: string;
    stayStartDate: string;
    stayEndDate: string;
  } | null;
  guestDetails: {
    name: string;
    email: string;
    phone: string;
    specialRequests: string;
  };
  paymentOption: "full" | "commission";
  policyVersion: string;
  priceChanged: boolean;
  checkoutStarted: boolean;
  returnPath: string;
  requiresAuth?: boolean;
  cancellationPolicy?: {
    policyId: string;
    version: string;
    title: string;
    thresholdHours: number;
    rules: Array<{ thresholdHours: number; chargePercentage: number; label: string }>;
    conditions: string[];
    summary: string;
    effectiveFrom: string;
  };
};

type GuestDetails = BookingQuote["guestDetails"];

const currency = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

function formatDate(value: string, options: Intl.DateTimeFormatOptions = {}) {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day)).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
    ...options,
  });
}

function isGuestDetailsValid(details: GuestDetails) {
  const phoneDigits = details.phone.replace(/\D/g, "");
  return (
    details.name.trim().length >= 2 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(details.email.trim()) &&
    phoneDigits.length >= 7 &&
    phoneDigits.length <= 15
  );
}

export default function BookingReviewPage() {
  const router = useRouter();
  const [quote, setQuote] = useState<BookingQuote | null>(null);
  const [guestDetails, setGuestDetails] = useState<GuestDetails>({
    name: "",
    email: "",
    phone: "",
    specialRequests: "",
  });
  const [paymentOption, setPaymentOption] = useState<"full" | "commission">("full");
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [showDetailedPolicies, setShowDetailedPolicies] = useState(false);
  const [showMustReadRules, setShowMustReadRules] = useState(false);
  const [showAllPolicies, setShowAllPolicies] = useState(false);
  const [showTaxBreakdown, setShowTaxBreakdown] = useState(true);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [returnPath, setReturnPath] = useState("/hotels");
  const [scrollMode, setScrollMode] = useState<"columns" | "page">("columns");

  const loadQuote = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/booking-review", {
        cache: "no-store",
        credentials: "include",
      });
      const data = await response.json();
      if (!response.ok || !data.quote) {
        setError(data.error || "Your booking review could not be loaded.");
        if (data.returnPath) setReturnPath(data.returnPath);
        return;
      }
      setQuote(data.quote);
      setReturnPath(data.quote.returnPath);
      setGuestDetails(data.quote.guestDetails);
      setPaymentOption(data.quote.paymentOption);

      if (!data.quote.guestDetails.name || !data.quote.guestDetails.email) {
        const profileResponse = await fetch("/api/auth/user-profile", {
          credentials: "include",
          cache: "no-store",
        });
        if (profileResponse.ok) {
          const profile = await profileResponse.json();
          setGuestDetails((current) => ({
            ...current,
            name: current.name || profile.name || "",
            email: current.email || profile.email || "",
            phone: current.phone || profile.mobile || "",
          }));
        }
      }
    } catch {
      setError("We could not connect to load your booking. Please retry.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadQuote();
  }, [loadQuote]);

  const [headerHeight, setHeaderHeight] = useState(0);

  useEffect(() => {
    let observedHeader: Element | null = null;
    const resizeObserver = new ResizeObserver(() => {
      setHeaderHeight(observedHeader?.getBoundingClientRect().height || 0);
    });
    const syncHeader = () => {
      const header = document.querySelector("header");
      if (header !== observedHeader) {
        if (observedHeader) resizeObserver.unobserve(observedHeader);
        observedHeader = header;
        if (header) resizeObserver.observe(header);
      }
      setHeaderHeight(header?.getBoundingClientRect().height || 0);
    };
    syncHeader();
    const mutationObserver = new MutationObserver(syncHeader);
    mutationObserver.observe(document.body, { childList: true, subtree: true });
    window.addEventListener("resize", syncHeader);
    return () => {
      mutationObserver.disconnect();
      resizeObserver.disconnect();
      window.removeEventListener("resize", syncHeader);
    };
  }, []);

  useEffect(() => {
    if (!quote || loading || quote.checkoutStarted || quote.requiresAuth) return;
    const timer = window.setTimeout(() => {
      void saveReviewChanges(false);
    }, 700);
    return () => window.clearTimeout(timer);
    // Persist edited guest details across refreshes without putting them in the URL.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [guestDetails, paymentOption, quote, loading]);

  const amountPayableNow =
    paymentOption === "commission"
      ? quote?.pricing.advancePaymentAmount ?? 0
      : quote?.pricing.fullPaymentAmount ?? 0;
  const remainingAtProperty =
    paymentOption === "commission"
      ? quote?.pricing.balanceAtProperty ?? 0
      : 0;
  const guestValid = isGuestDetailsValid(guestDetails);
  const missingPolicies = quote?.property.requiredPoliciesMissing || [];
  // When the booking intent has no authenticated owner the API hides guest data
  // and flags the review so the visitor must authenticate before continuing.
  const requiresAuth = Boolean(quote?.requiresAuth);

  // The booking intent may have been created before the access token expired.
  // Ask the session endpoint once — it renews short-lived tokens server-side —
  // and reload the quote before falling back to the login modal.
  const authRetryAttempted = useRef(false);
  useEffect(() => {
    if (!requiresAuth || authRetryAttempted.current) return;
    authRetryAttempted.current = true;
    void checkBookingSession().then((session) => {
      if (session.authenticated) void loadQuote();
    });
  }, [requiresAuth, loadQuote]);

  const computedDateLabels = useMemo(() => {
    if (!quote) return null;
    return {
      checkIn: formatDate(quote.selection.checkIn, { weekday: "long" }),
      checkOut: formatDate(quote.selection.checkOut, { weekday: "long" }),
    };
  }, [quote]);

  async function saveReviewChanges(showErrors: boolean) {
    if (!quote) return false;
    setSaving(true);
    try {
      const response = await fetch("/api/booking-review", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ guestDetails, paymentOption }),
      });
      const data = await response.json();
      if (!response.ok || !data.quote) {
        if (showErrors) setError(data.error || "Unable to save your booking details.");
        return false;
      }
      return true;
    } catch {
      if (showErrors) setError("Unable to save your booking details. Please try again.");
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function acceptUpdatedPrice() {
    setSaving(true);
    setError("");
    try {
      const response = await fetch("/api/booking-review", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ acceptUpdatedPrice: true }),
      });
      const data = await response.json();
      if (!response.ok || !data.quote) {
        setError(data.error || "The updated price could not be accepted.");
        return;
      }
      setQuote(data.quote);
    } catch {
      setError("The updated price could not be accepted. Please retry.");
    } finally {
      setSaving(false);
    }
  }

  async function proceedToPayment() {
    if (!quote || processing) return;
    if (requiresAuth) {
      setError("Please log in to continue your booking.");
      return;
    }
    setError("");
    if (!guestValid) {
      setError("Enter a valid guest name, email address, and mobile number.");
      return;
    }
    if (!termsAccepted) {
      setError("Please accept the applicable booking terms and property policies.");
      return;
    }
    if (quote.priceChanged) {
      setError("Please review and accept the updated booking amount before paying.");
      return;
    }
    if (missingPolicies.length > 0) {
      setError(`Payment is unavailable because the property is missing its ${missingPolicies.join(", ")}.`);
      return;
    }

    setProcessing(true);
    try {
      const saved = await saveReviewChanges(true);
      if (!saved) return;

      const bookingResponse = await fetch("/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          guestDetails,
          paymentOption,
          acceptedTerms: true,
          acceptedPolicyVersion: quote.policyVersion,
        }),
      });
      const booking = await bookingResponse.json();
      if (!bookingResponse.ok || !booking._id) {
        if (booking.code === "PRICE_CHANGED") {
          setError(booking.error || "The price changed. Review the new amount before continuing.");
          await loadQuote();
          return;
        }
        if (booking.returnPath) setReturnPath(booking.returnPath);
        throw new Error(booking.error || "We could not create your pending booking.");
      }
      setQuote((current) => current ? { ...current, checkoutStarted: true } : current);

      const orderResponse = await fetch("/api/payments/cashfree", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ bookingId: booking._id }),
      });
      const order = await orderResponse.json();
      if (!orderResponse.ok) {
        throw new Error(order.error || "We could not initialize secure payment.");
      }
      if (order.mock && order.redirectUrl) {
        window.location.assign(order.redirectUrl);
        return;
      }
      if (!order.paymentSessionId) {
        throw new Error("Cashfree did not return a payment session. Please retry.");
      }

      const cashfree = await load({
        mode: (process.env.NEXT_PUBLIC_CASHFREE_ENV === "production"
          ? "production"
          : "sandbox") as "sandbox" | "production",
      });
      if (!cashfree) throw new Error("Secure payment checkout could not be loaded.");
      await cashfree.checkout({
        paymentSessionId: order.paymentSessionId,
        redirectTarget: "_self",
      });
    } catch (paymentError) {
      setError(
        paymentError instanceof Error
          ? paymentError.message
          : "Payment could not be started. Please retry.",
      );
    } finally {
      setProcessing(false);
    }
  }

  function updateGuestField(field: keyof GuestDetails, value: string) {
    setGuestDetails((current) => ({ ...current, [field]: value }));
  }

  function payButton(disabled = false, compact = false) {
    return (
      <button
        type="button"
        className={styles.payButton}
        onClick={() => void proceedToPayment()}
        disabled={
          disabled ||
          processing ||
          saving ||
          !termsAccepted ||
          !guestValid ||
          !quote ||
          quote.priceChanged ||
          missingPolicies.length > 0
        }
      >
        <LockKeyhole size={18} aria-hidden="true" />
        <span>
          {processing
            ? "Preparing secure payment..."
            : compact
              ? `Proceed to Pay ${currency.format(amountPayableNow)}`
              : `Proceed to Pay ${currency.format(amountPayableNow)}`}
        </span>
      </button>
    );
  }

  if (loading) {
    return (
      <main className={styles.page} style={{ paddingTop: headerHeight }}>
        <Header solidHeader forceBlackText />
        <div className={styles.loadingState} role="status">
          <span className={styles.spinner} />
          <p>Loading your current property and booking quote...</p>
        </div>
      </main>
    );
  }

  if (!quote) {
    return (
      <main className={styles.page} style={{ paddingTop: headerHeight }}>
        <Header solidHeader forceBlackText />
        <div className={styles.errorState}>
          <AlertCircle size={28} aria-hidden="true" />
          <h1>Booking review unavailable</h1>
          <p>{error || "Return to the property and start your booking review again."}</p>
          <Link className={styles.secondaryButton} href={returnPath}>
            <ArrowLeft size={16} /> Back to property
          </Link>
        </div>
      </main>
    );
  }

  const propertyImage = quote.property.images[0];
  const propertyPolicy = quote.property.policies;

  const roomItems: NonNullable<BookingQuote["rooms"]> =
    quote.rooms && quote.rooms.length > 0
      ? quote.rooms
      : [
          {
            id: quote.room.id,
            name: quote.room.name,
            bedType: quote.room.bedType,
            size: quote.room.size,
            maxGuests: quote.room.maxGuests,
            roomView: quote.room.roomView,
            mealPlan: quote.room.mealPlan,
            amenities: quote.room.amenities,
            images: quote.room.images,
            nightlyRate: quote.pricing.nightlyRate,
            roomCount: quote.selection.rooms,
          },
        ];

  const roomCharges =
    quote.pricing.roomCharges && quote.pricing.roomCharges.length > 0
      ? quote.pricing.roomCharges
      : [
          {
            roomId: quote.room.id,
            name: quote.room.name,
            nightlyRate: quote.pricing.nightlyRate,
            roomCount: quote.selection.rooms,
            nights: quote.selection.nights,
            originalAmount:
              quote.pricing.originalAccommodation ?? quote.pricing.accommodation,
            discountAmount: quote.pricing.discount,
            amount: quote.pricing.accommodation,
            dealTitle: quote.appliedDeal?.title,
            taxBreakdown: quote.pricing.taxBreakdown ?? {
              totalTax: quote.pricing.taxes,
              components: [],
            },
          },
        ];

  const taxComponentsByRate = new Map<
    number,
    { label: string; taxableAmount: number; taxAmount: number }
  >();
  for (const charge of roomCharges) {
    for (const component of charge.taxBreakdown?.components ?? []) {
      const existing = taxComponentsByRate.get(component.rate);
      if (existing) {
        existing.taxableAmount += component.taxableAmount;
        existing.taxAmount += component.taxAmount;
      } else {
        taxComponentsByRate.set(component.rate, {
          label: component.label,
          taxableAmount: component.taxableAmount,
          taxAmount: component.taxAmount,
        });
      }
    }
  }
  const taxComponents = [...taxComponentsByRate.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([rate, value]) => ({ rate, ...value }));
  const accommodationTaxTotal =
    taxComponents.reduce((sum, component) => sum + component.taxAmount, 0) ||
    quote.pricing.taxes;
  const platformFeeTotal = quote.pricing.otherCharges;
  const additionalChargesTotal = quote.pricing.additionalCharges;
  const taxesAndChargesTotal =
    accommodationTaxTotal + platformFeeTotal + additionalChargesTotal;

  return (
    <main
      className={`${styles.page} ${scrollMode === "columns" ? styles.dualScroll : ""}`}
      style={{ paddingTop: headerHeight }}
    >
      <Header solidHeader forceBlackText />
      <div className={styles.progressWrap}>
        <ol className={styles.progress} aria-label="Booking progress">
          <li className={styles.progressStepDone}>
            <span className={styles.progressBadge} aria-hidden="true">
              <Check size={16} />
            </span>
            <span className={styles.progressLabel}>Room Selection</span>
            <span className={styles.progressStatus}>Completed</span>
          </li>
          <li className={styles.progressStepDone}>
            <span className={styles.progressBadge} aria-hidden="true">
              <Check size={16} />
            </span>
            <span className={styles.progressLabel}>Guest Details</span>
            <span className={styles.progressStatus}>Completed</span>
          </li>
          <li className={styles.progressStepActive} aria-current="step">
            <span className={styles.progressBadge} aria-hidden="true">3</span>
            <span className={styles.progressLabel}>Payment</span>
            <span className={styles.progressStatus}>Current step</span>
          </li>
        </ol>
      </div>

      <div className={styles.container}>
        <nav className={styles.breadcrumb} aria-label="Breadcrumb">
          <Link href="/">Home</Link>
          <ChevronRight size={13} aria-hidden="true" />
          <Link href={quote.property.type === "homestay" ? "/homestays" : "/hotels"}>
            {quote.property.type === "homestay" ? "Homestays" : "Hotels"}
          </Link>
          <ChevronRight size={13} aria-hidden="true" />
          <span aria-current="page">Review Your Booking</span>
        </nav>
        <Link className={styles.backLink} href={returnPath}>
          <ArrowLeft size={16} aria-hidden="true" /> Back to Property
        </Link>
        <div className={styles.heading}>
          <div className={styles.headingText}>
            <h1>Review Your Booking</h1>
            <p>Please review your booking details and complete the payment.</p>
          </div>
          <div
            className={styles.scrollModeToggle}
            role="group"
            aria-label="Page scroll mode"
          >
            <button
              type="button"
              className={scrollMode === "columns" ? styles.scrollModeActive : ""}
              aria-pressed={scrollMode === "columns"}
              onClick={() => setScrollMode("columns")}
            >
              Column scroll
            </button>
            <button
              type="button"
              className={scrollMode === "page" ? styles.scrollModeActive : ""}
              aria-pressed={scrollMode === "page"}
              onClick={() => setScrollMode("page")}
            >
              Full page scroll
            </button>
          </div>
        </div>

        {error && (
          <div className={styles.errorNotice} role="alert">
            <AlertCircle size={18} />
            <span>{error}</span>
          </div>
        )}
        {quote.priceChanged && (
          <div className={styles.priceNotice} role="alert">
            <div>
              <strong>The booking price has changed.</strong>
              <p>Review the updated price summary and accept it before continuing.</p>
            </div>
            <button type="button" onClick={() => void acceptUpdatedPrice()} disabled={saving}>
              {saving ? "Saving..." : "Accept updated amount"}
            </button>
          </div>
        )}
        {missingPolicies.length > 0 && (
          <div className={styles.errorNotice} role="alert">
            <AlertCircle size={18} />
            <span>
              Payment is unavailable because this property has not provided its{" "}
              {missingPolicies.join(", ")}.
            </span>
          </div>
        )}

        <div className={styles.columns}>
          <div
            className={styles.leftColumn}
            role="region"
            aria-label="Property and guest booking details"
            tabIndex={0}
          >
            <section className={styles.card} aria-labelledby="property-title">
              <div className={styles.cardHeading}>
                <h2 id="property-title">Booking Summary</h2>
                <Link href={returnPath}>Edit stay details</Link>
              </div>
              <div className={styles.propertySummary}>
                <div className={styles.propertyPhoto}>
                  {propertyImage ? (
                    <img src={propertyImage} alt={quote.property.name} />
                  ) : (
                    <Building2 size={36} aria-label="Property image unavailable" />
                  )}
                </div>
                <div className={styles.propertyInfo}>
                  <h3>{quote.property.name}</h3>
                  {(quote.property.category || quote.property.starCategory) && (
                    <p className={styles.propertyCategory}>
                      {quote.property.category}
                      {quote.property.starCategory
                        ? ` · ${quote.property.starCategory}-star`
                        : ""}
                    </p>
                  )}
                  {typeof quote.property.rating === "number" && quote.property.rating > 0 && (
                    <p className={styles.ratingLine}>
                      <Star size={15} fill="currentColor" aria-hidden="true" />
                      <strong>{quote.property.rating.toFixed(1)}</strong>
                      {typeof quote.property.reviewCount === "number" && quote.property.reviewCount > 0
                        ? ` (${quote.property.reviewCount} review${quote.property.reviewCount === 1 ? "" : "s"})`
                        : ""}
                    </p>
                  )}
                  {quote.property.location && (
                    <p className={styles.locationLine}>
                      <MapPin size={15} /> {quote.property.location}
                    </p>
                  )}
                  {quote.property.address && (
                    <p className={styles.address}>{quote.property.address}</p>
                  )}
                  <Link href={returnPath}>
                    View Property Details <ChevronRight size={14} />
                  </Link>
                </div>
              </div>

              <div className={styles.dateGrid}>
                <div className={styles.dateBlock}>
                  <span><CalendarDays size={14} aria-hidden="true" /> CHECK-IN</span>
                  <strong>{formatDate(quote.selection.checkIn)}</strong>
                  <small>
                    {computedDateLabels?.checkIn}
                    {quote.property.checkInTime ? ` · ${quote.property.checkInTime}` : ""}
                  </small>
                </div>
                <div className={styles.dateBlock}>
                  <span><CalendarDays size={14} aria-hidden="true" /> CHECK-OUT</span>
                  <strong>{formatDate(quote.selection.checkOut)}</strong>
                  <small>
                    {computedDateLabels?.checkOut}
                    {quote.property.checkOutTime ? ` · ${quote.property.checkOutTime}` : ""}
                  </small>
                </div>
                <div className={styles.dateBlock}>
                  <span><Moon size={14} aria-hidden="true" /> TOTAL STAY</span>
                  <strong>
                    {quote.selection.nights} Night{quote.selection.nights === 1 ? "" : "s"}
                  </strong>
                  <small>
                    {quote.selection.guests} Guest{quote.selection.guests === 1 ? "" : "s"} ·{" "}
                    {quote.selection.rooms} Room{quote.selection.rooms === 1 ? "" : "s"}
                  </small>
                </div>
              </div>

              <div className={styles.roomList}>
                {roomItems.map((item, index) => {
                  const itemImage = item.images[0] || propertyImage;
                  return (
                    <div className={styles.roomItem} key={`${item.id}-${index}`}>
                      {index > 0 && <div className={styles.roomItemDivider} />}
                      <div className={styles.roomSummary}>
                        <div className={styles.roomPhoto}>
                          {itemImage ? (
                            <img src={itemImage} alt={item.name} />
                          ) : (
                            <BedDouble size={34} aria-label="Room image unavailable" />
                          )}
                        </div>
                        <div className={styles.roomInfo}>
                          <h3>{item.name}</h3>
                          <p>
                            {[
                              item.bedType,
                              item.size ? `${item.size} sq. ft.` : null,
                              `${item.roomCount} Room${item.roomCount === 1 ? "" : "s"}`,
                              `${quote.selection.nights} Night${quote.selection.nights === 1 ? "" : "s"}`,
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </p>
                          <p className={styles.roomMeta}>
                            {item.maxGuests ? `Maximum ${item.maxGuests} guests` : null}
                            {item.roomView ? ` · ${item.roomView}` : ""}
                            {item.mealPlan ? ` · ${item.mealPlan}` : ""}
                            {` · ${currency.format(item.nightlyRate)}/night`}
                          </p>
                          {item.amenities.length > 0 && (
                            <ul className={styles.amenityBadges}>
                              {item.amenities.slice(0, 8).map((amenity) => (
                                <li key={amenity}>{amenity}</li>
                              ))}
                            </ul>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {quote.cancellationPolicy?.summary && (
                <div className={styles.cancellationInline}>
                  <FileCheck2 size={17} />
                  <span>
                    {quote.cancellationPolicy.summary}{" "}
                    <a href="#policies" className={styles.policyLink}>
                      View policies
                    </a>
                  </span>
                </div>
              )}
            </section>

            <section className={styles.card} aria-labelledby="guest-title">
              <div className={styles.cardHeading}>
                <h2 id="guest-title">Guest Details</h2>
                <span className={styles.savingLabel}>{saving ? "Saving..." : "Edit your details"}</span>
              </div>
              <div className={styles.guestGrid}>
                <label>
                  <span>Primary Guest *</span>
                  <input
                    autoComplete="name"
                    value={guestDetails.name}
                    onChange={(event) => updateGuestField("name", event.target.value)}
                    maxLength={120}
                    required
                  />
                </label>
                <label>
                  <span>Email Address *</span>
                  <input
                    type="email"
                    autoComplete="email"
                    value={guestDetails.email}
                    onChange={(event) => updateGuestField("email", event.target.value)}
                    maxLength={254}
                    required
                  />
                </label>
                <label>
                  <span>Mobile Number *</span>
                  <input
                    type="tel"
                    autoComplete="tel"
                    value={guestDetails.phone}
                    onChange={(event) => updateGuestField("phone", event.target.value)}
                    maxLength={32}
                    required
                  />
                </label>
                <label>
                  <span>Guests</span>
                  <input value={`${quote.selection.guests} guest${quote.selection.guests === 1 ? "" : "s"}`} readOnly />
                </label>
              </div>
              <label className={styles.specialRequests}>
                <span>Message to owner (optional)</span>
                <textarea
                  rows={3}
                  value={guestDetails.specialRequests}
                  onChange={(event) => updateGuestField("specialRequests", event.target.value)}
                  maxLength={1000}
                  placeholder="Share any requests for the property. Requests are subject to property availability and approval."
                />
                <small>Requests are not guaranteed services and require property approval.</small>
              </label>
            </section>

            <section className={styles.card} id="policies" aria-labelledby="policy-title">
              <button
                type="button"
                className={styles.policyAccordionToggle}
                aria-expanded={showAllPolicies}
                aria-controls="all-policies-content"
                onClick={() => setShowAllPolicies((current) => !current)}
              >
                <FileText size={18} aria-hidden="true" />
                <span>
                  {showAllPolicies
                    ? "Hide Cancellation & Property Policies"
                    : "View Cancellation & Property Policies"}
                </span>
                <ChevronDown
                  size={18}
                  aria-hidden="true"
                  className={`${styles.policyAccordionChevron} ${showAllPolicies ? styles.policyAccordionChevronOpen : ""}`}
                />
              </button>
              <div
                id="all-policies-content"
                className={styles.policyAccordionPanel}
                data-open={showAllPolicies}
                aria-hidden={!showAllPolicies}
                inert={!showAllPolicies}
              >
                <div className={styles.policyAccordionPanelInner}>
                  <div className={styles.policyAccordionContent}>
              <div className={styles.cancellationBlock}>
                <div className={styles.cancellationHead}>
                  <span className={styles.policyIcon}><CalendarDays size={18} /></span>
                  <div>
                    <h3>{quote.cancellationPolicy?.title || "Yatra Expertz Cancellation Policy"}</h3>
                    {quote.cancellationPolicy?.version ? (
                      <small>Applicable policy version {quote.cancellationPolicy.version}</small>
                    ) : null}
                  </div>
                </div>
                {quote.cancellationPolicy && quote.cancellationPolicy.rules.length > 0 ? (
                  <table className={styles.cancellationTable}>
                    <thead>
                      <tr>
                        <th>Cancellation Time</th>
                        <th>Cancellation Charges</th>
                      </tr>
                    </thead>
                    <tbody>
                      {quote.cancellationPolicy.rules.map((rule, index) => (
                        <tr key={index}>
                          <td>{rule.label}</td>
                          <td>{rule.chargePercentage}% of Booking Charges</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <p className={styles.cancellationFallback}>
                    {propertyPolicy.cancellation || "The cancellation policy is currently unavailable. Please contact support."}
                  </p>
                )}
              </div>

              <div className={styles.policyAccordion}>
                <button
                  type="button"
                  className={styles.policyAccordionToggle}
                  aria-expanded={showDetailedPolicies}
                  aria-controls="detailed-policy-content"
                  onClick={() => setShowDetailedPolicies((current) => !current)}
                >
                  <FileText size={18} aria-hidden="true" />
                  <span>{showDetailedPolicies ? "Hide Detailed Policies" : "View Detailed Policies"}</span>
                  <ChevronDown
                    size={18}
                    aria-hidden="true"
                    className={`${styles.policyAccordionChevron} ${showDetailedPolicies ? styles.policyAccordionChevronOpen : ""}`}
                  />
                </button>
                <div
                  id="detailed-policy-content"
                  className={styles.policyAccordionPanel}
                  data-open={showDetailedPolicies}
                  aria-hidden={!showDetailedPolicies}
                  inert={!showDetailedPolicies}
                >
                  <div className={styles.policyAccordionPanelInner}>
                    <div className={styles.policyAccordionContent}>
                      <div className={styles.policyAccordionSection}>
                        <h3 className={styles.policyAccordionHeading}>Cancellation Conditions</h3>
                        {quote.cancellationPolicy && quote.cancellationPolicy.conditions.length > 0 && (
                          <ul className={styles.cancellationConditions}>
                            {quote.cancellationPolicy.conditions.map((condition, index) => (
                              <li key={index}>
                                <Check size={14} aria-hidden="true" />
                                <span>{condition}</span>
                              </li>
                            ))}
                          </ul>
                        )}
                        <p className={styles.cancellationRefundNote}>
                          Applicable refunds are processed according to the Yatra Expertz refund policy.
                          {propertyPolicy.refund ? ` ${propertyPolicy.refund}` : ""}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className={styles.mustReadRules}>
                <div className={styles.mustReadHead}>
                  <ClipboardList size={20} aria-hidden="true" />
                  <h3>Important Information</h3>
                </div>
                <p className={styles.primaryGuestRule}>
                  <CheckCircle2 size={16} aria-hidden="true" />
                  <span>Primary guest should be at least 18 years of age.</span>
                </p>
                <button
                  type="button"
                  className={styles.policyAccordionToggle}
                  aria-expanded={showMustReadRules}
                  aria-controls="must-read-rules-content"
                  onClick={() => setShowMustReadRules((current) => !current)}
                >
                  <FileText size={18} aria-hidden="true" />
                  <span>{showMustReadRules ? "Hide Important Information" : "View All Important Information"}</span>
                  <ChevronDown
                    size={18}
                    aria-hidden="true"
                    className={`${styles.policyAccordionChevron} ${showMustReadRules ? styles.policyAccordionChevronOpen : ""}`}
                  />
                </button>
                <div
                  id="must-read-rules-content"
                  className={styles.policyAccordionPanel}
                  data-open={showMustReadRules}
                  aria-hidden={!showMustReadRules}
                  inert={!showMustReadRules}
                >
                  <div className={styles.policyAccordionPanelInner}>
                    <div className={styles.policyAccordionContent}>
                      <MustReadCategory
                        title="Guest Profile"
                        icon={<Users size={18} />}
                        lines={ruleLines(propertyPolicy.guestProfile)}
                      />
                      <MustReadCategory
                        title="ID Proof Related"
                        icon={<IdCard size={18} />}
                        lines={[
                          "Passport, Aadhaar, Driving Licence and Government ID are accepted as ID proofs.",
                          "Local IDs are allowed.",
                          ...ruleLines(propertyPolicy.idProof),
                          ...ruleLines(propertyPolicy.identification),
                        ]}
                      />
                      <MustReadCategory
                        title="Smoking / Alcohol Consumption Rules"
                        icon={<Wine size={18} />}
                        lines={[
                          ...ruleLines(propertyPolicy.smoking),
                          ...ruleLines(propertyPolicy.alcohol),
                        ]}
                      />
                      <MustReadCategory
                        title="Property Accessibility"
                        icon={<Accessibility size={18} />}
                        lines={ruleLines(propertyPolicy.accessibility)}
                      />
                      <MustReadCategory
                        title="Pets Allowed"
                        icon={<PawPrint size={18} />}
                        lines={ruleLines(propertyPolicy.pets)}
                      />
                      <MustReadCategory
                        title="Other Rules"
                        icon={<ClipboardList size={18} />}
                        lines={[
                          ...ruleLines(propertyPolicy.otherRules),
                          ...ruleLines(propertyPolicy.houseRules),
                          ...ruleLines(propertyPolicy.restrictions),
                        ]}
                      />
                      <MustReadCategory
                        title="Infant Policy"
                        icon={<Baby size={18} />}
                        lines={ruleLines(propertyPolicy.infantPolicy)}
                      />
                      <MustReadCategory
                        title="Child & Extra Bed Policy"
                        icon={<BedDouble size={18} />}
                        lines={[
                          ...ruleLines(propertyPolicy.childPolicy),
                          ...ruleLines(propertyPolicy.extraBedPolicy),
                        ]}
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className={styles.propertyPolicies}>
                <h3 className={styles.propertyPoliciesHeading}>Property Policies</h3>
                {propertyPolicy.refund && (
                  <PolicyRow title="Refund eligibility and charges" icon={<FileCheck2 size={18} />}>
                    {propertyPolicy.refund}
                  </PolicyRow>
                )}
                <PolicyRow title="Check-in requirements" icon={<Clock3 size={18} />}>
                  {propertyPolicy.checkIn || propertyPolicy.identification || "No additional check-in requirements were provided."}
                  {propertyPolicy.checkInTime ? ` Check-in time: ${propertyPolicy.checkInTime}.` : ""}
                </PolicyRow>
                <PolicyRow title="Check-out requirements" icon={<Clock3 size={18} />}>
                  {propertyPolicy.checkOut || "No additional check-out requirements were provided."}
                  {propertyPolicy.checkOutTime ? ` Check-out time: ${propertyPolicy.checkOutTime}.` : ""}
                </PolicyRow>
                <PolicyRow title="Identification" icon={<FileCheck2 size={18} />}>
                  {propertyPolicy.identification || "Identification requirements were not specified by the property."}
                </PolicyRow>
                <PolicyRow title="Pet policy" icon={<Building2 size={18} />}>
                  {propertyPolicy.pets || "Pet policy was not specified by the property."}
                </PolicyRow>
                {Array.isArray(propertyPolicy.houseRules) && propertyPolicy.houseRules.length > 0 && (
                  <PolicyRow title="House rules" icon={<ShieldCheck size={18} />}>
                    {propertyPolicy.houseRules.join(" · ")}
                  </PolicyRow>
                )}
                {Array.isArray(propertyPolicy.restrictions) && propertyPolicy.restrictions.length > 0 && (
                  <PolicyRow title="Other restrictions" icon={<ShieldCheck size={18} />}>
                    {propertyPolicy.restrictions.join(" · ")}
                  </PolicyRow>
                )}
              </div>
                  </div>
                </div>
              </div>
            </section>
          </div>

          <aside
            className={styles.rightColumn}
            role="region"
            aria-label="Price summary and payment options"
            tabIndex={0}
          >
            <section className={`${styles.card} ${styles.stickyCard}`} aria-labelledby="price-title">
              <h2 id="price-title">Price Breakup</h2>
              <p className={styles.priceSubhead}>
                {quote.selection.rooms} room{quote.selection.rooms === 1 ? "" : "s"} · {quote.selection.nights} night{quote.selection.nights === 1 ? "" : "s"}
              </p>

              <div className={styles.priceBlock}>
                <div className={styles.priceLine}>
                  <span>Room Charges</span>
                  <strong>{currency.format(quote.pricing.accommodation)}</strong>
                </div>
                {quote.appliedDeal?.discountType === "free_night" && quote.appliedDeal.freeNightConfig && (
                  <p className={styles.dealNote}>
                    Free night offer: book {quote.appliedDeal.freeNightConfig.paidNights}{" "}
                    {quote.appliedDeal.freeNightConfig.paidNights === 1 ? "night" : "nights"}, get{" "}
                    {quote.appliedDeal.freeNightConfig.freeNights} free ({quote.appliedDeal.title}).
                  </p>
                )}
                {roomCharges.map((charge, index) => (
                  <div className={styles.chargeDetail} key={`${charge.roomId}-${index}`}>
                    <span className={styles.chargeDetailName}>
                      {charge.name}
                      {charge.discountAmount > 0 && (
                        <em>
                          {charge.dealTitle ? ` · ${charge.dealTitle}` : ""} (−{currency.format(charge.discountAmount)})
                        </em>
                      )}
                    </span>
                    <span className={styles.chargeDetailCalc}>
                      {currency.format(charge.nightlyRate)} × {charge.roomCount} Room
                      {charge.roomCount === 1 ? "" : "s"} × {charge.nights} Night
                      {charge.nights === 1 ? "" : "s"}
                    </span>
                    <strong className={styles.chargeDetailAmount}>{currency.format(charge.amount)}</strong>
                  </div>
                ))}
              </div>

              <PriceLine label="Base Amount" value={quote.pricing.accommodation} />

              <button
                type="button"
                className={styles.taxesToggle}
                aria-expanded={showTaxBreakdown}
                aria-controls="taxes-charges-content"
                onClick={() => setShowTaxBreakdown((current) => !current)}
              >
                <Percent size={16} aria-hidden="true" />
                <span className={styles.taxesToggleLabel}>Taxes &amp; Charges</span>
                <strong className={styles.taxesToggleAmount}>{currency.format(taxesAndChargesTotal)}</strong>
                <ChevronDown
                  size={18}
                  aria-hidden="true"
                  className={`${styles.taxesChevron} ${showTaxBreakdown ? styles.taxesChevronOpen : ""}`}
                />
              </button>
              {showTaxBreakdown && (
                <div id="taxes-charges-content" className={styles.taxesPanel}>
                  {taxComponents.length > 0 ? (
                    taxComponents.map((component) => (
                      <div className={styles.taxesRow} key={component.rate}>
                        <span>
                          {component.label} ({component.rate}%)
                        </span>
                        <strong>{currency.format(component.taxAmount)}</strong>
                      </div>
                    ))
                  ) : (
                    <div className={styles.taxesRow}>
                      <span>Accommodation Tax</span>
                      <strong>{currency.format(quote.pricing.taxes)}</strong>
                    </div>
                  )}
                  {platformFeeTotal > 0 && (
                    <div className={styles.taxesRow}>
                      <span>Platform service fee</span>
                      <strong>{currency.format(platformFeeTotal)}</strong>
                    </div>
                  )}
                  <div className={styles.taxesRow}>
                    <span>Additional Charges</span>
                    <strong>{currency.format(additionalChargesTotal)}</strong>
                  </div>
                </div>
              )}

              {quote.pricing.discount > 0 && (
                <PriceLine
                  label={
                    quote.appliedDeal
                      ? `${quote.appliedDeal.title} discount`
                      : "Discount"
                  }
                  value={-quote.pricing.discount}
                />
              )}

              {quote.pricing.advancePaymentAmount !== null && (
                <div className={styles.paymentOptionsMini} role="radiogroup" aria-label="Payment option">
                  <label className={`${styles.paymentOptionMini} ${paymentOption === "full" ? styles.paymentSelected : ""}`}>
                    <input
                      type="radio"
                      name="paymentOption"
                      checked={paymentOption === "full"}
                      disabled={quote.checkoutStarted}
                      onChange={() => setPaymentOption("full")}
                    />
                    <span>Pay full amount — {currency.format(quote.pricing.fullPaymentAmount)}</span>
                  </label>
                  <label className={`${styles.paymentOptionMini} ${paymentOption === "commission" ? styles.paymentSelected : ""}`}>
                    <input
                      type="radio"
                      name="paymentOption"
                      checked={paymentOption === "commission"}
                      disabled={quote.checkoutStarted}
                      onChange={() => setPaymentOption("commission")}
                    />
                    <span>
                      Pay advance — {currency.format(quote.pricing.advancePaymentAmount)}
                      {quote.pricing.balanceAtProperty
                        ? ` (${currency.format(quote.pricing.balanceAtProperty)} at property)`
                        : ""}
                    </span>
                  </label>
                </div>
              )}

              <div className={styles.totalPayable}>
                <div>
                  <span>Total Payable</span>
                  <small>
                    Inclusive of taxes &amp; charges
                    {remainingAtProperty > 0
                      ? ` · ${currency.format(remainingAtProperty)} payable at the property`
                      : ""}
                  </small>
                </div>
                <strong>{currency.format(amountPayableNow)}</strong>
              </div>

              <label className={styles.termsCheck}>
                <input
                  type="checkbox"
                  checked={termsAccepted}
                  onChange={(event) => setTermsAccepted(event.target.checked)}
                />
                <span>
                  I have reviewed my booking details and agree to the applicable Terms &amp; Conditions,{" "}
                  <a href="#policies">cancellation policy and property policies</a>.
                  {" "}<Link href="/privacy-policy">Privacy Policy</Link>.
                </span>
              </label>
              {payButton()}
              <p className={styles.cashfreeNote}>
                <ShieldCheck size={15} /> Secure payment via Cashfree
              </p>
              <div className={styles.transparentPricing}>
                <Info size={17} aria-hidden="true" />
                <div>
                  <strong>Transparent Pricing</strong>
                  <p>All applicable taxes and charges are included in the final payable amount.</p>
                </div>
              </div>
              {(saving || quote.checkoutStarted) && (
                <p className={styles.sessionNote}>
                  {saving ? "Saving your latest details..." : "A pending checkout exists for this review; payment retry will use its saved amount."}
                </p>
              )}
            </section>

            <section className={`${styles.card} ${styles.supportCard}`}>
              <Headset size={25} aria-hidden="true" />
              <div>
                <h2>Need Assistance?</h2>
                <a href="mailto:support@yatraexpertz.com">Contact Yatra Expertz Support</a>
                <small>support@yatraexpertz.com</small>
              </div>
            </section>
          </aside>
        </div>
      </div>

      <div className={styles.mobilePayBar}>
        <div>
          <span>Pay now</span>
          <strong>{currency.format(amountPayableNow)}</strong>
        </div>
        {payButton(false, true)}
      </div>

      <BookingAuthModal
        open={requiresAuth}
        onClose={() => router.push(returnPath)}
        onSuccess={() => {
          void loadQuote();
        }}
        selection={{
          propertyName: quote.property.name,
          roomName: quote.room.name,
          checkIn: quote.selection.checkIn,
          checkOut: quote.selection.checkOut,
          nights: quote.selection.nights,
        }}
      />
    </main>
  );
}

function PriceLine({ label, value }: { label: string; value: number }) {
  return (
    <div className={styles.priceLine}>
      <span>{label}</span>
      <strong style={value < 0 ? { color: "#15803d" } : undefined}>
        {currency.format(value)}
      </strong>
    </div>
  );
}

function ruleLines(value: string | string[] | null | undefined): string[] {
  if (Array.isArray(value)) {
    return value.map((item) => String(item).trim()).filter(Boolean);
  }
  const text = typeof value === "string" ? value.trim() : "";
  if (!text) return [];
  return text
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean);
}

function MustReadCategory({
  title,
  icon,
  lines,
}: {
  title: string;
  icon: ReactNode;
  lines: string[];
}) {
  return (
    <div className={styles.policyRow}>
      <span className={styles.policyIcon}>{icon}</span>
      <div>
        <h3>{title}</h3>
        {lines.length > 0 ? (
          <ul className={styles.mustReadList}>
            {lines.map((line, index) => (
              <li key={index}>{line}</li>
            ))}
          </ul>
        ) : (
          <p>Not specified by the property.</p>
        )}
      </div>
    </div>
  );
}

function PolicyRow({
  title,
  icon,
  children,
}: {
  title: string;
  icon: React.ReactNode;
  children: ReactNode;
}) {
  return (
    <div className={styles.policyRow}>
      <span className={styles.policyIcon}>{icon}</span>
      <div>
        <h3>{title}</h3>
        <p>{children}</p>
      </div>
    </div>
  );
}
