"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { X, Lock } from "lucide-react";
import styles from "./BookingAuthModal.module.css";

export type BookingSelectionSummary = {
  propertyName: string;
  roomName: string;
  checkIn: string;
  checkOut: string;
  nights: number;
};

type BookingAuthModalProps = {
  open: boolean;
  onClose: () => void;
  onSuccess: () => void;
  selection?: BookingSelectionSummary | null;
  registerHref?: string;
};

export default function BookingAuthModal({
  open,
  onClose,
  onSuccess,
  selection,
  registerHref = "/auth/register?redirect=%2Fbooking%2Freview",
}: BookingAuthModalProps) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const dialogRef = useRef<HTMLDivElement>(null);
  const emailInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const focusableSelector =
      'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key !== "Tab") return;
      const container = dialogRef.current;
      if (!container) return;
      const nodes = Array.from(
        container.querySelectorAll<HTMLElement>(focusableSelector),
      ).filter((el) => el.offsetParent !== null || el === document.activeElement);
      if (nodes.length === 0) return;
      const first = nodes[0];
      const last = nodes[nodes.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", handleKey);
    const focusTimer = window.setTimeout(() => emailInputRef.current?.focus(), 50);
    return () => {
      window.clearTimeout(focusTimer);
      document.body.style.overflow = originalOverflow;
      document.removeEventListener("keydown", handleKey);
      previouslyFocused?.focus?.();
    };
  }, [open, onClose]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const attemptLogin = (loginRole: "user" | "owner") =>
        fetch("/api/user/login", {
          method: "POST",
          headers: { "Content-Type": "application/json"},
          credentials: "include",
          body: JSON.stringify({ email, password, role: loginRole }),
        });

      // Traveller accounts live in `users`; property owners may live in
      // `propertyowners`, which requires the owner role lookup.
      let response = await attemptLogin("user");
      let data = await response.json();
      if (!response.ok) {
        response = await attemptLogin("owner");
        data = await response.json();
      }
      if (!response.ok) {
        setError(data.error || "Login failed. Please try again.");
        return;
      }
      if (data.user?.role === "owner") {
        localStorage.setItem("ownerToken", data.accessToken || "");
        localStorage.setItem("ownerUser", JSON.stringify(data.user));
      } else {
        localStorage.removeItem("ownerToken");
        localStorage.removeItem("ownerUser");
      }
      localStorage.setItem("user", JSON.stringify(data.user));
      onSuccess();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "An error occurred. Please try again.",
      );
    } finally {
      setLoading(false);
    }
  };

  const formatDate = (value: string) => {
    try {
      const d = new Date(`${value}T00:00:00`);
      return d.toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
      });
    } catch {
      return value;
    }
  };

  return (
    <div
      className={styles.overlay}
      role="dialog"
      aria-modal="true"
      aria-labelledby="booking-auth-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className={styles.modal} ref={dialogRef}>
        <button
          type="button"
          className={styles.closeButton}
          onClick={onClose}
          aria-label="Close login"
        >
          <X size={20} />
        </button>

        <div className={styles.header}>
          <div className={styles.logo}>
            <Image
              src="/logo.webp"
              alt="Yatra Expertz"
              width={44}
              height={44}
              priority
            />
          </div>
          <div className={styles.lockBadge}>
            <Lock size={13} /> Secure Login
          </div>
          <h2 className={styles.title} id="booking-auth-title">
            Login to Continue Booking
          </h2>
          <p className={styles.subtitle}>
            Your perfect stay is just a few steps away.
          </p>
        </div>

        {selection && (
          <div className={styles.selectionSummary}>
            <div className={styles.selectionRow}>
              <span className={styles.selectionLabel}>Property</span>
              <span className={styles.selectionValue} title={selection.propertyName}>
                {selection.propertyName}
              </span>
            </div>
            <div className={styles.selectionRow}>
              <span className={styles.selectionLabel}>Room</span>
              <span className={styles.selectionValue} title={selection.roomName}>
                {selection.roomName}
              </span>
            </div>
            <div className={styles.selectionRow}>
              <span className={styles.selectionLabel}>Stay</span>
              <span className={styles.selectionValue}>
                {formatDate(selection.checkIn)} – {formatDate(selection.checkOut)} ({selection.nights}n)
              </span>
            </div>
          </div>
        )}

        {error && <div className={styles.errorBox}>{error}</div>}

        <form onSubmit={handleSubmit}>
          <div className={styles.formGroup}>
            <label className={styles.label} htmlFor="ba-email">
              Email Address
            </label>
            <input
              id="ba-email"
              ref={emailInputRef}
              type="email"
              className={styles.input}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Enter your email"
              autoComplete="email"
              required
            />
          </div>

          <div className={styles.formGroup}>
            <label className={styles.label} htmlFor="ba-password">
              Password
            </label>
            <div className={styles.passwordWrap}>
              <input
                id="ba-password"
                type={showPassword ? "text" : "password"}
                className={`${styles.input} ${styles.passwordInput}`}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                autoComplete="current-password"
                required
              />
              <button
                type="button"
                className={styles.togglePassword}
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                tabIndex={-1}
              >
                {showPassword ? "🙈" : "👁️"}
              </button>
            </div>
          </div>

          <div className={styles.forgotRow}>
            <Link href="/auth/forgot-password" className={styles.forgotLink}>
              Forgot Password?
            </Link>
          </div>

          <button
            type="submit"
            className={styles.submitButton}
            disabled={loading || !email || !password}
          >
            {loading ? "Logging in..." : "Login & Continue"}
          </button>
        </form>

        <p className={styles.registerRow}>
          Don&apos;t have an account?{" "}
          <Link href={registerHref} className={styles.registerLink}>
            Register Now
          </Link>
        </p>
      </div>
    </div>
  );
}
