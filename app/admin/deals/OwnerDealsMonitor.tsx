"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

interface AdminOwnerDeal {
  _id: string;
  propertyId: string;
  propertyName: string;
  propertyLocation: string;
  ownerId: string;
  ownerName: string;
  ownerEmail: string;
  title: string;
  discountType: "percentage" | "fixed" | "free_night";
  discountValue: number;
  freeNightConfig?: {
    paidNights: number;
    freeNights: number;
    applicationMode: "once" | "repeat";
    minimumEligibleStay: number;
  } | null;
  bookingStartDate: string;
  bookingEndDate: string;
  stayStartDate: string;
  stayEndDate: string;
  usedBookings: number;
  maximumBookings?: number | null;
  computedStatus: string;
  adminDisabled?: boolean;
  adminDisabledReason?: string;
}

export default function OwnerDealsMonitor() {
  const [deals, setDeals] = useState<AdminOwnerDeal[]>([]);
  const [stats, setStats] = useState({
    total: 0,
    active: 0,
    scheduled: 0,
    paused: 0,
    expired: 0,
    disabled: 0,
  });
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadOwnerDeals = useCallback(async () => {
    setLoading(true);
    setErrorMsg("");
    try {
      const res = await fetch("/api/admin/deals", {
        credentials: "include",
        cache: "no-store",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMsg(data.error || "Unable to load owner deals.");
        return;
      }
      setDeals(Array.isArray(data.deals) ? data.deals : []);
      if (data.stats) setStats(data.stats);
    } catch {
      setErrorMsg("Network error while loading owner deals.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOwnerDeals();
  }, [loadOwnerDeals]);

  const filteredDeals = useMemo(() => {
    const q = search.trim().toLowerCase();
    return deals.filter((d) => {
      if (statusFilter !== "all" && d.computedStatus !== statusFilter) return false;
      if (q) {
        return (
          d.title.toLowerCase().includes(q) ||
          d.propertyName.toLowerCase().includes(q) ||
          d.ownerName.toLowerCase().includes(q) ||
          d.ownerEmail.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [deals, search, statusFilter]);

  const handleAdminAction = async (
    dealId: string,
    action: "pause" | "resume" | "disable" | "enable",
  ) => {
    let reason = "";
    if (action === "disable") {
      reason = window.prompt("Enter reason for disabling this deal:") || "Disabled by Super Admin";
    }
    setBusyId(dealId);
    try {
      const res = await fetch(`/api/admin/deals/${dealId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ action, reason }),
      });
      if (res.ok) {
        await loadOwnerDeals();
      } else {
        const err = await res.json().catch(() => ({}));
        alert(err.error || "Failed to update deal.");
      }
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
      {/* Summary KPI Bar */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))",
          gap: "0.85rem",
        }}
      >
        {[
          { label: "Total Deals", value: stats.total, color: "#0066cc" },
          { label: "Active", value: stats.active, color: "#15803d" },
          { label: "Scheduled", value: stats.scheduled, color: "#7c3aed" },
          { label: "Paused", value: stats.paused, color: "#d97706" },
          { label: "Expired", value: stats.expired, color: "#64748b" },
          { label: "Disabled", value: stats.disabled, color: "#dc2626" },
        ].map((k) => (
          <div
            key={k.label}
            style={{
              background: "white",
              borderRadius: "12px",
              padding: "1rem",
              border: "1px solid #e2e8f0",
            }}
          >
            <div style={{ fontSize: "0.78rem", color: "#64748b", fontWeight: 600 }}>
              {k.label}
            </div>
            <div style={{ fontSize: "1.5rem", fontWeight: 800, color: k.color, marginTop: "0.25rem" }}>
              {loading ? "—" : k.value}
            </div>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div
        style={{
          background: "white",
          borderRadius: "12px",
          padding: "1rem",
          border: "1px solid #e2e8f0",
          display: "flex",
          gap: "0.75rem",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by deal title, owner or property..."
          style={{
            flex: "1 1 260px",
            padding: "0.6rem 0.9rem",
            borderRadius: "8px",
            border: "1px solid #cbd5e1",
            fontSize: "0.9rem",
          }}
        />
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          style={{
            padding: "0.6rem 0.9rem",
            borderRadius: "8px",
            border: "1px solid #cbd5e1",
            fontSize: "0.9rem",
            background: "white",
          }}
        >
          <option value="all">All Statuses</option>
          <option value="active">Active</option>
          <option value="scheduled">Scheduled</option>
          <option value="paused">Paused</option>
          <option value="expired">Expired</option>
          <option value="disabled">Disabled</option>
          <option value="draft">Draft</option>
        </select>
      </div>

      {errorMsg && (
        <div
          style={{
            padding: "1rem",
            background: "#fef2f2",
            border: "1px solid #fecaca",
            borderRadius: "10px",
            color: "#dc2626",
            fontSize: "0.9rem",
          }}
        >
          {errorMsg}
        </div>
      )}

      {/* Table */}
      <div
        style={{
          background: "white",
          borderRadius: "12px",
          border: "1px solid #e2e8f0",
          overflowX: "auto",
        }}
      >
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.88rem" }}>
          <thead>
            <tr style={{ background: "#f8fafc", borderBottom: "1px solid #e2e8f0", textAlign: "left" }}>
              <th style={{ padding: "0.85rem 1rem" }}>Deal Title</th>
              <th style={{ padding: "0.85rem 1rem" }}>Property</th>
              <th style={{ padding: "0.85rem 1rem" }}>Owner</th>
              <th style={{ padding: "0.85rem 1rem" }}>Deal Type</th>
              <th style={{ padding: "0.85rem 1rem" }}>Offer</th>
              <th style={{ padding: "0.85rem 1rem" }}>Validity</th>
              <th style={{ padding: "0.85rem 1rem" }}>Status</th>
              <th style={{ padding: "0.85rem 1rem" }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={7} style={{ padding: "2rem", textAlign: "center", color: "#64748b" }}>
                  Loading owner deals...
                </td>
              </tr>
            ) : filteredDeals.length === 0 ? (
              <tr>
                <td colSpan={7} style={{ padding: "2rem", textAlign: "center", color: "#64748b" }}>
                  No owner deals found.
                </td>
              </tr>
            ) : (
              filteredDeals.map((d) => (
                <tr key={d._id} style={{ borderBottom: "1px solid #f1f5f9" }}>
                  <td style={{ padding: "0.85rem 1rem", fontWeight: 700, color: "#0f172a" }}>
                    {d.title}
                  </td>
                  <td style={{ padding: "0.85rem 1rem", color: "#334155" }}>
                    <div>{d.propertyName}</div>
                    <div style={{ fontSize: "0.75rem", color: "#64748b" }}>{d.propertyLocation}</div>
                  </td>
                  <td style={{ padding: "0.85rem 1rem", color: "#334155" }}>
                    <div>{d.ownerName}</div>
                    <div style={{ fontSize: "0.75rem", color: "#64748b" }}>{d.ownerEmail}</div>
                  </td>
                  <td style={{ padding: "0.85rem 1rem", color: "#334155" }}>
                    <div>
                      {d.discountType === "free_night"
                        ? "Free Night"
                        : d.discountType === "percentage"
                          ? "Percentage"
                          : "Fixed Amount"}
                    </div>
                    {d.discountType === "free_night" && d.freeNightConfig && (
                      <div style={{ fontSize: "0.75rem", color: "#64748b" }}>
                        Min {d.freeNightConfig.minimumEligibleStay}N ·{" "}
                        {d.freeNightConfig.applicationMode === "repeat" ? "Repeat" : "Once"}
                      </div>
                    )}
                  </td>
                  <td style={{ padding: "0.85rem 1rem", fontWeight: 700, color: "#15803d" }}>
                    {d.discountType === "free_night" && d.freeNightConfig
                      ? `${d.freeNightConfig.paidNights} + ${d.freeNightConfig.freeNights}`
                      : d.discountType === "percentage"
                        ? `${d.discountValue}%`
                        : `₹${d.discountValue}/night`}
                  </td>
                  <td style={{ padding: "0.85rem 1rem", fontSize: "0.78rem", color: "#475569" }}>
                    <div>Book: {d.bookingStartDate} → {d.bookingEndDate}</div>
                    <div>Stay: {d.stayStartDate} → {d.stayEndDate}</div>
                  </td>
                  <td style={{ padding: "0.85rem 1rem" }}>
                    <span
                      style={{
                        padding: "0.2rem 0.6rem",
                        borderRadius: "9999px",
                        fontSize: "0.75rem",
                        fontWeight: 700,
                        textTransform: "uppercase",
                        background:
                          d.computedStatus === "active"
                            ? "#dcfce7"
                            : d.computedStatus === "disabled"
                              ? "#fee2e2"
                              : "#f1f5f9",
                        color:
                          d.computedStatus === "active"
                            ? "#15803d"
                            : d.computedStatus === "disabled"
                              ? "#dc2626"
                              : "#475569",
                      }}
                    >
                      {d.computedStatus}
                    </span>
                  </td>
                  <td style={{ padding: "0.85rem 1rem" }}>
                    <div style={{ display: "flex", gap: "0.4rem", flexWrap: "wrap" }}>
                      {d.computedStatus === "active" && (
                        <button
                          type="button"
                          disabled={busyId === d._id}
                          onClick={() => handleAdminAction(d._id, "pause")}
                          style={{
                            padding: "0.3rem 0.65rem",
                            borderRadius: "6px",
                            border: "1px solid #f59e0b",
                            background: "#fffbeb",
                            color: "#b45309",
                            fontSize: "0.75rem",
                            fontWeight: 600,
                            cursor: "pointer",
                          }}
                        >
                          Pause
                        </button>
                      )}
                      {d.computedStatus === "paused" && !d.adminDisabled && (
                        <button
                          type="button"
                          disabled={busyId === d._id}
                          onClick={() => handleAdminAction(d._id, "resume")}
                          style={{
                            padding: "0.3rem 0.65rem",
                            borderRadius: "6px",
                            border: "1px solid #16a34a",
                            background: "#f0fdf4",
                            color: "#15803d",
                            fontSize: "0.75rem",
                            fontWeight: 600,
                            cursor: "pointer",
                          }}
                        >
                          Resume
                        </button>
                      )}
                      {d.adminDisabled ? (
                        <button
                          type="button"
                          disabled={busyId === d._id}
                          onClick={() => handleAdminAction(d._id, "enable")}
                          style={{
                            padding: "0.3rem 0.65rem",
                            borderRadius: "6px",
                            border: "1px solid #0066cc",
                            background: "#eff6ff",
                            color: "#0066cc",
                            fontSize: "0.75rem",
                            fontWeight: 600,
                            cursor: "pointer",
                          }}
                        >
                          Re-enable
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={busyId === d._id}
                          onClick={() => handleAdminAction(d._id, "disable")}
                          style={{
                            padding: "0.3rem 0.65rem",
                            borderRadius: "6px",
                            border: "1px solid #dc2626",
                            background: "#fef2f2",
                            color: "#dc2626",
                            fontSize: "0.75rem",
                            fontWeight: 600,
                            cursor: "pointer",
                          }}
                        >
                          Disable
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
