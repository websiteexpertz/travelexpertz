"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import styles from "../dashboard.module.css";
import {
  AuthGate,
  ErrorState,
  PageLoader,
  formatDate,
  formatMoney,
  bookingCheckIn,
  bookingCheckOut,
  statusLabel,
  statusPillClass,
  type TravellerBooking,
} from "../components";

type Tab = "all" | "upcoming" | "past" | "cancelled";

const TABS: { key: Tab; label: string }[] = [
  { key: "all", label: "All Bookings" },
  { key: "upcoming", label: "Upcoming" },
  { key: "past", label: "Past" },
  { key: "cancelled", label: "Cancelled" },
];

function isUpcoming(b: TravellerBooking) {
  const ci = new Date(bookingCheckIn(b) || 0).getTime();
  const s = (b.bookingStatus || "").toLowerCase();
  return ci >= Date.now() - 86400000 && !["cancelled", "canceled", "completed", "checked_out", "refunded"].includes(s);
}
function isPast(b: TravellerBooking) {
  const co = new Date(bookingCheckOut(b) || bookingCheckIn(b) || 0).getTime();
  const s = (b.bookingStatus || "").toLowerCase();
  return ["completed", "checked_out", "cancelled", "canceled", "refunded"].includes(s) || (co > 0 && co < Date.now());
}
function isCancelled(b: TravellerBooking) {
  return ["cancelled", "canceled", "refunded"].includes((b.bookingStatus || "").toLowerCase());
}

function BookingRow({ booking }: { booking: TravellerBooking }) {
  const checkIn = bookingCheckIn(booking);
  const checkOut = bookingCheckOut(booking);
  return (
    <Link href={`/traveller/bookings/${booking._id}`} className={styles.bookingCard} style={{ display: "block", textDecoration: "none", color: "inherit" }}>
      <div className={styles.bookingTop}>
        <div>
          <div className={styles.bookingRef}>#{booking.bookingReference || booking._id.slice(-8).toUpperCase()}</div>
          <h4 style={{ margin: "4px 0 6px", fontSize: 16 }}>{booking.propertyName}</h4>
          <p style={{ margin: 0, fontSize: 13, color: "#64748b" }}>
            {[booking.propertyCity, booking.roomType].filter(Boolean).join(" · ")}
          </p>
        </div>
        <span className={`${styles.pill} ${statusPillClass(booking.bookingStatus)}`}>{statusLabel(booking.bookingStatus)}</span>
      </div>
      <div className={styles.bookingDates} style={{ marginTop: 14 }}>
        <div><span>Check-in</span><strong>{formatDate(checkIn)}</strong></div>
        <div><span>Check-out</span><strong>{formatDate(checkOut)}</strong></div>
        <div><span>Guests</span><strong>{booking.guests || booking.adults || "—"}</strong></div>
        <div><span>Total</span><strong>{formatMoney(booking.totalAmount)}</strong></div>
      </div>
    </Link>
  );
}

function TravellerBookingsPage() {
  const [bookings, setBookings] = useState<TravellerBooking[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("all");
  const [query, setQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/user/bookings?limit=200", { cache: "no-store" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to load bookings");
      setBookings(data.bookings || []);
    } catch (e: any) {
      setError(e?.message || "Failed to load bookings");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    let list = bookings;
    if (tab === "upcoming") list = list.filter(isUpcoming);
    else if (tab === "past") list = list.filter(isPast);
    else if (tab === "cancelled") list = list.filter(isCancelled);
    if (typeFilter) list = list.filter((b) => (b.propertyType || "").toLowerCase() === typeFilter);
    if (query.trim()) {
      const q = query.toLowerCase();
      list = list.filter((b) =>
        [b.propertyName, b.bookingReference, b.propertyCity, b.roomType]
          .filter(Boolean)
          .some((v) => String(v).toLowerCase().includes(q))
      );
    }
    return list.sort(
      (a, b) => new Date(bookingCheckIn(b) || 0).getTime() - new Date(bookingCheckIn(a) || 0).getTime()
    );
  }, [bookings, tab, typeFilter, query]);

  const types = useMemo(
    () => Array.from(new Set(bookings.map((b) => b.propertyType).filter(Boolean))),
    [bookings]
  );

  return (
    <AuthGate>
      <div>
        <div className={styles.pageHeader}>
          <h2>My Bookings</h2>
          <p>All your hotel and homestay reservations in one place.</p>
        </div>

        <div className={styles.tabs}>
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              className={`${styles.tab} ${tab === t.key ? styles.tabActive : ""}`}
              onClick={() => setTab(t.key)}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className={styles.toolbar}>
          <input
            type="search"
            placeholder="Search by property, booking ID or city…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
            <option value="">All property types</option>
            {types.map((t) => (
              <option key={t} value={t}>{t === "homestay" ? "Homestay" : t === "hotel" ? "Hotel" : t}</option>
            ))}
          </select>
        </div>

        {loading ? (
          <PageLoader label="Loading bookings…" />
        ) : error ? (
          <ErrorState message={error} onRetry={load} />
        ) : filtered.length === 0 ? (
          <div className={styles.card}>
            <div className={styles.stateBox}>
              <h4>{tab === "all" ? "No bookings yet" : `No ${tab} bookings`}</h4>
              <p>When you book a stay it will show up here with full details.</p>
              <Link href="/homestays" className={styles.primaryButton}>Explore Stays</Link>
            </div>
          </div>
        ) : (
          filtered.map((b) => <BookingRow key={b._id} booking={b} />)
        )}
      </div>
    </AuthGate>
  );
}

export default TravellerBookingsPage;
