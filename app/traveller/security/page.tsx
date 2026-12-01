"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import styles from "../dashboard.module.css";
import { AuthGate, PageLoader, formatDateTime, type TravellerProfile } from "../components";

interface Session {
  id: string;
  device: string;
  browser: string;
  ipAddress: string;
  location: string;
  createdAt?: string;
  lastUsedAt?: string;
  isCurrent?: boolean;
}

function SecurityPage() {
  const router = useRouter();
  const [profile, setProfile] = useState<TravellerProfile | null>(null);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [loading, setLoading] = useState(true);
  const [pw, setPw] = useState({ currentPassword: "", newPassword: "", confirmPassword: "" });
  const [pwBusy, setPwBusy] = useState(false);
  const [pwMsg, setPwMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [sessBusy, setSessBusy] = useState<string | null>(null);
  const [sessMsg, setSessMsg] = useState<string | null>(null);
  const [showPw, setShowPw] = useState({ current: false, next: false, confirm: false });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [pRes, sRes] = await Promise.all([
        fetch("/api/user/profile", { cache: "no-store" }),
        fetch("/api/user/sessions", { cache: "no-store" }),
      ]);
      if (pRes.ok) setProfile(await pRes.json());
      if (sRes.ok) {
        const d = await sRes.json();
        setSessions(d.sessions || []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const changePassword = async () => {
    setPwMsg(null);
    if (pw.newPassword.length < 8) {
      setPwMsg({ type: "err", text: "New password must be at least 8 characters." });
      return;
    }
    if (pw.newPassword !== pw.confirmPassword) {
      setPwMsg({ type: "err", text: "New passwords do not match." });
      return;
    }
    setPwBusy(true);
    try {
      const res = await fetch("/api/user/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentPassword: pw.currentPassword,
          newPassword: pw.newPassword,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to change password");
      setPwMsg({ type: "ok", text: "Password changed successfully." });
      setPw({ currentPassword: "", newPassword: "", confirmPassword: "" });
    } catch (e: any) {
      setPwMsg({ type: "err", text: e?.message || "Failed to change password" });
    } finally {
      setPwBusy(false);
    }
  };

  const revokeSession = async (id: string) => {
    setSessBusy(id);
    setSessMsg(null);
    try {
      const res = await fetch("/api/user/sessions", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      if (!res.ok) throw new Error("Failed to revoke session");
      setSessions((s) => s.filter((x) => x.id !== id));
      setSessMsg("Session signed out.");
    } catch {
      setSessMsg("Failed to revoke session.");
    } finally {
      setSessBusy(null);
    }
  };

  const logoutAll = async () => {
    if (!window.confirm("Sign out of all devices? You will need to sign in again everywhere.")) return;
    await fetch("/api/user/sessions", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ all: true }),
    });
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/auth/login");
  };

  const pwInput = (key: "current" | "next" | "confirm", label: string, value: string, onChange: (v: string) => void) => (
    <div className={styles.field}>
      <label>{label}</label>
      <div style={{ position: "relative" }}>
        <input
          type={showPw[key] ? "text" : "password"}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          style={{ paddingRight: 64 }}
          autoComplete={key === "current" ? "current-password" : "new-password"}
        />
        <button
          type="button"
          onClick={() => setShowPw((s) => ({ ...s, [key]: !s[key] }))}
          style={{ position: "absolute", right: 8, top: "50%", transform: "translateY(-50%)", background: "none", border: "none", color: "#64748b", cursor: "pointer", fontSize: 12, fontWeight: 600 }}
        >
          {showPw[key] ? "Hide" : "Show"}
        </button>
      </div>
    </div>
  );

  return (
    <AuthGate>
      <div>
        <div className={styles.pageHeader}>
          <h2>Account & Security</h2>
          <p>Password, active sessions, and privacy settings.</p>
        </div>

        {loading ? (
          <PageLoader label="Loading security settings…" />
        ) : (
          <>
            <div className={styles.card}>
              <h3 className={styles.cardTitle}>Change Password</h3>
              <p className={styles.cardSub}>Use a strong password you don&apos;t use elsewhere.</p>
              <div className={styles.formGrid}>
                {pwInput("current", "Current Password", pw.currentPassword, (v) => setPw((p) => ({ ...p, currentPassword: v })))}
                {pwInput("next", "New Password", pw.newPassword, (v) => setPw((p) => ({ ...p, newPassword: v })))}
                {pwInput("confirm", "Confirm New Password", pw.confirmPassword, (v) => setPw((p) => ({ ...p, confirmPassword: v })))}
              </div>
              {pwMsg && <p className={pwMsg.type === "ok" ? styles.successText : styles.errorText} style={{ marginTop: 10 }}>{pwMsg.text}</p>}
              <div className={styles.formActions}>
                <button type="button" className={styles.primaryButton} disabled={pwBusy} onClick={changePassword}>
                  {pwBusy ? "Updating…" : "Update Password"}
                </button>
              </div>
            </div>

            <div className={styles.card}>
              <h3 className={styles.cardTitle}>Account Verification</h3>
              <div className={styles.kv}><span>Email</span><strong>{profile?.email || "—"}</strong></div>
              <div className={styles.kv}>
                <span>Email status</span>
                <strong>{profile?.email ? "Registered" : "Not set"}</strong>
              </div>
              <div className={styles.kv}>
                <span>Mobile</span>
                <strong>{profile?.phone ? `+${profile.countryCode || "91"} ${profile.phone}` : "Not added"}</strong>
              </div>
              <p className={styles.cardSub} style={{ marginTop: 10 }}>
                Phone verification is completed during booking checkout via OTP. You can add or update your mobile number in <a href="/traveller/profile" style={{ color: "#0066cc" }}>My Profile</a>.
              </p>
            </div>

            <div className={styles.card}>
              <h3 className={styles.cardTitle}>Active Sessions</h3>
              <p className={styles.cardSub}>Devices currently signed in to your account.</p>
              {sessMsg && <p className={styles.successText}>{sessMsg}</p>}
              {sessions.length === 0 ? (
                <p style={{ color: "#64748b", fontSize: 13 }}>No active sessions found.</p>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  {sessions.map((s) => (
                    <div key={s.id} className={styles.kv} style={{ alignItems: "center" }}>
                      <span>
                        <strong style={{ display: "block", color: "#0f172a" }}>
                          {s.device}{s.isCurrent ? " (This device)" : ""}
                        </strong>
                        <small style={{ color: "#94a3b8" }}>
                          {[s.browser, s.ipAddress, s.location].filter(Boolean).join(" · ") || "Unknown"}
                          {s.lastUsedAt ? ` · Last active ${formatDateTime(s.lastUsedAt)}` : ""}
                        </small>
                      </span>
                      {!s.isCurrent && (
                        <button
                          type="button"
                          className={styles.dangerButton}
                          style={{ padding: "6px 12px", fontSize: 12 }}
                          disabled={sessBusy === s.id}
                          onClick={() => revokeSession(s.id)}
                        >
                          {sessBusy === s.id ? "…" : "Sign out"}
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
              <div className={styles.formActions} style={{ justifyContent: "flex-start" }}>
                <button type="button" className={styles.dangerButton} onClick={logoutAll}>
                  Sign Out All Devices
                </button>
              </div>
            </div>

            <div className={styles.card}>
              <h3 className={styles.cardTitle}>Privacy & Data</h3>
              <p style={{ fontSize: 13, color: "#475569", margin: "0 0 10px" }}>
                Your personal information is used to process bookings, send booking updates, and comply with legal requirements.
                We never sell your data to third parties.
              </p>
              <div className={styles.kv}><span>Profile visibility</span><strong>Private to you and booked hosts</strong></div>
              <div className={styles.kv}><span>Marketing emails</span><strong>{profile?.notificationPreferences?.promotionalEmails ? "Enabled" : "Disabled"}</strong></div>
              <p className={styles.cardSub} style={{ marginTop: 10 }}>
                Manage marketing preferences in <a href="/traveller/profile" style={{ color: "#0066cc" }}>My Profile → Notification Preferences</a>.
              </p>
            </div>

            <div className={styles.card} style={{ borderColor: "#fecaca" }}>
              <h3 className={styles.cardTitle} style={{ color: "#dc2626" }}>Danger Zone</h3>
              <p className={styles.cardSub}>
                Deleting your account permanently removes your profile, bookings history, reviews, and wishlist.
                This action cannot be undone.
              </p>
              <a href="/support" className={styles.dangerButton} style={{ textDecoration: "none" }}>
                Request Account Deletion
              </a>
            </div>
          </>
        )}
      </div>
    </AuthGate>
  );
}

export default SecurityPage;
