"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import styles from "../dashboard.module.css";
import {
  AuthGate,
  ErrorState,
  PageLoader,
  formatDate,
  type TravellerProfile,
} from "../components";

const GENDERS = ["", "Male", "Female", "Other", "Prefer not to say"];
const COUNTRIES = [
  "India", "United States", "United Kingdom", "United Arab Emirates", "Australia",
  "Canada", "Singapore", "Malaysia", "Germany", "France", "Other",
];

function TravellerProfilePage() {
  const [profile, setProfile] = useState<TravellerProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const [form, setForm] = useState({
    name: "",
    email: "",
    phone: "",
    alternateContact: "",
    countryCode: "+91",
    nationality: "India",
    gender: "",
    dateOfBirth: "",
    address: "",
    city: "",
    state: "",
    pinCode: "",
    aboutMe: "",
    emergencyContactName: "",
    emergencyContactPhone: "",
  });
  const [prefs, setPrefs] = useState({
    bookingUpdates: true,
    paymentNotifications: true,
    promotionalEmails: false,
  });

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/user/profile", { cache: "no-store" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to load profile");
      setProfile(data);
      setForm({
        name: data.name || "",
        email: data.email || "",
        phone: data.phone || "",
        alternateContact: data.alternateContact || "",
        countryCode: data.countryCode || "+91",
        nationality: data.nationality || data.country || "India",
        gender: data.gender || "",
        dateOfBirth: data.dateOfBirth ? String(data.dateOfBirth).slice(0, 10) : "",
        address: data.address || "",
        city: data.city || "",
        state: data.state || "",
        pinCode: data.pinCode || "",
        aboutMe: data.aboutMe || "",
        emergencyContactName: data.emergencyContactName || "",
        emergencyContactPhone: data.emergencyContactPhone || "",
      });
      setPrefs({
        bookingUpdates: data.notificationPreferences?.bookingUpdates !== false,
        paymentNotifications: data.notificationPreferences?.paymentNotifications !== false,
        promotionalEmails: data.notificationPreferences?.promotionalEmails === true,
      });
    } catch (e: any) {
      setError(e?.message || "Failed to load profile");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  const save = async () => {
    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch("/api/user/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          dateOfBirth: form.dateOfBirth || undefined,
          notificationPreferences: prefs,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to save profile");
      setMessage("Profile updated successfully.");
      setProfile((p) => (p ? { ...p, ...form, notificationPreferences: prefs } : p));
    } catch (e: any) {
      setError(e?.message || "Failed to save profile");
    } finally {
      setSaving(false);
    }
  };

  const uploadPhoto = async (file: File) => {
    if (file.size > 4.5 * 1024 * 1024) {
      setError("Image must be under 4.5MB.");
      return;
    }
    setPhotoBusy(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/user/profile/image", { method: "POST", body: fd });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Upload failed");
      setProfile((p) => (p ? { ...p, profileImage: data.image } : p));
      setMessage("Profile photo updated.");
    } catch (e: any) {
      setError(e?.message || "Failed to upload photo");
    } finally {
      setPhotoBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const removePhoto = async () => {
    setPhotoBusy(true);
    try {
      await fetch("/api/user/profile/image", { method: "DELETE" });
      setProfile((p) => (p ? { ...p, profileImage: "" } : p));
    } finally {
      setPhotoBusy(false);
    }
  };

  const initials = (form.name || "T").split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase();

  return (
    <AuthGate>
      <div>
        <div className={styles.pageHeader}>
          <h2>My Profile</h2>
          <p>Manage your personal information, photo, and travel preferences.</p>
        </div>

        {loading ? (
          <PageLoader label="Loading profile…" />
        ) : error && !profile ? (
          <ErrorState message={error} onRetry={load} />
        ) : (
          <>
            {error && <p className={styles.errorText}>{error}</p>}
            {message && <p className={styles.successText}>{message}</p>}

            <div className={styles.card}>
              <h3 className={styles.cardTitle}>Profile Photo</h3>
              <p className={styles.cardSub}>This photo appears on your public header and dashboard.</p>
              <div className={styles.photoRow}>
                <div className={styles.photoPreview}>
                  {profile?.profileImage ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={profile.profileImage} alt="Profile" />
                  ) : (
                    <span style={{ fontWeight: 700, color: "#0066cc", fontSize: 26 }}>{initials}</span>
                  )}
                </div>
                <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                  <button
                    type="button"
                    className={styles.primaryButton}
                    disabled={photoBusy}
                    onClick={() => fileRef.current?.click()}
                  >
                    {photoBusy ? "Uploading…" : "Upload Photo"}
                  </button>
                  {profile?.profileImage && (
                    <button type="button" className={styles.secondaryButton} disabled={photoBusy} onClick={removePhoto}>
                      Remove
                    </button>
                  )}
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    style={{ display: "none" }}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) uploadPhoto(f);
                    }}
                  />
                </div>
              </div>
            </div>

            <div className={styles.card}>
              <h3 className={styles.cardTitle}>Personal Information</h3>
              <p className={styles.cardSub}>Fields marked * are required for bookings and verification.</p>
              <div className={styles.formGrid}>
                <div className={styles.field}>
                  <label>Full Name *</label>
                  <input value={form.name} onChange={set("name")} placeholder="Your full name" />
                </div>
                <div className={styles.field}>
                  <label>Email Address *</label>
                  <input type="email" value={form.email} readOnly />
                  <small>Email is managed by your account and cannot be edited here.</small>
                </div>
                <div className={styles.field}>
                  <label>Mobile Number *</label>
                  <div style={{ display: "flex", gap: 8 }}>
                    <input value={form.countryCode} onChange={set("countryCode")} style={{ width: 90 }} />
                    <input value={form.phone} onChange={set("phone")} placeholder="98765 43210" style={{ flex: 1 }} />
                  </div>
                </div>
                <div className={styles.field}>
                  <label>Alternate Contact</label>
                  <input value={form.alternateContact} onChange={set("alternateContact")} placeholder="Optional secondary number" />
                </div>
                <div className={styles.field}>
                  <label>Date of Birth</label>
                  <input type="date" value={form.dateOfBirth} onChange={set("dateOfBirth")} />
                </div>
                <div className={styles.field}>
                  <label>Gender</label>
                  <select value={form.gender} onChange={set("gender")}>
                    {GENDERS.map((g) => (
                      <option key={g} value={g}>{g || "Select"}</option>
                    ))}
                  </select>
                </div>
                <div className={styles.field}>
                  <label>Nationality / Country</label>
                  <select value={form.nationality} onChange={set("nationality")}>
                    {COUNTRIES.map((c) => (
                      <option key={c} value={c}>{c || "Select"}</option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            <div className={styles.card}>
              <h3 className={styles.cardTitle}>Address</h3>
              <div className={styles.formGrid}>
                <div className={`${styles.field} ${styles.span2}`}>
                  <label>Address</label>
                  <textarea rows={2} value={form.address} onChange={set("address")} placeholder="House no, street, area" />
                </div>
                <div className={styles.field}>
                  <label>City</label>
                  <input value={form.city} onChange={set("city")} />
                </div>
                <div className={styles.field}>
                  <label>State</label>
                  <input value={form.state} onChange={set("state")} />
                </div>
                <div className={styles.field}>
                  <label>PIN / ZIP Code</label>
                  <input value={form.pinCode} onChange={set("pinCode")} placeholder="110001" />
                </div>
              </div>
            </div>

            <div className={styles.card}>
              <h3 className={styles.cardTitle}>Emergency Contact</h3>
              <p className={styles.cardSub}>Used by property owners only in urgent situations.</p>
              <div className={styles.formGrid}>
                <div className={styles.field}>
                  <label>Contact Name</label>
                  <input value={form.emergencyContactName} onChange={set("emergencyContactName")} />
                </div>
                <div className={styles.field}>
                  <label>Contact Phone</label>
                  <input value={form.emergencyContactPhone} onChange={set("emergencyContactPhone")} />
                </div>
              </div>
            </div>

            <div className={styles.card}>
              <h3 className={styles.cardTitle}>About Me</h3>
              <div className={styles.field}>
                <textarea rows={3} value={form.aboutMe} onChange={set("aboutMe")} placeholder="Tell hosts a bit about yourself and your travel style…" />
              </div>
            </div>

            <div className={styles.card}>
              <h3 className={styles.cardTitle}>Notification Preferences</h3>
              <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                {(
                  [
                    ["bookingUpdates", "Booking updates", "Confirmations, changes and check-in reminders"],
                    ["paymentNotifications", "Payment notifications", "Receipts, refunds and payment alerts"],
                    ["promotionalEmails", "Promotional emails", "Deals and travel inspiration (optional)"],
                  ] as const
                ).map(([key, label, desc]) => (
                  <label key={key} style={{ display: "flex", alignItems: "center", gap: 12, cursor: "pointer" }}>
                    <input
                      type="checkbox"
                      checked={prefs[key]}
                      onChange={(e) => setPrefs((p) => ({ ...p, [key]: e.target.checked }))}
                      style={{ width: 18, height: 18, accentColor: "#0066cc" }}
                    />
                    <span>
                      <strong style={{ display: "block", fontSize: 14, color: "#0f172a" }}>{label}</strong>
                      <small style={{ color: "#64748b" }}>{desc}</small>
                    </span>
                  </label>
                ))}
              </div>
            </div>

            <div className={styles.card}>
              <h3 className={styles.cardTitle}>Account Information</h3>
              <div className={styles.kv}><span>Account created</span><strong>{formatDate(profile?.createdAt)}</strong></div>
              <div className={styles.kv}><span>Last login</span><strong>{profile?.lastLogin ? formatDate(profile.lastLogin) : "—"}</strong></div>
              <div className={styles.kv}><span>Account type</span><strong>Traveller</strong></div>
            </div>

            <div className={styles.formActions}>
              <button type="button" className={styles.secondaryButton} onClick={load} disabled={saving}>
                Reset
              </button>
              <button type="button" className={styles.primaryButton} onClick={save} disabled={saving}>
                {saving ? "Saving…" : "Save Changes"}
              </button>
            </div>
          </>
        )}
      </div>
    </AuthGate>
  );
}

export default TravellerProfilePage;
