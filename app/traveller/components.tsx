"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import styles from "./dashboard.module.css";

export interface TravellerProfile {
  _id?: string;
  name?: string;
  email?: string;
  phone?: string;
  alternateContact?: string;
  profileImage?: string;
  countryCode?: string;
  country?: string;
  nationality?: string;
  gender?: string;
  dateOfBirth?: string;
  address?: string;
  city?: string;
  state?: string;
  pinCode?: string;
  aboutMe?: string;
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  notificationPreferences?: {
    bookingUpdates?: boolean;
    paymentNotifications?: boolean;
    promotionalEmails?: boolean;
  } | null;
  createdAt?: string;
  lastLogin?: string;
}

export interface TravellerBooking {
  _id: string;
  bookingReference?: string;
  propertyId: string;
  propertyName: string;
  propertyType: string;
  propertyCity?: string;
  roomType?: string;
  checkIn?: string;
  checkOut?: string;
  checkin?: string;
  checkout?: string;
  guests?: number;
  adults?: number;
  children?: number;
  rooms?: number;
  nights?: number;
  totalAmount?: number;
  bookingStatus: string;
  paymentStatus?: string;
  propertyImage?: string;
  bookingDate?: string;
  createdAt?: string;
}

export const ACTIVE_STATUSES = ["confirmed", "pending", "pending_payment", "awaiting_payment"];
export const PAST_STATUSES = ["completed", "checked_out"];
export const CANCELLED_STATUSES = ["cancelled", "canceled", "refunded"];

export function statusPillClass(status?: string) {
  const s = (status || "").toLowerCase();
  if (["confirmed", "completed", "success", "paid", "approved"].includes(s)) return styles.pillGreen;
  if (["pending", "pending_payment", "awaiting_payment", "processing", "refund_initiated"].includes(s)) return styles.pillAmber;
  if (["cancelled", "canceled", "failed", "declined", "rejected"].includes(s)) return styles.pillRed;
  if (["refunded", "refund"].includes(s)) return styles.pillViolet;
  return styles.pillGray;
}

export function statusLabel(status?: string) {
  const s = (status || "").toLowerCase();
  const map: Record<string, string> = {
    confirmed: "Confirmed",
    pending: "Pending",
    pending_payment: "Payment Pending",
    awaiting_payment: "Awaiting Payment",
    completed: "Completed",
    checked_out: "Checked Out",
    cancelled: "Cancelled",
    canceled: "Cancelled",
    refunded: "Refunded",
    success: "Paid",
    failed: "Failed",
    processing: "Processing",
    refund_initiated: "Refund Initiated",
    open: "Open",
    in_progress: "In Progress",
    resolved: "Resolved",
    closed: "Closed",
  };
  return map[s] || (status ? status.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()) : "Unknown");
}

export function formatDate(value?: string | Date | null) {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

export function formatDateTime(value?: string | Date | null) {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

export function formatMoney(amount?: number | null, currency = "INR") {
  const n = Number(amount);
  if (!Number.isFinite(n)) return "—";
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency,
    maximumFractionDigits: n % 1 === 0 ? 0 : 2,
  }).format(n);
}

export function nightsBetween(checkIn?: string, checkOut?: string) {
  if (!checkIn || !checkOut) return null;
  const a = new Date(checkIn).getTime();
  const b = new Date(checkOut).getTime();
  if (!Number.isFinite(a) || !Number.isFinite(b) || b <= a) return null;
  return Math.round((b - a) / 86400000);
}

export function bookingCheckIn(b: TravellerBooking) {
  return b.checkIn || b.checkin;
}
export function bookingCheckOut(b: TravellerBooking) {
  return b.checkOut || b.checkout;
}

export function useTravellerAuth() {
  const [user, setUser] = useState<TravellerProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/session", { cache: "no-store" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.authenticated) {
        setUser(null);
        setError("unauthenticated");
        return;
      }
      if (data.role !== "traveler") {
        setUser(null);
        setError("wrong_role");
        return;
      }
      const profileRes = await fetch("/api/auth/user-profile", { cache: "no-store" });
      if (profileRes.ok) {
        const profileData = await profileRes.json().catch(() => ({}));
        setUser({
          _id: profileData._id || data.userId,
          name: profileData.name || data.name || "Traveller",
          email: profileData.email || data.email || "",
          phone: profileData.phone || "",
          profileImage: profileData.profileImage || "",
          countryCode: profileData.countryCode || "",
        });
      } else {
        setUser({
          _id: data.userId,
          name: data.name || "Traveller",
          email: data.email || "",
          profileImage: "",
        });
      }
    } catch {
      setUser(null);
      setError("network");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return { user, loading, error, reload: load };
}

export function AuthGate({ children }: { children: React.ReactNode }) {
  const { user, loading, error } = useTravellerAuth();

  if (loading) {
    return (
      <div className={styles.authGate}>
        <div className={styles.spinner} />
        <span>Loading your account…</span>
      </div>
    );
  }

  if (!user) {
    const isWrongRole = error === "wrong_role";
    return (
      <div className={styles.authGate}>
        <h3 style={{ margin: 0, color: "#0f172a" }}>
          {isWrongRole ? "Owner account detected" : "Sign in required"}
        </h3>
        <p style={{ margin: 0, maxWidth: 420, textAlign: "center" }}>
          {isWrongRole
            ? "This dashboard is for traveller accounts. Please sign in with your traveller account, or open the owner dashboard."
            : "Please sign in to access your traveller dashboard."}
        </p>
        <div style={{ display: "flex", gap: 10 }}>
          <Link href="/auth/login" className={styles.primaryButton}>
            Sign In
          </Link>
          {isWrongRole && (
            <Link href="/owner" className={styles.secondaryButton}>
              Go to Owner Dashboard
            </Link>
          )}
        </div>
      </div>
    );
  }

  return <>{children}</>;
}

export function PageLoader({ label = "Loading…" }: { label?: string }) {
  return (
    <div className={styles.stateBox}>
      <div className={styles.spinner} />
      <span>{label}</span>
    </div>
  );
}

export function EmptyState({
  title,
  message,
  actionHref,
  actionLabel,
}: {
  title: string;
  message: string;
  actionHref?: string;
  actionLabel?: string;
}) {
  return (
    <div className={styles.stateBox}>
      <h4>{title}</h4>
      <p>{message}</p>
      {actionHref && actionLabel && (
        <Link href={actionHref} className={styles.primaryButton}>
          {actionLabel}
        </Link>
      )}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className={styles.stateBox}>
      <h4>Something went wrong</h4>
      <p className={styles.errorText}>{message}</p>
      {onRetry && (
        <button type="button" className={styles.secondaryButton} onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  );
}
