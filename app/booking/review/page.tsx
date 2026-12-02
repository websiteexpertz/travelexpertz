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
  LockKeyhole,
  MapPin,
  Moon,
  PawPrint,
  ShieldCheck,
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
  selection: {
    propertyType: "hotel" | "homestay";
    propertyId: string;
    roomId: string;
    checkIn: string;
    checkOut: string;
    rooms: number;
    guests: number;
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
  const roomImage = quote.room.images[0] || propertyImage;
  const propertyPolicy = quote.property.policies;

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
            <span className={styles.progressLabel}>Select Booking</span>
            <span className={styles.progressStatus}>Completed</span>
          </li>
          <li className={styles.progressStepActive} aria-current="step">
            <span className={styles.progressBadge} aria-hidden="true">2</span>
            <span className={styles.progressLabel}>Review Booking</span>
            <span className={styles.progressStatus}>Current step</span>
          </li>
          <li className={styles.progressStep}>
            <span className={styles.progressBadge} aria-hidden="true">3</span>
            <span className={styles.progressLabel}>Payment</span>
            <span className={styles.progressStatus}>Pending</span>
          </li>
        </ol>
      </div>

      <div className={styles.container}>
        <Link className={styles.backLink} href={returnPath}>
          <ArrowLeft size={16} aria-hidden="true" /> Back to Property
        </Link>
        <div className={styles.heading}>
          <div className={styles.headingText}>
            <h1>Review Your Booking</h1>
            <p>Please verify all your booking details before proceeding to payment.</p>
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
                <h2 id="property-title">Property Details</h2>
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
                  <span>CHECK-IN</span>
                  <strong>{formatDate(quote.selection.checkIn)}</strong>
                  <small>
                    {computedDateLabels?.checkIn}
                    {quote.property.checkInTime ? ` · ${quote.property.checkInTime}` : ""}
                  </small>
                </div>
                <div className={styles.dateBlock}>
                  <span>CHECK-OUT</span>
                  <strong>{formatDate(quote.selection.checkOut)}</strong>
                  <small>
                    {computedDateLabels?.checkOut}
                    {quote.property.checkOutTime ? ` · ${quote.property.checkOutTime}` : ""}
                  </small>
                </div>
              </div>
              <div className={styles.stayFacts}>
                <span><Moon size={17} /> {quote.selection.nights} night{quote.selection.nights === 1 ? "" : "s"}</span>
                <span><Users size={17} /> {quote.selection.guests} guest{quote.selection.guests === 1 ? "" : "s"}</span>
                <span><BedDouble size={17} /> {quote.selection.rooms} room{quote.selection.rooms === 1 ? "" : "s"}</span>
              </div>
            </section>

            <section className={styles.card} aria-labelledby="room-title">
              <div className={styles.cardHeading}>
                <h2 id="room-title">Selected Room</h2>
                <Link href={returnPath}>Change room</Link>
              </div>
              <div className={styles.roomSummary}>
                <div className={styles.roomPhoto}>
                  {roomImage ? (
                    <img src={roomImage} alt={quote.room.name} />
                  ) : (
                    <BedDouble size={34} aria-label="Room image unavailable" />
                  )}
                </div>
                <div className={styles.roomInfo}>
                  <h3>{quote.room.name}</h3>
                  <p>
                    {[quote.room.bedType, quote.room.size ? `${quote.room.size} sq. ft.` : null, `${quote.selection.rooms} room${quote.selection.rooms === 1 ? "" : "s"}`]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                  <p className={styles.roomMeta}>
                    {quote.room.maxGuests ? `Maximum ${quote.room.maxGuests} guests per room` : null}
                    {quote.room.roomView ? ` · ${quote.room.roomView}` : ""}
                    {quote.room.mealPlan ? ` · ${quote.room.mealPlan}` : ""}
                  </p>
                  {quote.room.amenities.length > 0 && (
                    <ul className={styles.amenities}>
                      {quote.room.amenities.map((amenity) => (
                        <li key={amenity}><Check size={15} /> {amenity}</li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
              {quote.room.cancellationPolicy && (
                <div className={styles.cancellationInline}>
                  <FileCheck2 size={17} />
                  <span>{quote.room.cancellationPolicy}</span>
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
                  <span>Full name *</span>
                  <input
                    autoComplete="name"
                    value={guestDetails.name}
                    onChange={(event) => updateGuestField("name", event.target.value)}
                    maxLength={120}
                    required
                  />
                </label>
                <label>
                  <span>Email address *</span>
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
                  <span>Mobile number with country code *</span>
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
              <div className={styles.cardHeading}>
                <h2 id="policy-title">Cancellation &amp; Property Policies</h2>
              </div>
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
            </section>
          </div>

          <aside
            className={styles.rightColumn}
            role="region"
            aria-label="Price summary and payment options"
            tabIndex={0}
          >
            <section className={`${styles.card} ${styles.stickyCard}`} aria-labelledby="price-title">
              <h2 id="price-title">Price Summary</h2>
              <p className={styles.priceSubhead}>
                {quote.selection.rooms} room{quote.selection.rooms === 1 ? "" : "s"} · {quote.selection.nights} night{quote.selection.nights === 1 ? "" : "s"}
              </p>
              {quote.appliedDeal?.discountType === "free_night" && quote.appliedDeal.freeNightConfig && (
                <div
                  style={{
                    marginBottom: "0.75rem",
                    padding: "0.6rem 0.85rem",
                    borderRadius: "10px",
                    backgroundColor: "#EFF6FF",
                    border: "1px solid #BFDBFE",
                    color: "#0066CC",
                    fontSize: "0.82rem",
                  }}
                >
                  <strong style={{ display: "block" }}>🎁 Free Night Offer Applied</strong>
                  <span style={{ color: "#0F172A" }}>
                    Book {quote.appliedDeal.freeNightConfig.paidNights}{" "}
                    {quote.appliedDeal.freeNightConfig.paidNights === 1 ? "Night" : "Nights"}, Get{" "}
                    {quote.appliedDeal.freeNightConfig.freeNights} Free ({quote.appliedDeal.title}).
                  </span>
                </div>
              )}
              {quote.appliedDeal?.discountType === "free_night" &&
                Array.isArray(quote.appliedDeal.nightlyBreakdown) &&
                quote.appliedDeal.nightlyBreakdown.length > 0 && (
                  <div
                    style={{
                      marginBottom: "0.75rem",
                      paddingBottom: "0.65rem",
                      borderBottom: "1px dashed #e2e8f0",
                      display: "flex",
                      flexDirection: "column",
                      gap: "0.35rem",
                      fontSize: "0.82rem",
                    }}
                  >
                    {quote.appliedDeal.nightlyBreakdown.map((n, idx) => (
                      <div
                        key={n.date}
                        style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}
                      >
                        <span style={{ color: "#475569" }}>
                          Night {idx + 1} ({formatDate(n.date, { year: undefined })})
                        </span>
                        <strong style={{ color: n.isFree ? "#15803D" : "#0F172A" }}>
                          {n.isFree ? "FREE" : currency.format(n.rate * quote.pricing.roomCount)}
                        </strong>
                      </div>
                    ))}
                  </div>
                )}
              {quote.pricing.discount > 0 && quote.pricing.originalAccommodation ? (
                <>
                  <PriceLine
                    label={`Original Accommodation (${quote.selection.nights} night${quote.selection.nights === 1 ? "" : "s"} × ${quote.pricing.roomCount})`}
                    value={quote.pricing.originalAccommodation}
                  />
                  <PriceLine
                    label={
                      quote.appliedDeal?.discountType === "free_night"
                        ? `Complimentary Night Discount (${quote.appliedDeal.freeNights || 1} free)`
                        : quote.appliedDeal
                          ? `${quote.appliedDeal.title} (${
                              quote.appliedDeal.discountType === "percentage"
                                ? `${quote.appliedDeal.discountValue}%`
                                : `${currency.format(quote.appliedDeal.discountValue)}/night`
                            })`
                          : "Deal Discount"
                    }
                    value={-quote.pricing.discount}
                  />
                  <PriceLine
                    label="Discounted Accommodation"
                    value={quote.pricing.accommodation}
                  />
                </>
              ) : (
                <PriceLine label={`Room rate × ${quote.pricing.nights} night${quote.pricing.nights === 1 ? "" : "s"} × ${quote.pricing.roomCount}`} value={quote.pricing.accommodation} />
              )}
              {quote.pricing.taxes > 0 && (
                <PriceLine label="Applicable taxes" value={quote.pricing.taxes} />
              )}
              {quote.pricing.otherCharges > 0 && (
                <PriceLine label="Other applicable charges" value={quote.pricing.otherCharges} />
              )}
              {quote.pricing.additionalCharges > 0 && (
                <PriceLine label="Additional charges" value={quote.pricing.additionalCharges} />
              )}
              <div className={styles.totalLine}>
                <strong>Total booking amount</strong>
                <strong>{currency.format(quote.pricing.total)}</strong>
              </div>
              {quote.pricing.discount > 0 && (
                <div
                  style={{
                    marginTop: "0.75rem",
                    padding: "0.6rem 0.85rem",
                    borderRadius: "10px",
                    backgroundColor: "#F0FDF4",
                    border: "1px solid #BBF7D0",
                    color: "#15803D",
                    fontSize: "0.85rem",
                    fontWeight: 700,
                  }}
                >
                  ✓ Accommodation savings: {currency.format(quote.pricing.discount)}
                </div>
              )}
              <p className={styles.inclusiveText}>All amounts are shown in Indian Rupees (INR).</p>
            </section>

            <section className={`${styles.card} ${styles.paymentCard}`} aria-labelledby="payment-title">
              <h2 id="payment-title">Payment Options</h2>
              <label className={`${styles.paymentOption} ${paymentOption === "full" ? styles.paymentSelected : ""}`}>
                <input
                  type="radio"
                  name="paymentOption"
                  checked={paymentOption === "full"}
                  disabled={quote.checkoutStarted}
                  onChange={() => setPaymentOption("full")}
                />
                <span className={styles.paymentOptionBody}>
                  <span className={styles.paymentOptionTop}>
                    <strong>Pay Full Amount</strong>
                    <strong>{currency.format(quote.pricing.fullPaymentAmount)}</strong>
                  </span>
                  <small>Pay the complete booking amount online.</small>
                </span>
              </label>
              {quote.pricing.advancePaymentAmount !== null && (
                <label className={`${styles.paymentOption} ${paymentOption === "commission" ? styles.paymentSelected : ""}`}>
                  <input
                    type="radio"
                    name="paymentOption"
                    checked={paymentOption === "commission"}
                    disabled={quote.checkoutStarted}
                    onChange={() => setPaymentOption("commission")}
                  />
                  <span className={styles.paymentOptionBody}>
                    <span className={styles.paymentOptionTop}>
                      <strong>Pay Booking Advance</strong>
                      <strong>{currency.format(quote.pricing.advancePaymentAmount)}</strong>
                    </span>
                    <small>
                      Pay {currency.format(quote.pricing.advancePaymentAmount)} online.
                      {" "}{currency.format(quote.pricing.balanceAtProperty || 0)} remains payable at the property.
                    </small>
                  </span>
                </label>
              )}
              <div className={styles.amountNow}>
                <span>Amount payable now</span>
                <strong>{currency.format(amountPayableNow)}</strong>
                {remainingAtProperty > 0 && (
                  <small>{currency.format(remainingAtProperty)} payable at the property.</small>
                )}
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
                <ShieldCheck size={15} /> Secure payments via Cashfree
              </p>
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
      <strong>{currency.format(value)}</strong>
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
