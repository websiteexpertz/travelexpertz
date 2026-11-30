"use client";

import { load } from "@cashfreepayments/cashfree-js";
import {
  AlertCircle,
  ArrowLeft,
  BedDouble,
  Building2,
  CalendarDays,
  Check,
  ChevronRight,
  Clock3,
  FileCheck2,
  Headset,
  LockKeyhole,
  MapPin,
  Moon,
  ShieldCheck,
  Users,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import Header from "../../components/Header";
import BookingAuthModal from "../../components/BookingAuthModal";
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
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [returnPath, setReturnPath] = useState("/hotels");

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
      <main className={styles.page}>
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
      <main className={styles.page}>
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
    <main className={styles.page}>
      <Header solidHeader forceBlackText />
      <div className={styles.progressWrap}>
        <div className={styles.progress}>
          <div className={styles.progressStepDone}>
            <span><Check size={15} /></span>
            <strong>Select Room</strong>
          </div>
          <i className={styles.progressLineDone} />
          <div className={styles.progressStepActive}>
            <span>2</span>
            <strong>Review Booking</strong>
          </div>
          <i className={styles.progressLine} />
          <div className={styles.progressStep}>
            <span>3</span>
            <strong>Payment</strong>
          </div>
        </div>
      </div>

      <div className={styles.container}>
        <Link className={styles.backLink} href={returnPath}>
          <ArrowLeft size={16} aria-hidden="true" /> Back to Property
        </Link>
        <div className={styles.heading}>
          <h1>Review Your Booking</h1>
          <p>Please verify all your booking details before proceeding to payment.</p>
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
          <div className={styles.leftColumn}>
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
                <span>Special requests (optional)</span>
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
                {quote.cancellationPolicy && quote.cancellationPolicy.conditions.length > 0 && (
                  <ul className={styles.cancellationConditions}>
                    {quote.cancellationPolicy.conditions.map((condition, index) => (
                      <li key={index}>{condition}</li>
                    ))}
                  </ul>
                )}
                <p className={styles.cancellationRefundNote}>
                  Applicable refunds are processed according to the Yatra Expertz refund policy.
                  {propertyPolicy.refund ? ` ${propertyPolicy.refund}` : ""}
                </p>
              </div>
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
            </section>
          </div>

          <aside className={styles.rightColumn}>
            <section className={`${styles.card} ${styles.stickyCard}`} aria-labelledby="price-title">
              <h2 id="price-title">Price Summary</h2>
              <p className={styles.priceSubhead}>
                {quote.selection.rooms} room{quote.selection.rooms === 1 ? "" : "s"} · {quote.selection.nights} night{quote.selection.nights === 1 ? "" : "s"}
              </p>
              <PriceLine label={`Room rate × ${quote.pricing.nights} night${quote.pricing.nights === 1 ? "" : "s"} × ${quote.pricing.roomCount}`} value={quote.pricing.accommodation} />
              {quote.pricing.taxes > 0 && (
                <PriceLine label="Applicable taxes" value={quote.pricing.taxes} />
              )}
              {quote.pricing.otherCharges > 0 && (
                <PriceLine label="Other applicable charges" value={quote.pricing.otherCharges} />
              )}
              {quote.pricing.discount > 0 && (
                <PriceLine label="Discount" value={-quote.pricing.discount} />
              )}
              {quote.pricing.additionalCharges > 0 && (
                <PriceLine label="Additional charges" value={quote.pricing.additionalCharges} />
              )}
              <div className={styles.totalLine}>
                <strong>Total booking amount</strong>
                <strong>{currency.format(quote.pricing.total)}</strong>
              </div>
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
