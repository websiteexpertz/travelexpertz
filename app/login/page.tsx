"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import LoginPage from "@/app/auth/login/page";
import { safeInternalPath } from "@/app/components/bookingReviewClient";

/**
 * Public /login route (used by the printed QR code).
 *
 * Reuses the existing /auth/login experience verbatim — same Traveller /
 * Property Owner tabs, password login, forgot-password and sign-up links —
 * without duplicating any authentication logic. Authenticated visitors are
 * sent on using the same session check and role-based destinations as the
 * rest of the site.
 */
export default function LoginRoutePage() {
  const router = useRouter();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;

    const redirectParam = new URLSearchParams(window.location.search).get(
      "redirect"
    );
    const safeRedirect = safeInternalPath(redirectParam);

    fetch("/api/auth/session", { credentials: "include", cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((session) => {
        if (cancelled) return;
        if (session?.authenticated) {
          router.replace(
            safeRedirect || (session.role === "owner" ? "/owner/dashboard" : "/")
          );
          return;
        }
        setReady(true);
      })
      .catch(() => {
        if (!cancelled) setReady(true);
      });

    return () => {
      cancelled = true;
    };
  }, [router]);

  if (!ready) return null;
  return <LoginPage />;
}
