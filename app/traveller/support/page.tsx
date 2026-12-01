"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import styles from "../dashboard.module.css";
import {
  AuthGate,
  ErrorState,
  PageLoader,
  formatDateTime,
  statusLabel,
  statusPillClass,
} from "../components";

interface Ticket {
  _id: string;
  ticketNumber: string;
  subject: string;
  category: string;
  priority: string;
  status: string;
  bookingReference?: string | null;
  lastMessage?: string | null;
  messageCount?: number;
  createdAt?: string;
  updatedAt?: string;
}

interface TicketMessage {
  sender: string;
  message: string;
  createdAt?: string;
}

const CATEGORIES = [
  { value: "booking", label: "Booking issue" },
  { value: "payment", label: "Payment issue" },
  { value: "refund", label: "Refund" },
  { value: "property", label: "Property issue" },
  { value: "account", label: "Account issue" },
  { value: "general", label: "General enquiry" },
];

function SupportContent() {
  const searchParams = useSearchParams();
  const bookingRef = searchParams.get("booking") || "";
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ subject: "", category: "general", priority: "normal", message: "", bookingReference: bookingRef });
  const [submitting, setSubmitting] = useState(false);
  const [openTicket, setOpenTicket] = useState<Ticket | null>(null);
  const [detail, setDetail] = useState<{ messages: TicketMessage[] } | null>(null);
  const [reply, setReply] = useState("");
  const [replying, setReplying] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/traveller/support", { cache: "no-store" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to load tickets");
      setTickets(data.tickets || []);
    } catch (e: any) {
      setError(e?.message || "Failed to load tickets");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (bookingRef) setForm((f) => ({ ...f, bookingReference: bookingRef }));
  }, [bookingRef]);

  const submit = async () => {
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/traveller/support", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to create ticket");
      setMessage(`Ticket ${data.ticket?.ticketNumber || ""} created. Our team will respond soon.`);
      setShowForm(false);
      setForm({ subject: "", category: "general", priority: "normal", message: "", bookingReference: bookingRef });
      await load();
    } catch (e: any) {
      setError(e?.message || "Failed to create ticket");
    } finally {
      setSubmitting(false);
    }
  };

  const openDetail = async (t: Ticket) => {
    setOpenTicket(t);
    setDetail(null);
    try {
      const res = await fetch(`/api/traveller/support/${t._id}`, { cache: "no-store" });
      const data = await res.json().catch(() => ({}));
      if (res.ok) setDetail(data.ticket);
    } catch {
      // detail is best-effort
    }
  };

  const sendReply = async () => {
    if (!openTicket || !reply.trim()) return;
    setReplying(true);
    try {
      const res = await fetch(`/api/traveller/support/${openTicket._id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: reply.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to send");
      setReply("");
      await openDetail(openTicket);
      await load();
    } catch (e: any) {
      setError(e?.message || "Failed to send reply");
    } finally {
      setReplying(false);
    }
  };

  const updateStatus = async (status: string) => {
    if (!openTicket) return;
    setReplying(true);
    try {
      await fetch(`/api/traveller/support/${openTicket._id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: " ", status }),
      });
      await openDetail(openTicket);
      await load();
    } finally {
      setReplying(false);
    }
  };

  return (
    <div>
      <div className={styles.pageHeader} style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
        <div>
          <h2>Customer Support</h2>
          <p>Get help with bookings, payments, refunds and your account.</p>
        </div>
        <button type="button" className={styles.primaryButton} onClick={() => { setShowForm((s) => !s); setError(null); }}>
          {showForm ? "Close" : "New Ticket"}
        </button>
      </div>

      {error && <p className={styles.errorText} style={{ marginBottom: 12 }}>{error}</p>}
      {message && <p className={styles.successText} style={{ marginBottom: 12 }}>{message}</p>}

      {showForm && (
        <div className={styles.card}>
          <h3 className={styles.cardTitle}>Create Support Ticket</h3>
          <p className={styles.cardSub}>Describe your issue and our team will get back to you.</p>
          <div className={styles.formGrid}>
            <div className={`${styles.field} ${styles.span2}`}>
              <label>Subject *</label>
              <input value={form.subject} onChange={(e) => setForm((f) => ({ ...f, subject: e.target.value }))} placeholder="Brief summary of your issue" />
            </div>
            <div className={styles.field}>
              <label>Category</label>
              <select value={form.category} onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}>
                {CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
              </select>
            </div>
            <div className={styles.field}>
              <label>Priority</label>
              <select value={form.priority} onChange={(e) => setForm((f) => ({ ...f, priority: e.target.value }))}>
                <option value="low">Low</option>
                <option value="normal">Normal</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </select>
            </div>
            <div className={styles.field}>
              <label>Booking Reference</label>
              <input value={form.bookingReference} onChange={(e) => setForm((f) => ({ ...f, bookingReference: e.target.value }))} placeholder="e.g. BK-XXXX (optional)" />
            </div>
            <div className={`${styles.field} ${styles.span2}`}>
              <label>Describe your issue *</label>
              <textarea rows={4} value={form.message} onChange={(e) => setForm((f) => ({ ...f, message: e.target.value }))} placeholder="Please include relevant details like booking ID, dates, amount…" />
            </div>
          </div>
          <div className={styles.formActions}>
            <button type="button" className={styles.secondaryButton} onClick={() => setShowForm(false)}>Cancel</button>
            <button type="button" className={styles.primaryButton} disabled={submitting} onClick={submit}>
              {submitting ? "Submitting…" : "Submit Ticket"}
            </button>
          </div>
        </div>
      )}

      <div className={styles.sectionHead}><h3>Support Tickets</h3></div>

      {loading ? (
        <PageLoader label="Loading tickets…" />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : tickets.length === 0 ? (
        <div className={styles.card}>
          <div className={styles.stateBox}>
            <h4>No support tickets</h4>
            <p>Need help? Create a ticket and our team will assist you.</p>
          </div>
        </div>
      ) : (
        tickets.map((t) => (
          <button key={t._id} type="button" onClick={() => openDetail(t)} className={styles.card} style={{ width: "100%", textAlign: "left", cursor: "pointer", border: "1px solid #e2e8f0" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
              <div>
                <div className={styles.bookingRef}>{t.ticketNumber}</div>
                <h3 className={styles.cardTitle} style={{ marginTop: 4 }}>{t.subject}</h3>
                <p className={styles.cardSub}>
                  {CATEGORIES.find((c) => c.value === t.category)?.label || t.category} · Updated {formatDateTime(t.updatedAt || t.createdAt)}
                  {t.bookingReference ? ` · Booking ${t.bookingReference}` : ""}
                </p>
                {t.lastMessage && <p style={{ fontSize: 13, color: "#64748b", margin: "6px 0 0" }}>Latest: {t.lastMessage}</p>}
              </div>
              <span className={`${styles.pill} ${statusPillClass(t.status)}`}>{statusLabel(t.status)}</span>
            </div>
          </button>
        ))
      )}

      {openTicket && (
        <div className={styles.card} style={{ borderColor: "#0066cc" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
            <div>
              <h3 className={styles.cardTitle}>{openTicket.subject}</h3>
              <p className={styles.cardSub}>{openTicket.ticketNumber} · {statusLabel(openTicket.status)}</p>
            </div>
            <button type="button" className={styles.secondaryButton} onClick={() => { setOpenTicket(null); setDetail(null); }}>Close</button>
          </div>

          <div style={{ marginTop: 14, display: "flex", flexDirection: "column", gap: 10, maxHeight: 320, overflowY: "auto" }}>
            {(detail?.messages || []).map((m, i) => (
              <div key={i} style={{ padding: "10px 14px", borderRadius: 10, background: m.sender === "user" ? "#eff6ff" : "#f8fafc", border: "1px solid #e2e8f0", alignSelf: m.sender === "user" ? "flex-end" : "flex-start", maxWidth: "85%" }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: "#64748b", marginBottom: 3 }}>
                  {m.sender === "user" ? "You" : "Support"} · {formatDateTime(m.createdAt)}
                </div>
                <div style={{ fontSize: 14, color: "#0f172a", whiteSpace: "pre-wrap" }}>{m.message}</div>
              </div>
            ))}
            {detail === null && <PageLoader label="Loading conversation…" />}
          </div>

          <div style={{ display: "flex", gap: 10, marginTop: 14 }}>
            <input
              value={reply}
              onChange={(e) => setReply(e.target.value)}
              placeholder="Type your reply…"
              style={{ flex: 1, padding: "10px 12px", border: "1px solid #cbd5e1", borderRadius: 9, fontSize: 14 }}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendReply(); } }}
            />
            <button type="button" className={styles.primaryButton} disabled={replying || !reply.trim()} onClick={sendReply}>
              {replying ? "Sending…" : "Send"}
            </button>
          </div>

          <div style={{ display: "flex", gap: 10, marginTop: 10 }}>
            {openTicket.status === "open" && (
              <button type="button" className={styles.secondaryButton} style={{ fontSize: 12 }} disabled={replying} onClick={() => updateStatus("in_progress")}>Mark In Progress</button>
            )}
            {openTicket.status !== "resolved" && openTicket.status !== "closed" && (
              <button type="button" className={styles.secondaryButton} style={{ fontSize: 12 }} disabled={replying} onClick={() => updateStatus("resolved")}>Mark Resolved</button>
            )}
            {openTicket.status !== "closed" && (
              <button type="button" className={styles.dangerButton} style={{ fontSize: 12 }} disabled={replying} onClick={() => updateStatus("closed")}>Close Ticket</button>
            )}
          </div>
        </div>
      )}

      <div className={styles.sectionHead}><h3>Other Ways to Reach Us</h3></div>
      <div className={styles.supportGrid}>
        <div className={styles.supportCard}>
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></svg>
          <h4>Email Support</h4>
          <p>For non-urgent queries, email us and we&apos;ll respond within 24 hours.</p>
          <a href="mailto:support@yatraexpertz.com" style={{ color: "#0066cc", fontWeight: 600, fontSize: 13 }}>support@yatraexpertz.com</a>
        </div>
        <div className={styles.supportCard}>
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></svg>
          <h4>Phone Support</h4>
          <p>Available Monday–Saturday, 10 AM – 7 PM IST for urgent booking help.</p>
          <a href="tel:+919999999999" style={{ color: "#0066cc", fontWeight: 600, fontSize: 13 }}>+91 99999 99999</a>
        </div>
      </div>
    </div>
  );
}

export default function TravellerSupportPage() {
  return (
    <AuthGate>
      <Suspense fallback={<PageLoader label="Loading support…" />}>
        <SupportContent />
      </Suspense>
    </AuthGate>
  );
}
