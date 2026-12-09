"use client";

// Client-side helpers for the mandatory booking authentication checkpoint.
// These call the existing server-validated session and booking intent APIs.
// No authentication state or price is trusted on the client.

export type BookingIntentInput = {
  propertyType: "hotel" | "homestay";
  propertyId: string;
  roomId: string;
  checkIn: string;
  checkOut: string;
  rooms: number;
  guests: number;
  roomItems?: Array<{ roomId: string; roomCount: number }>;
  paymentOption?: "full" | "commission";
  guestDetails?: {
    name?: string;
    email?: string;
    phone?: string;
    specialRequests?: string;
  };
};

export type BookingSession = {
  authenticated: boolean;
  role?: "traveler" | "owner" | string;
  /** True when the session check itself failed (network/server error). */
  error?: boolean;
};

// Resolve the authoritative, server-validated authentication session.
export async function checkBookingSession(): Promise<BookingSession> {
  try {
    const response = await fetch("/api/auth/session", {
      credentials: "include",
      cache: "no-store",
    });
    if (response.status === 401 || response.status === 403) {
      return { authenticated: false };
    }
    if (!response.ok) return { authenticated: false, error: true };
    const data = await response.json();
    return { authenticated: Boolean(data?.authenticated), role: data?.role };
  } catch {
    return { authenticated: false, error: true };
  }
}

// Persist the customer's booking selection as a secure, expiring, cookie-bound
// booking intent. This does not create a booking or initialize payment.
export async function createBookingIntent(
  input: BookingIntentInput,
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const response = await fetch("/api/booking-review", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({
        ...input,
        guestDetails: input.guestDetails || {},
      }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data?.quote) {
      return {
        ok: false,
        error: data?.error || "Unable to prepare your booking review. Please try again.",
      };
    }
    return { ok: true };
  } catch {
    return {
      ok: false,
      error: "Unable to prepare your booking review. Please check your connection and try again.",
    };
  }
}

// Only allow validated internal return destinations (prevents open redirects).
export function safeInternalPath(value: string | null | undefined): string | null {
  if (!value) return null;
  const candidate = value.trim();
  if (!candidate.startsWith("/")) return null;
  if (candidate.startsWith("//")) return null;
  if (candidate.includes("://") || candidate.includes("\\")) return null;
  return candidate;
}

export const BOOKING_REVIEW_PATH = "/booking/review";
