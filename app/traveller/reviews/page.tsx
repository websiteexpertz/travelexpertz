"use client";

import { useCallback, useEffect, useState } from "react";
import styles from "../dashboard.module.css";
import {
  AuthGate,
  ErrorState,
  PageLoader,
  formatDate,
  statusLabel,
  statusPillClass,
} from "../components";

interface Review {
  _id: string;
  propertyId?: string;
  propertyName?: string;
  propertyCity?: string;
  rating?: number;
  title?: string;
  text?: string;
  moderationStatus?: string;
  verifiedStay?: boolean;
  createdAt?: string;
  bookingId?: string;
  deleted?: boolean;
}

interface PendingReview {
  bookingId: string;
  bookingReference: string;
  propertyId: string;
  propertyName: string;
  propertyType?: string;
  checkIn?: string;
  checkOut?: string;
  bookingStatus?: string;
}

function Stars({ value, onChange }: { value: number; onChange?: (v: number) => void }) {
  return (
    <span className={styles.stars}>
      {[1, 2, 3, 4, 5].map((i) => (
        <button
          key={i}
          type="button"
          onClick={() => onChange?.(i)}
          style={{ background: "none", border: "none", cursor: onChange ? "pointer" : "default", fontSize: 18, color: i <= value ? "#f59e0b" : "#cbd5e1", padding: "0 1px" }}
          aria-label={`${i} star${i > 1 ? "s" : ""}`}
        >
          ★
        </button>
      ))}
    </span>
  );
}

