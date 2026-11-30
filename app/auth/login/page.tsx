"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { Eye, EyeOff, Lock } from "lucide-react";
import Header from "@/app/components/Header";
import { safeInternalPath } from "@/app/components/bookingReviewClient";
import styles from "./Login.module.css";

export default function LoginPage() {
  const router = useRouter();
  const [redirectTo, setRedirectTo] = useState<string | null>(null);
  // Read the return destination on the client only. Only internal, validated
  // paths are honoured to prevent open redirects.
  useEffect(() => {
    const value = new URLSearchParams(window.location.search).get("redirect");
    setRedirectTo(safeInternalPath(value));
  }, []);
  const [accountType, setAccountType] = useState<"user" | "owner">("user");
  const [formData, setFormData] = useState({
    email: "",
    password: "",
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const apiUrl =
        accountType === "owner" ? "/api/owner/auth/login" : "/api/user/login";

      const response = await fetch(apiUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData),
        credentials: "include",
      });

      const data = await response.json();

      if (response.ok) {
        // Clear old localStorage data first
        localStorage.removeItem("user");
        localStorage.removeItem("ownerToken");

        if (accountType === "owner") {
          // Store owner data
          if (data.owner) {
            const userObj = {
              ...data.owner,
              role: "owner",
            };
            localStorage.setItem("user", JSON.stringify(userObj));
            localStorage.setItem("ownerToken", data.accessToken);
          }
          // Resume a booking review when login started from a property booking;
          // otherwise fall back to the owner dashboard.
          router.push(redirectTo || "/owner/dashboard");
        } else {
          console.log("Login successful:", {
            email: data.user.email,
            role: data.user.role,
          });
          localStorage.setItem("user", JSON.stringify(data.user));
          // Resume a booking review when login started from a property booking;
          // otherwise fall back to the homepage.
          router.push(redirectTo || "/");
        }
      } else {
        setError(data.error || "Login failed");
      }
    } catch (error) {
      console.error("Login error:", error);
      const errorMsg =
        error instanceof Error
          ? error.message
          : "An error occurred. Please try again.";
      setError(errorMsg);
    } finally {
      setLoading(false);
    }
  };

  const handleInputChange = (field: string, value: string) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
    setError("");
  };

  return (
    <>
      <Header solidHeader={true} />
      <div className={styles.shell}>
        <div className={styles.card}>
          <div className={styles.brand}>
            <div className={styles.logo}>
              <Image
                src="/logo.webp"
                alt="Yatra Expertz"
                width={52}
                height={52}
                priority
              />
            </div>
            <div className={styles.lockBadge}>
              <Lock size={13} /> Secure Login
            </div>
            <h1 className={styles.title}>Welcome Back</h1>
            <p className={styles.subtitle}>
              {accountType === "owner"
                ? "Login to manage your properties"
                : "Login to continue your journey"}
            </p>
          </div>

          <div className={styles.tabs}>
            <button
              type="button"
              className={`${styles.tab} ${accountType === "user" ? styles.tabActive : ""}`}
              onClick={() => {
                setAccountType("user");
                setError("");
              }}
            >
              Traveler Account
            </button>
            <button
              type="button"
              className={`${styles.tab} ${accountType === "owner" ? styles.tabActive : ""}`}
              onClick={() => {
                setAccountType("owner");
                setError("");
              }}
            >
              Property Owner
            </button>
          </div>

          {error && <div className={styles.errorBox}>{error}</div>}

          <form onSubmit={handleLogin}>
            <div className={styles.formGroup}>
              <label className={styles.label} htmlFor="login-email">
                Email Address
              </label>
              <input
                id="login-email"
                type="email"
                value={formData.email}
                onChange={(e) => handleInputChange("email", e.target.value)}
                placeholder="Enter your email"
                autoComplete="email"
                required
                className={styles.input}
              />
            </div>

            <div className={styles.formGroup}>
              <label className={styles.label} htmlFor="login-password">
                Password
              </label>
              <div className={styles.passwordWrap}>
                <input
                  id="login-password"
                  type={showPassword ? "text" : "password"}
                  value={formData.password}
                  onChange={(e) => handleInputChange("password", e.target.value)}
                  placeholder="Enter your password"
                  autoComplete="current-password"
                  required
                  className={`${styles.input} ${styles.passwordInput}`}
                />
                <button
                  type="button"
                  className={styles.togglePassword}
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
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
              className={`${styles.submitButton} ${
                accountType === "owner" ? styles.submitOwner : ""
              }`}
              disabled={loading || !formData.email || !formData.password}
            >
              {loading
                ? "Logging in..."
                : accountType === "owner"
                  ? "Login as Owner"
                  : "Login"}
            </button>
          </form>

          <p className={styles.footerNote}>
            Don&apos;t have an account?{" "}
            <Link href="/auth/register" className={styles.registerLink}>
              Sign Up
            </Link>
          </p>
        </div>
      </div>
    </>
  );
}
