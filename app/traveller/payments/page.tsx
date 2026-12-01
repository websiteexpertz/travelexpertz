"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import styles from "../dashboard.module.css";
import {
  AuthGate,
  ErrorState,
  PageLoader,
  formatDateTime,
  formatMoney,
  statusLabel,
  statusPillClass,
} from "../components";

interface PaymentRow {
  key: string;
  bookingId: string | null;
  transactionId: string;
  bookingReference: string | null;
  propertyName: string;
  type: string;
  amount: number;
  paidAmount: number;
  currency: string;
  paymentMethod: string;
  status: string;
  paymentStatus: string;
  gateway: string;
  date: string;
}

const STATUS_TABS = [
  { key: "", label: "All" },
  { key: "success", label: "Successful" },
  { key: "pending", label: "Pending" },
  { key: "failed", label: "Failed" },
  { key: "refunded", label: "Refunded" },
];

function TravellerPaymentsPage() {
  const [payments, setPayments] = useState<PaymentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [pages, setPages] = useState(1);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(search.trim()), 350);
    return () => clearTimeout(t);
  }, [search]);

  useEffect(() => {
    setPage(1);
  }, [status, debounced]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ page: String(page), limit: "12" });
      if (status) params.set("status", status);
      if (debounced) params.set("search", debounced);
      const res = await fetch(`/api/traveller/payments?${params}`, { cache: "no-store" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to load payments");
      setPayments(data.payments || []);
      setTotal(data.pagination?.total ?? (data.payments || []).length);
      setPages(data.pagination?.pages || 1);
    } catch (e: any) {
      setError(e?.message || "Failed to load payments");
    } finally {
      setLoading(false);
    }
  }, [page, status, debounced]);

  useEffect(() => {
    load();
  }, [load]);

  const stats = useMemo(() => {
    const successful = payments.filter((p) => p.status === "success" || p.status === "refunded");
    return {
      total: total,
      successfulAmount: successful.reduce((s, p) => s + (p.paidAmount || p.amount || 0), 0),
      pending: payments.filter((p) => p.status === "pending" || p.status === "refund_initiated").length,
      failed: payments.filter((p) => p.status === "failed" || p.status === "cancelled").length,
    };
  }, [payments, total]);

  const exportCsv = () => {
    const header = "Date,Transaction ID,Booking Ref,Property,Amount,Currency,Method,Status,Gateway\n";
    const rows = payments
      .map((p) =>
        [
          formatDateTime(p.date),
          p.transactionId,
          p.bookingReference || "",
          `"${(p.propertyName || "").replace(/"/g, '""')}"`,
          p.amount,
          p.currency,
          p.paymentMethod,
          p.status,
          p.gateway,
        ].join(",")
      )
      .join("\n");
    const blob = new Blob([header + rows], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `payment-history-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <AuthGate>
      <div>
        <div className={styles.pageHeader} style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
          <div>
            <h2>Payment History</h2>
            <p>All your payment transactions and booking payments.</p>
          </div>
          <button type="button" className={styles.secondaryButton} onClick={exportCsv} disabled={payments.length === 0}>
            Export CSV
          </button>
        </div>

        <div className={styles.kpiGrid} style={{ marginBottom: 20 }}>
          <div className={styles.kpiCard}>
            <div className={`${styles.kpiIcon} ${styles.kpiIconBlue}`}>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="2" y="5" width="20" height="14" rx="2"/><line x1="2" y1="10" x2="22" y2="10"/></svg>
            </div>
            <div><div className={styles.kpiValue}>{stats.total}</div><div className={styles.kpiLabel}>Total Transactions</div></div>
          </div>
          <div className={styles.kpiCard}>
            <div className={`${styles.kpiIcon} ${styles.kpiIconGreen}`}>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="20 6 9 17 4 12"/></svg>
            </div>
            <div><div className={styles.kpiValue}>{formatMoney(stats.successfulAmount)}</div><div className={styles.kpiLabel}>Successful Payments</div></div>
          </div>
          <div className={styles.kpiCard}>
            <div className={`${styles.kpiIcon} ${styles.kpiIconAmber}`}>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
            </div>
            <div><div className={styles.kpiValue}>{stats.pending}</div><div className={styles.kpiLabel}>Pending</div></div>
          </div>
          <div className={styles.kpiCard}>
            <div className={`${styles.kpiIcon} ${styles.kpiIconViolet}`}>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>
            </div>
            <div><div className={styles.kpiValue}>{stats.failed}</div><div className={styles.kpiLabel}>Failed / Cancelled</div></div>
          </div>
        </div>

        <div className={styles.tabs}>
          {STATUS_TABS.map((t) => (
            <button key={t.key} type="button" className={`${styles.tab} ${status === t.key ? styles.tabActive : ""}`} onClick={() => setStatus(t.key)}>
              {t.label}
            </button>
          ))}
        </div>

        <div className={styles.toolbar}>
          <input type="search" placeholder="Search by transaction ID, booking reference or property…" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>

        {loading ? (
          <PageLoader label="Loading payments…" />
        ) : error ? (
          <ErrorState message={error} onRetry={load} />
        ) : payments.length === 0 ? (
          <div className={styles.card}>
            <div className={styles.stateBox}>
              <h4>No payments found</h4>
              <p>Your payment transactions will appear here after you complete a booking payment.</p>
            </div>
          </div>
        ) : (
          <>
            <div className={styles.tableWrap}>
              <table className={styles.dtable}>
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Transaction ID</th>
                    <th>Booking</th>
                    <th>Property</th>
                    <th>Amount</th>
                    <th>Method</th>
                    <th>Status</th>
                    <th>Receipt</th>
                  </tr>
                </thead>
                <tbody>
                  {payments.map((p) => (
                    <tr key={p.key}>
                      <td>{formatDateTime(p.date)}</td>
                      <td style={{ fontFamily: "monospace", fontSize: 12 }}>{p.transactionId}</td>
                      <td>{p.bookingReference || "—"}</td>
                      <td>{p.propertyName}</td>
                      <td><strong>{formatMoney(p.amount, p.currency)}</strong></td>
                      <td>{p.paymentMethod}</td>
                      <td><span className={`${styles.pill} ${statusPillClass(p.status)}`}>{statusLabel(p.status)}</span></td>
                      <td>
                        {p.bookingId ? (
                          <a href={`/traveller/bookings/${p.bookingId}`} style={{ color: "#0066cc", fontWeight: 600, fontSize: 13 }}>View</a>
                        ) : (
                          "—"
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {pages > 1 && (
              <div style={{ display: "flex", justifyContent: "center", gap: 8, marginTop: 16 }}>
                <button type="button" className={styles.secondaryButton} disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Previous</button>
                <span style={{ alignSelf: "center", fontSize: 13, color: "#64748b" }}>Page {page} of {pages}</span>
                <button type="button" className={styles.secondaryButton} disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>Next</button>
              </div>
            )}
          </>
        )}
      </div>
    </AuthGate>
  );
}

export default TravellerPaymentsPage;