function TravellerReviewsPage() {
  const [tab, setTab] = useState<"my" | "pending">("my");
  const [reviews, setReviews] = useState<Review[]>([]);
  const [pending, setPending] = useState<PendingReview[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [editForm, setEditForm] = useState({ rating: 5, title: "", text: "" });
  const [saving, setSaving] = useState(false);
  const [writingFor, setWritingFor] = useState<PendingReview | null>(null);
  const [newReview, setNewReview] = useState({ rating: 5, title: "", text: "" });
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/user/reviews", { cache: "no-store" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to load reviews");
      setReviews((data.reviews || []).filter((r: Review) => !r.deleted));
      setPending(data.pendingReviews || []);
    } catch (e: any) {
      setError(e?.message || "Failed to load reviews");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const startEdit = (r: Review) => {
    setEditing(r._id);
    setEditForm({ rating: r.rating || 5, title: r.title || "", text: r.text || "" });
    setMessage(null);
  };

  const saveEdit = async (id: string) => {
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(`/api/user/reviews/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editForm),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Update failed");
      setMessage("Review updated and sent for moderation.");
      setEditing(null);
      await load();
    } catch (e: any) {
      setError(e?.message || "Failed to update review");
    } finally {
      setSaving(false);
    }
  };

  const deleteReview = async (id: string) => {
    if (!window.confirm("Delete this review? It will be hidden from the property page.")) return;
    try {
      const res = await fetch(`/api/user/reviews/${id}`, { method: "DELETE" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Delete failed");
      setMessage("Review deleted.");
      await load();
    } catch (e: any) {
      setError(e?.message || "Failed to delete review");
    }
  };

  const submitNew = async () => {
    if (!writingFor) return;
    if (newReview.text.trim().length < 10) {
      setError("Please write at least 10 characters for your review.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          propertyId: writingFor.propertyId,
          rating: newReview.rating,
          title: newReview.title,
          text: newReview.text,
          bookingId: writingFor.bookingId,
          bookingReference: writingFor.bookingReference,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to submit review");
      setMessage("Review submitted — it will appear after moderation.");
      setWritingFor(null);
      setNewReview({ rating: 5, title: "", text: "" });
      await load();
    } catch (e: any) {
      setError(e?.message || "Failed to submit review");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthGate>
      <div>
        <div className={styles.pageHeader}>
          <h2>My Reviews</h2>
          <p>Reviews you&apos;ve written and stays waiting for your feedback.</p>
        </div>

        {error && <p className={styles.errorText} style={{ marginBottom: 12 }}>{error}</p>}
        {message && <p className={styles.successText} style={{ marginBottom: 12 }}>{message}</p>}

        <div className={styles.tabs}>
          <button type="button" className={`${styles.tab} ${tab === "my" ? styles.tabActive : ""}`} onClick={() => setTab("my")}>
            My Reviews ({reviews.length})
          </button>
          <button type="button" className={`${styles.tab} ${tab === "pending" ? styles.tabActive : ""}`} onClick={() => setTab("pending")}>
            Pending Reviews ({pending.length})
          </button>
        </div>

        {loading ? (
          <PageLoader label="Loading reviews…" />
        ) : tab === "pending" ? (
          pending.length === 0 ? (
            <div className={styles.card}><div className={styles.stateBox}><h4>Nothing to review</h4><p>Completed stays eligible for review will appear here.</p></div></div>
          ) : (
            pending.map((p) => (
              <div key={p.bookingId} className={styles.card}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
                  <div>
                    <h3 className={styles.cardTitle}>{p.propertyName}</h3>
                    <p className={styles.cardSub}>
                      {p.propertyType === "homestay" ? "Homestay" : "Hotel"} · {formatDate(p.checkIn)} → {formatDate(p.checkOut)} · Booking #{p.bookingReference}
                    </p>
                  </div>
                  <button type="button" className={styles.primaryButton} onClick={() => { setWritingFor(p); setNewReview({ rating: 5, title: "", text: "" }); setError(null); }}>
                    Write Review
                  </button>
                </div>
              </div>
            ))
          )
        ) : reviews.length === 0 ? (
          <div className={styles.card}>
            <div className={styles.stateBox}>
              <h4>No reviews yet</h4>
              <p>After a completed stay you can share your experience with other travellers.</p>
            </div>
          </div>
        ) : (
          reviews.map((r) => (
            <div key={r._id} className={styles.card}>
              {editing === r._id ? (
                <div>
                  <Stars value={editForm.rating} onChange={(v) => setEditForm((f) => ({ ...f, rating: v }))} />
                  <input
                    value={editForm.title}
                    onChange={(e) => setEditForm((f) => ({ ...f, title: e.target.value }))}
                    placeholder="Review title"
                    style={{ width: "100%", margin: "10px 0", padding: "10px 12px", border: "1px solid #cbd5e1", borderRadius: 9, fontSize: 14 }}
                  />
                  <textarea
                    rows={4}
                    value={editForm.text}
                    onChange={(e) => setEditForm((f) => ({ ...f, text: e.target.value }))}
                    style={{ width: "100%", padding: "10px 12px", border: "1px solid #cbd5e1", borderRadius: 9, fontSize: 14 }}
                  />
                  <div style={{ display: "flex", gap: 10, marginTop: 10 }}>
                    <button type="button" className={styles.primaryButton} disabled={saving} onClick={() => saveEdit(r._id)}>
                      {saving ? "Saving…" : "Save Review"}
                    </button>
                    <button type="button" className={styles.secondaryButton} onClick={() => setEditing(null)}>Cancel</button>
                  </div>
                </div>
              ) : (
                <>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
                    <div>
                      <h3 className={styles.cardTitle}>{r.propertyName || "Property"}</h3>
                      <p className={styles.cardSub}>{[r.propertyCity, formatDate(r.createdAt)].filter(Boolean).join(" · ")}</p>
                    </div>
                    <div style={{ textAlign: "right" }}>
                      <Stars value={r.rating || 0} />
                      <span className={`${styles.pill} ${statusPillClass(r.moderationStatus || "pending")}`} style={{ marginTop: 6, display: "inline-block" }}>
                        {statusLabel(r.moderationStatus || "pending")}
                      </span>
                    </div>
                  </div>
                  {r.title && <p style={{ fontWeight: 600, margin: "10px 0 4px" }}>{r.title}</p>}
                  <p style={{ margin: "0 0 10px", color: "#334155", fontSize: 14 }}>{r.text}</p>
                  <div style={{ display: "flex", gap: 10 }}>
                    <button type="button" className={styles.secondaryButton} style={{ padding: "7px 14px", fontSize: 13 }} onClick={() => startEdit(r)}>Edit</button>
                    <button type="button" className={styles.dangerButton} style={{ padding: "7px 14px", fontSize: 13 }} onClick={() => deleteReview(r._id)}>Delete</button>
                  </div>
                </>
              )}
            </div>
          ))
        )}

        {writingFor && (
          <div className={styles.card} style={{ borderColor: "#0066cc" }}>
            <h3 className={styles.cardTitle}>Write a Review — {writingFor.propertyName}</h3>
            <p className={styles.cardSub}>Share your experience. Reviews are moderated before appearing publicly.</p>
            <Stars value={newReview.rating} onChange={(v) => setNewReview((f) => ({ ...f, rating: v }))} />
            <input
              value={newReview.title}
              onChange={(e) => setNewReview((f) => ({ ...f, title: e.target.value }))}
              placeholder="Review title (optional)"
              style={{ width: "100%", margin: "12px 0", padding: "10px 12px", border: "1px solid #cbd5e1", borderRadius: 9, fontSize: 14 }}
            />
            <textarea
              rows={4}
              value={newReview.text}
              onChange={(e) => setNewReview((f) => ({ ...f, text: e.target.value }))}
              placeholder="How was your stay? What did you like or dislike?"
              style={{ width: "100%", padding: "10px 12px", border: "1px solid #cbd5e1", borderRadius: 9, fontSize: 14 }}
            />
            <div style={{ display: "flex", gap: 10, marginTop: 12 }}>
              <button type="button" className={styles.primaryButton} disabled={submitting} onClick={submitNew}>
                {submitting ? "Submitting…" : "Submit Review"}
              </button>
              <button type="button" className={styles.secondaryButton} onClick={() => setWritingFor(null)}>Cancel</button>
            </div>
          </div>
        )}
      </div>
    </AuthGate>
  );
}

export default TravellerReviewsPage;
