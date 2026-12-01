"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import styles from "./dashboard.module.css";
import {
  AuthGate,
  ErrorState,
  PageLoader,
  formatDate,
  formatMoney,
  nightsBetween,
  bookingCheckIn,
  bookingCheckOut,
  statusLabel,
  statusPillClass,
  type TravellerBooking,
} from "./components";

const ICON = {
  calendar: (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
  ),
  hotel: (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 21h18"/><path d="M5 21V7l7-4 7 4v14"/><path d="M9 9h1M14 9h1M9 13h1M14 13h1M9 17h1M14 17h1"/></svg>
  ),
  wallet: (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 12V7H5a2 2 0 0 1 0-4h14v4"/><path d="M3 5v14a2 2 0 0 0 2 2h16v-5"/><path d="M18 12a2 2 0 0 0 0 4h4v-4z"/></svg>
  ),
  heart: (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>
  ),
  star: (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>
  ),
  headset: (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 18v-6a9 9 0 0 1 18 0v6"/><path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z"/></svg>
  ),
  shield: (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
  ),
  eye: (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
  ),
  home: (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>
  ),
  search: (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
  ),
  arrow: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>
  ),
  download: (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
  ),
  support: (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
  ),
};

function BookingCard({ booking }: { booking: TravellerBooking }) {
  const checkIn = bookingCheckIn(booking);
  const checkOut = bookingCheckOut(booking);
  const nights = nightsBetween(checkIn, checkOut) ?? booking.nights;
  const href = `/traveller/bookings/${booking._id}`;
  return (
    <div className={styles.bookingCard}>
      <div className={styles.bookingTop}>
        <div>
          <div className={styles.bookingRef}>#{booking.bookingReference || booking._id.slice(-8).toUpperCase()}</div>
          <span className={`${styles.pill} ${statusPillClass(booking.bookingStatus)}`}>
            {statusLabel(booking.bookingStatus)}
          </span>
        </div>
        <Link href={href} className={styles.secondaryButton} style={{ padding: "7px 14px", fontSize: 13 }}>
          View Details
        </Link>
      </div>
      <div className={styles.bookingBody}>
        <div className={styles.bookingThumb}>
          {booking.propertyImage ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={booking.propertyImage} alt={booking.propertyName} />
          ) : (
            ICON.home
          )}
        </div>
        <div className={styles.bookingInfo}>
          <h4>{booking.propertyName}</h4>
          <p>
            {[booking.propertyCity, booking.roomType].filter(Boolean).join(" · ") ||
              (booking.propertyType === "homestay" ? "Homestay" : "Hotel")}
          </p>
          <div className={styles.bookingDates}>
            <div>
              <span>Check-in</span>
              <strong>{formatDate(checkIn)}</strong>
            </div>
            <div>
              <span>Check-out</span>
              <strong>{formatDate(checkOut)}</strong>
            </div>
          </div>
        </div>
      </div>
      <div className={styles.bookingAmounts}>
        <div className={styles.row}>
          <span>{nights ? `${nights} night${nights === 1 ? "" : "s"}` : "Stay"}</span>
          <span>{booking.guests || booking.adults || "—"} guest{(booking.guests || booking.adults || 1) === 1 ? "" : "s"}</span>
        </div>
        <div className={`${styles.row} ${styles.total}`}>
          <span>Total</span>
          <span>{formatMoney(booking.totalAmount)}</span>
        </div>
      </div>
      <div className={styles.bookingActions}>
        <Link href={`/hotels/${booking.propertyId}`} className={styles.secondaryButton} style={{ padding: "7px 14px", fontSize: 13 }}>
          View Property
        </Link>
        {booking.bookingStatus === "pending_payment" || booking.bookingStatus === "awaiting_payment" ? (
          <Link href={`/booking/payment?bookingId=${booking._id}`} className={styles.primaryButton} style={{ padding: "7px 14px", fontSize: 13 }}>
            Complete Payment
          </Link>
        ) : null}
      </div>
    </div>
  );
}

