"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import styles from "../../dashboard.module.css";
import {
  AuthGate,
  ErrorState,
  PageLoader,
  formatDate,
  formatDateTime,
  formatMoney,
  nightsBetween,
  bookingCheckIn,
  bookingCheckOut,
  statusLabel,
  statusPillClass,
  type TravellerBooking,
} from "../../components";

interface BookingDetail extends TravellerBooking {
  guestDetails?: any;
  pricing?: any;
  cancellationPolicy?: any;
  specialRequests?: string;
  paymentMethod?: string;
  paymentId?: string;
  orderId?: string;
  paidAmount?: number;
  totalPrice?: number;
  documents?: { _id: string; type: string; name: string }[];
  propertyAddress?: string;
  propertyPhone?: string;
  checkInTime?: string;
  checkOutTime?: string;
}

function TravellerBookingDetailPage() {
  const params = useParams();
  const router = useRouter();
  const id = String(params?.id || "");
  const [booking, setBooking] = useState<BookingDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [cancelMsg, setCancelMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/bookings?id=${encodeURIComponent(id)}`, { cache: "no-store" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to load booking");
      setBooking(data.booking || data);
    } catch (e: any) {
      setError(e?.message || "Failed to load booking");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const cancelBooking = async () => {
    if (!booking) return;
    const reason = window.prompt("Reason for cancellation (optional):", "") ?? "";
    setCancelling(true);
    setCancelMsg(null);
    try {
      const res = await fetch(`/api/bookings/${booking._id}/cancel`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Cancellation failed");
      setCancelMsg("Booking cancelled successfully.");
      await load();
    } catch (e: any) {
      setCancelMsg(e?.message || "Failed to cancel booking");
    } finally {
      setCancelling(false);
    }
  };

  const status = (booking?.bookingStatus || "").toLowerCase();
  const canCancel = booking && !["cancelled", "canceled", "completed", "checked_out", "refunded"].includes(status);
  const canPay = booking && ["pending_payment", "awaiting_payment", "pending"].includes(status) && (booking.paymentStatus || "").toLowerCase() !== "success";
  const checkIn = booking ? bookingCheckIn(booking) : undefined;
  const checkOut = booking ? bookingCheckOut(booking) : undefined;
  const nights = nightsBetween(checkIn, checkOut);
  const guest = booking?.guestDetails || {};

  return (
    <AuthGate>
      <div>
        <div style={{ marginBottom: 16 }}>
          <Link href="/traveller/bookings" style={{ fontSize: 13, color: "#0066cc", textDecoration: "none", fontWeight: 600 }}>
            ← Back to My Bookings
          </Link>
        </div>

        {loading ? (
          <PageLoader label="Loading booking…" />
        ) : error || !booking ? (
          <ErrorState message={error || "Booking not found"} onRetry={load} />
        ) : (
          <>
            <div className={styles.pageHeader} style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
              <div>
                <h2>{booking.propertyName}</h2>
                <p>
                  Booking #{booking.bookingReference || booking._id.slice(-8).toUpperCase()} · Booked on {formatDate(booking.createdAt || booking.bookingDate)}
                </p>
              </div>
              <span className={`${styles.pill} ${statusPillClass(booking.bookingStatus)}`} style={{ fontSize: 13, padding: "6px 14px" }}>
                {statusLabel(booking.bookingStatus)}
              </span>
            </div>

            {cancelMsg && <p className={styles.successText} style={{ marginBottom: 12 }}>{cancelMsg}</p>}

            <div className={styles.detailGrid}>
              <div>
                <div className={styles.card}>
                  <h3 className={styles.cardTitle}>Trip Details</h3>
                  <div className={styles.bookingDates} style={{ border: "none", padding: 0, margin: "10px 0" }}>
                    <div><span>Check-in</span><strong>{formatDate(checkIn)}</strong></div>
                    <div><span>Check-out</span><strong>{formatDate(checkOut)}</strong></div>
                    <div><span>Nights</span><strong>{nights ?? "—"}</strong></div>
                    <div><span>Guests</span><strong>{booking.guests || booking.adults || "—"}</strong></div>
                    <div><span>Rooms</span><strong>{booking.rooms || 1}</strong></div>
                    <div><span>Room Type</span><strong>{booking.roomType || "—"}</strong></div>
                  </div>
                  {(booking.propertyAddress || booking.propertyPhone || booking.checkInTime || booking.checkOutTime) && (
                    <div style={{ marginTop: 8 }}>
                      {booking.propertyAddress && <div className={styles.kv}><span>Property address</span><strong>{booking.propertyAddress}</strong></div>}
                      {booking.propertyPhone && <div className={styles.kv}><span>Property phone</span><strong>{booking.propertyPhone}</strong></div>}
                      {booking.checkInTime && <div className={styles.kv}><span>Check-in time</span><strong>{booking.checkInTime}</strong></div>}
                      {booking.checkOutTime && <div className={styles.kv}><span>Check-out time</span><strong>{booking.checkOutTime}</strong></div>}
                    </div>
                  )}
                </div>

                <div className={styles.card}>
                  <h3 className={styles.cardTitle}>Guest Information</h3>
                  <div className={styles.kv}><span>Name</span><strong>{guest.name || guest.fullName || "—"}</strong></div>
                  <div className={styles.kv}><span>Email</span><strong>{guest.email || "—"}</strong></div>
                  <div className={styles.kv}><span>Phone</span><strong>{guest.phone || guest.mobile || "—"}</strong></div>
                  {guest.guestCount !== undefined && <div className={styles.kv}><span>Guests</span><strong>{guest.guestCount}</strong></div>}
                  {booking.specialRequests && (
                    <div style={{ marginTop: 10 }}>
                      <span style={{ fontSize: 13, color: "#64748b" }}>Special requests</span>
                      <p style={{ margin: "4px 0 0", fontSize: 14, color: "#0f172a" }}>{booking.specialRequests}</p>
                    </div>
                  )}
                </div>

                {booking.documents && booking.documents.length > 0 && (
                  <div className={styles.card}>
                    <h3 className={styles.cardTitle}>Booking Documents</h3>
                    <p className={styles.cardSub}>Vouchers and invoices generated for this booking.</p>
                    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                      {booking.documents.map((doc: any) => (
                        <a
                          key={doc._id}
                          href={`/api/bookings/${booking._id}/documents/${doc._id}`}
                          target="_blank"
                          rel="noreferrer"
                          className={styles.secondaryButton}
                          style={{ textDecoration: "none", justifyContent: "flex-start" }}
                        >
                          Download {doc.type === "voucher" ? "Voucher" : doc.type === "invoice" ? "Invoice" : "Document"} ({doc.name || "PDF"})
                        </a>
                      ))}
                    </div>
                  </div>
                )}

                <div className={styles.card}>
                  <h3 className={styles.cardTitle}>Need Help?</h3>
                  <p className={styles.cardSub}>Questions about this booking? Our support team can help.</p>
                  <Link href={`/traveller/support?booking=${booking.bookingReference || booking._id}`} className={styles.secondaryButton}>
                    Contact Support
                  </Link>
                </div>
              </div>

              <div>
                <div className={styles.card}>
                  <h3 className={styles.cardTitle}>Price Breakdown</h3>
                  {(() => {
                    const p = booking.pricing || {};
                    const rows: [string, any][] = [];
                    const roomCharges = Array.isArray(p.roomCharges) ? p.roomCharges : [];
                    if (roomCharges.length > 0) {
                      for (const charge of roomCharges) {
                        rows.push([
                          `Room charges — ${charge.name || "Room"}`,
                          charge.amount ?? charge.discountedAccommodation,
                        ]);
                      }
                    } else {
                      rows.push(["Room tariff", p.accommodation ?? p.roomTariffTotal ?? p.subtotal]);
                    }
                    const taxComponents = Array.isArray(p.taxBreakdown?.components)
                      ? p.taxBreakdown.components
                      : [];
                    if (taxComponents.length > 0) {
                      for (const component of taxComponents) {
                        rows.push([
                          `${component.label || "Accommodation Tax"} (${component.rate}%)`,
                          component.taxAmount,
                        ]);
                      }
                    } else {
                      rows.push(["Taxes & fees", p.taxes ?? p.taxesTotal]);
                    }
                    rows.push(["Discount", p.discountAmount ?? p.discount]);
                    rows.push(["Platform fee", p.platformFee ?? p.serviceFee]);
                    return (
                      <>
                        {rows.filter(([, v]) => v !== undefined && v !== null && Number(v) !== 0).map(([label, v]) => (
                          <div key={label} className={styles.kv}>
                            <span>{label}</span>
                            <strong>{formatMoney(Number(v))}</strong>
                          </div>
                        ))}
                        <div className={styles.kv} style={{ borderTop: "1px solid #e2e8f0", marginTop: 6, paddingTop: 10 }}>
                          <span>Total</span>
                          <strong style={{ fontSize: 16 }}>{formatMoney(booking.totalAmount ?? booking.totalPrice)}</strong>
                        </div>
                        <div className={styles.kv}>
                          <span>Paid</span>
                          <strong>{formatMoney(booking.paidAmount ?? (booking.paymentStatus === "success" ? (booking.totalAmount ?? booking.totalPrice) : 0))}</strong>
                        </div>
                        <div className={styles.kv}>
                          <span>Payment status</span>
                          <strong>{statusLabel(booking.paymentStatus || "pending")}</strong>
                        </div>
                        {booking.paymentMethod && (
                          <div className={styles.kv}><span>Method</span><strong>{booking.paymentMethod}</strong></div>
                        )}
                      </>
                    );
                  })()}
                </div>

                <div className={styles.card}>
                  <h3 className={styles.cardTitle}>Cancellation & Refund</h3>
                  {booking.cancellationPolicy ? (
                    <p style={{ fontSize: 13, color: "#475569", margin: "0 0 10px" }}>
                      {typeof booking.cancellationPolicy === "string"
                        ? booking.cancellationPolicy
                        : booking.cancellationPolicy.summary || JSON.stringify(booking.cancellationPolicy)}
                    </p>
                  ) : (
                    <p style={{ fontSize: 13, color: "#64748b", margin: "0 0 10px" }}>
                      Cancellation terms are shown at checkout. Refunds are processed to the original payment method.
                    </p>
                  )}
                  <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                    {canPay && (
                      <Link href={`/booking/payment?bookingId=${booking._id}`} className={styles.primaryButton}>
                        Complete Payment
                      </Link>
                    )}
                    {canCancel && (
                      <button type="button" className={styles.dangerButton} onClick={cancelBooking} disabled={cancelling}>
                        {cancelling ? "Cancelling…" : "Cancel Booking"}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </AuthGate>
  );
}

export default TravellerBookingDetailPage;