function TravellerDashboard() {
  const [bookings, setBookings] = useState<TravellerBooking[]>([]);
  const [wishlistCount, setWishlistCount] = useState(0);
  const [userName, setUserName] = useState("Traveller");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [bRes, wRes, pRes] = await Promise.all([
        fetch("/api/user/bookings?limit=50", { cache: "no-store" }),
        fetch("/api/user/wishlist", { cache: "no-store" }),
        fetch("/api/auth/user-profile", { cache: "no-store" }),
      ]);
      if (bRes.ok) {
        const data = await bRes.json();
        setBookings(data.bookings || []);
      } else {
        throw new Error("Failed to load bookings");
      }
      if (wRes.ok) {
        const wData = await wRes.json();
        setWishlistCount(Array.isArray(wData.items) ? wData.items.length : wData.items?.length || 0);
      }
      if (pRes.ok) {
        const pData = await pRes.json();
        if (pData.name) setUserName(pData.name);
      }
    } catch (e: any) {
      setError(e?.message || "Failed to load dashboard");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const upcoming = bookings
    .filter((b) => {
      const ci = new Date(bookingCheckIn(b) || 0).getTime();
      return ci >= Date.now() - 86400000 && !["cancelled", "canceled", "completed", "checked_out", "refunded"].includes((b.bookingStatus || "").toLowerCase());
    })
    .sort((a, b) => new Date(bookingCheckIn(a) || 0).getTime() - new Date(bookingCheckIn(b) || 0).getTime())
    .slice(0, 3);

  const totalSpent = bookings
    .filter((b) => ["confirmed", "completed", "checked_out", "paid"].includes((b.bookingStatus || "").toLowerCase()) || b.paymentStatus === "success")
    .reduce((sum, b) => sum + (Number(b.totalAmount) || 0), 0);

  const activeCount = bookings.filter((b) => ["confirmed", "pending", "pending_payment", "awaiting_payment"].includes((b.bookingStatus || "").toLowerCase())).length;
  const completedCount = bookings.filter((b) => ["completed", "checked_out"].includes((b.bookingStatus || "").toLowerCase())).length;

  return (
    <div>
      <div className={styles.pageHeader}>
        <h2>Welcome back{userName !== "Traveller" ? `, ${userName.split(" ")[0]}` : ""}</h2>
        <p>Here&apos;s what&apos;s happening with your travels.</p>
      </div>

      <div className={styles.welcomeBanner}>
        <div>
          <h2>Ready for your next trip?</h2>
          <p>Explore stays across India and start planning your next getaway.</p>
        </div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <Link href="/homestays" className={styles.primaryButton}>
            {ICON.search} Explore Stays
          </Link>
          <Link href="/traveller/bookings" className={styles.secondaryButton} style={{ background: "transparent", color: "#fff", borderColor: "rgba(255,255,255,0.4)" }}>
            {ICON.calendar} My Bookings
          </Link>
        </div>
      </div>

      {loading ? (
        <PageLoader label="Loading your dashboard…" />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : (
        <>
          <div className={styles.kpiGrid} style={{ marginTop: 22 }}>
            <div className={styles.kpiCard}>
              <div className={`${styles.kpiIcon} ${styles.kpiIconBlue}`}>{ICON.calendar}</div>
              <div>
                <div className={styles.kpiValue}>{activeCount}</div>
                <div className={styles.kpiLabel}>Active Bookings</div>
              </div>
            </div>
            <div className={styles.kpiCard}>
              <div className={`${styles.kpiIcon} ${styles.kpiIconGreen}`}>{ICON.hotel}</div>
              <div>
                <div className={styles.kpiValue}>{completedCount}</div>
                <div className={styles.kpiLabel}>Completed Stays</div>
              </div>
            </div>
            <Link href="/traveller/payments" className={styles.kpiCard}>
              <div className={`${styles.kpiIcon} ${styles.kpiIconViolet}`}>{ICON.wallet}</div>
              <div>
                <div className={styles.kpiValue}>{formatMoney(totalSpent)}</div>
                <div className={styles.kpiLabel}>Total Spent</div>
              </div>
            </Link>
            <Link href="/traveller/wishlist" className={styles.kpiCard}>
              <div className={`${styles.kpiIcon} ${styles.kpiIconAmber}`}>{ICON.heart}</div>
              <div>
                <div className={styles.kpiValue}>{wishlistCount}</div>
                <div className={styles.kpiLabel}>Wishlist Places</div>
              </div>
            </Link>
          </div>

          <div className={styles.sectionHead}>
            <h3>Upcoming Trips</h3>
            <Link href="/traveller/bookings">View All Bookings {ICON.arrow}</Link>
          </div>
          {upcoming.length === 0 ? (
            <div className={styles.card}>
              <EmptyStateInline
                title="No upcoming trips"
                message="When you book a stay, it will appear here. Start exploring homestays and hotels."
                href="/homestays"
                label="Explore Stays"
              />
            </div>
          ) : (
            upcoming.map((b) => <BookingCard key={b._id} booking={b} />)
          )}

          <div className={styles.sectionHead}>
            <h3>Quick Actions</h3>
          </div>
          <div className={styles.actionGrid}>
            <Link href="/traveller/bookings" className={styles.actionCard}>
              {ICON.calendar}
              <strong>View My Bookings</strong>
              <small>Check confirmations and trip details</small>
            </Link>
            <Link href="/traveller/wishlist" className={styles.actionCard}>
              {ICON.heart}
              <strong>My Wishlist</strong>
              <small>Places you want to visit</small>
            </Link>
            <Link href="/traveller/reviews" className={styles.actionCard}>
              {ICON.star}
              <strong>My Reviews</strong>
              <small>Reviews you&apos;ve written</small>
            </Link>
            <Link href="/traveller/support" className={styles.actionCard}>
              {ICON.headset}
              <strong>Customer Support</strong>
              <small>Get help with bookings</small>
            </Link>
            <Link href="/traveller/profile" className={styles.actionCard}>
              {ICON.eye}
              <strong>My Profile</strong>
              <small>Personal information & preferences</small>
            </Link>
            <Link href="/traveller/security" className={styles.actionCard}>
              {ICON.shield}
              <strong>Account & Security</strong>
              <small>Password, sessions & privacy</small>
            </Link>
          </div>
        </>
      )}
    </div>
  );
}

function EmptyStateInline({ title, message, href, label }: { title: string; message: string; href: string; label: string }) {
  return (
    <div className={styles.stateBox}>
      <h4>{title}</h4>
      <p>{message}</p>
      <Link href={href} className={styles.primaryButton}>{label}</Link>
    </div>
  );
}

export default function TravellerDashboardPage() {
  return (
    <AuthGate>
      <TravellerDashboard />
    </AuthGate>
  );
}
