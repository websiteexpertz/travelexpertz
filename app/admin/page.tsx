"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  Building2,
  CalendarCheck,
  IndianRupee,
  MapPin,
  Plus,
  Tags,
  Users,
} from "lucide-react";

interface BookingRow {
  _id: string;
  bookingReference?: string;
  propertyName?: string;
  guestName?: string;
  totalPrice?: number;
  bookingStatus?: string;
  createdAt?: string;
}

const formatInr = (value: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(Math.max(0, Math.round(value)));

function statusBadgeStyle(status: string) {
  const s = (status || "").toLowerCase();
  if (s === "confirmed" || s === "completed" || s === "approved" || s === "active") {
    return { backgroundColor: "#DCFCE7", color: "#15803D" };
  }
  if (s === "pending") {
    return { backgroundColor: "#FEF3C7", color: "#B45309" };
  }
  if (s === "cancelled" || s === "rejected") {
    return { backgroundColor: "#FEE2E2", color: "#DC2626" };
  }
  return { backgroundColor: "#F1F5F9", color: "#64748B" };
}

export default function AdminDashboard() {
  const [loading, setLoading] = useState(true);
  const [totalProperties, setTotalProperties] = useState(0);
  const [totalBookings, setTotalBookings] = useState(0);
  const [grossBookingValue, setGrossBookingValue] = useState(0);
  const [totalUsers, setTotalUsers] = useState(0);
  const [pendingApprovals, setPendingApprovals] = useState(0);
  const [activeDeals, setActiveDeals] = useState(0);
  const [recentBookings, setRecentBookings] = useState<BookingRow[]>([]);
  const [allBookings, setAllBookings] = useState<BookingRow[]>([]);

  useEffect(() => {
    const fetchDashboardData = async () => {
      try {
        const [
          hotelsRes,
          homestaysRes,
          bookingsRes,
          usersRes,
          approvalsRes,
          dealsRes,
        ] = await Promise.all([
          fetch("/api/hotels?admin=true", { cache: "no-store", credentials: "include" }),
          fetch("/api/homestays?admin=true", { cache: "no-store", credentials: "include" }),
          fetch("/api/bookings", { cache: "no-store", credentials: "include" }),
          fetch("/api/admin/users", { cache: "no-store", credentials: "include" }),
          fetch("/api/admin/property-approvals?status=pending", {
            cache: "no-store",
            credentials: "include",
          }),
          fetch("/api/admin/deals", { cache: "no-store", credentials: "include" }),
        ]);

        const hotels = hotelsRes.ok ? await hotelsRes.json() : [];
        const homestays = homestaysRes.ok ? await homestaysRes.json() : [];
        const bookingsRaw = bookingsRes.ok ? await bookingsRes.json() : [];
        const usersRaw = usersRes.ok ? await usersRes.json() : [];
        const approvalsRaw = approvalsRes.ok ? await approvalsRes.json() : {};
        const dealsRaw = dealsRes.ok ? await dealsRes.json() : {};

        const hotelsCount = Array.isArray(hotels) ? hotels.length : 0;
        const homestaysCount = Array.isArray(homestays) ? homestays.length : 0;
        setTotalProperties(hotelsCount + homestaysCount);

        const bookingsList: BookingRow[] = Array.isArray(bookingsRaw)
          ? bookingsRaw
          : Array.isArray(bookingsRaw?.bookings)
            ? bookingsRaw.bookings
            : [];
        setAllBookings(bookingsList);
        setTotalBookings(bookingsList.length);
        setGrossBookingValue(
          bookingsList.reduce((sum, b) => sum + Number(b.totalPrice || 0), 0),
        );
        setRecentBookings(bookingsList.slice(0, 5));

        const usersList = Array.isArray(usersRaw)
          ? usersRaw
          : Array.isArray(usersRaw?.users)
            ? usersRaw.users
            : [];
        setTotalUsers(usersList.length);

        const pendingList = Array.isArray(approvalsRaw?.properties)
          ? approvalsRaw.properties
          : Array.isArray(approvalsRaw)
            ? approvalsRaw
            : [];
        setPendingApprovals(pendingList.length);

        setActiveDeals(Number(dealsRaw?.stats?.active || 0));
      } catch (error) {
        console.error("Failed to fetch admin dashboard overview:", error);
      } finally {
        setLoading(false);
      }
    };

    fetchDashboardData();
  }, []);

  // Build 6-month booking performance from actual booking timestamps
  const monthlyBars = useMemo(() => {
    const now = new Date();
    const months: Array<{ key: string; label: string; count: number }> = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
      const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
      const label = d.toLocaleDateString("en-IN", { month: "short", timeZone: "UTC" });
      months.push({ key, label, count: 0 });
    }
    const map = new Map(months.map((m) => [m.key, m]));
    for (const b of allBookings) {
      if (!b.createdAt) continue;
      const dt = new Date(b.createdAt);
      if (!Number.isFinite(dt.getTime())) continue;
      const key = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}`;
      const bucket = map.get(key);
      if (bucket) bucket.count += 1;
    }
    const maxCount = Math.max(1, ...months.map((m) => m.count));
    return months.map((m) => ({
      ...m,
      pct: Math.round((m.count / maxCount) * 100),
    }));
  }, [allBookings]);

  const kpiCards = [
    {
      label: "Total Properties",
      value: loading ? "—" : totalProperties.toLocaleString("en-IN"),
      icon: Building2,
      iconBg: "#EFF6FF",
      iconColor: "#0066CC",
      href: "/admin/hotels/manage",
    },
    {
      label: "Total Bookings",
      value: loading ? "—" : totalBookings.toLocaleString("en-IN"),
      icon: CalendarCheck,
      iconBg: "#DCFCE7",
      iconColor: "#15803D",
      href: "/admin/bookings",
    },
    {
      label: "Gross Booking Value",
      value: loading ? "—" : formatInr(grossBookingValue),
      icon: IndianRupee,
      iconBg: "#EDE9FE",
      iconColor: "#6D28D9",
      href: "/admin/bookings",
    },
    {
      label: "Total Users",
      value: loading ? "—" : totalUsers.toLocaleString("en-IN"),
      icon: Users,
      iconBg: "#FEF3C7",
      iconColor: "#D97706",
      href: "/admin/users",
    },
  ];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
      {/* Business Overview Heading */}
      <div>
        <h2 style={{ margin: 0, fontSize: "24px", fontWeight: 700, color: "#0F172A" }}>
          Business Overview
        </h2>
        <p style={{ margin: "4px 0 0", fontSize: "14px", color: "#475569" }}>
          Monitor and manage your travel platform.
        </p>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <Link
              key={card.label}
              href={card.href}
              style={{ textDecoration: "none" }}
              className="bg-white rounded-[14px] border border-[#E2E8F0] p-5 sm:p-6 min-h-[144px] shadow-2xs hover:border-[#0066CC]/40 transition-colors flex flex-col justify-between gap-4"
            >
              <div
                style={{
                  width: "40px",
                  height: "40px",
                  borderRadius: "10px",
                  backgroundColor: card.iconBg,
                  color: card.iconColor,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Icon className="w-5 h-5" />
              </div>
              <div>
                <div style={{ fontSize: "13px", fontWeight: 500, color: "#475569" }}>
                  {card.label}
                </div>
                <div
                  style={{
                    fontSize: "26px",
                    fontWeight: 800,
                    color: "#0F172A",
                    marginTop: "4px",
                    lineHeight: 1.15,
                  }}
                >
                  {card.value}
                </div>
              </div>
            </Link>
          );
        })}
      </div>

      {/* Booking Performance Chart (~65%) + Requires Your Attention (~35%) */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.85fr)_minmax(0,1fr)] gap-6">
        <div className="bg-white rounded-[14px] border border-[#E2E8F0] p-6 min-h-[320px] shadow-2xs flex flex-col justify-between gap-5">
          <div className="flex items-center justify-between">
            <div>
              <h3 style={{ margin: 0, fontSize: "17px", fontWeight: 700, color: "#0F172A" }}>
                Booking Performance
              </h3>
              <p style={{ margin: "2px 0 0", fontSize: "12.5px", color: "#64748B" }}>
                Last 6 months booking volume
              </p>
            </div>
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(6, minmax(0, 1fr))",
              gap: "12px",
              alignItems: "end",
              height: "190px",
              paddingTop: "16px",
              borderBottom: "1px dashed #E2E8F0",
              paddingBottom: "8px",
            }}
          >
            {monthlyBars.map((bar, idx) => {
              const isLatest = idx === monthlyBars.length - 1;
              return (
                <div
                  key={bar.key}
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    justifyContent: "flex-end",
                    height: "100%",
                    gap: "6px",
                  }}
                  title={`${bar.label}: ${bar.count} bookings`}
                >
                  <span style={{ fontSize: "11px", fontWeight: 600, color: "#475569" }}>
                    {bar.count}
                  </span>
                  <div
                    style={{
                      width: "100%",
                      maxWidth: "42px",
                      height: bar.count === 0 ? "2px" : `${Math.max(8, bar.pct)}%`,
                      borderRadius: bar.count === 0 ? "2px" : "8px 8px 4px 4px",
                      backgroundColor:
                        bar.count === 0
                          ? "#E2E8F0"
                          : isLatest
                            ? "#0066CC"
                            : "#93C5FD",
                      transition: "height 200ms ease",
                    }}
                  />
                  <span style={{ fontSize: "12px", fontWeight: 600, color: "#475569" }}>
                    {bar.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Requires Your Attention */}
        <div className="bg-white rounded-[14px] border border-[#E2E8F0] p-6 shadow-2xs flex flex-col justify-between gap-4">
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-5 h-5 text-[#D97706]" />
              <h3 style={{ margin: 0, fontSize: "17px", fontWeight: 700, color: "#0F172A" }}>
                Requires Your Attention
              </h3>
            </div>

            <div className="space-y-2.5">
              <Link
                href="/admin/property-approvals"
                className="flex items-center justify-between p-3 rounded-xl border border-[#E2E8F0] hover:bg-slate-50 transition-colors"
                style={{ textDecoration: "none" }}
              >
                <span style={{ fontSize: "13.5px", fontWeight: 600, color: "#334155" }}>
                  Pending Property Approvals
                </span>
                <span
                  style={{
                    padding: "2px 10px",
                    borderRadius: "9999px",
                    fontSize: "12px",
                    fontWeight: 700,
                    backgroundColor: pendingApprovals > 0 ? "#FEF3C7" : "#F1F5F9",
                    color: pendingApprovals > 0 ? "#B45309" : "#64748B",
                  }}
                >
                  {loading ? "—" : pendingApprovals}
                </span>
              </Link>

              <Link
                href="/admin/deals"
                className="flex items-center justify-between p-3 rounded-xl border border-[#E2E8F0] hover:bg-slate-50 transition-colors"
                style={{ textDecoration: "none" }}
              >
                <span style={{ fontSize: "13.5px", fontWeight: 600, color: "#334155" }}>
                  Active Owner Deals
                </span>
                <span
                  style={{
                    padding: "2px 10px",
                    borderRadius: "9999px",
                    fontSize: "12px",
                    fontWeight: 700,
                    backgroundColor: "#DCFCE7",
                    color: "#15803D",
                  }}
                >
                  {loading ? "—" : activeDeals}
                </span>
              </Link>

              <Link
                href="/admin/inquiries"
                className="flex items-center justify-between p-3 rounded-xl border border-[#E2E8F0] hover:bg-slate-50 transition-colors"
                style={{ textDecoration: "none" }}
              >
                <span style={{ fontSize: "13.5px", fontWeight: 600, color: "#334155" }}>
                  Customer Inquiries
                </span>
                <ArrowRight className="w-4 h-4 text-slate-400" />
              </Link>
            </div>
          </div>

          <Link
            href="/admin/property-approvals"
            style={{ textDecoration: "none" }}
            className="w-full py-2.5 px-4 rounded-[10px] bg-[#0066CC] hover:bg-blue-700 text-white text-sm font-semibold text-center transition-colors"
          >
            View Applicable Records
          </Link>
        </div>
      </div>

      {/* Recent Bookings */}
      <div className="bg-white rounded-[14px] border border-[#E2E8F0] shadow-2xs overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E2E8F0] flex items-center justify-between">
          <h3 style={{ margin: 0, fontSize: "17px", fontWeight: 700, color: "#0F172A" }}>
            Recent Bookings
          </h3>
          <Link
            href="/admin/bookings"
            className="inline-flex items-center gap-1 text-sm font-semibold text-[#0066CC] hover:underline"
            style={{ textDecoration: "none" }}
          >
            <span>View All</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr>
                <th className="px-6 py-3">Booking ID</th>
                <th className="px-6 py-3">Property</th>
                <th className="px-6 py-3">Traveller</th>
                <th className="px-6 py-3">Amount</th>
                <th className="px-6 py-3">Status</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-6 py-8 text-center text-slate-500">
                    Loading recent bookings...
                  </td>
                </tr>
              ) : recentBookings.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-8 text-center text-slate-500">
                    No bookings found yet.
                  </td>
                </tr>
              ) : (
                recentBookings.map((b) => (
                  <tr key={b._id} className="hover:bg-[#F8FAFC] transition-colors">
                    <td className="px-6 py-3.5 font-semibold text-[#0F172A]">
                      {b.bookingReference || `YE-${String(b._id).slice(-6).toUpperCase()}`}
                    </td>
                    <td className="px-6 py-3.5">{b.propertyName || "Property"}</td>
                    <td className="px-6 py-3.5">{b.guestName || "Guest"}</td>
                    <td className="px-6 py-3.5 font-semibold text-[#0F172A]">
                      {formatInr(Number(b.totalPrice || 0))}
                    </td>
                    <td className="px-6 py-3.5">
                      <span
                        style={{
                          ...statusBadgeStyle(b.bookingStatus || "pending"),
                          padding: "3px 10px",
                          borderRadius: "9999px",
                          fontSize: "12px",
                          fontWeight: 700,
                          textTransform: "capitalize",
                        }}
                      >
                        {b.bookingStatus || "pending"}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Quick Actions */}
      <div className="space-y-3">
        <h3 style={{ margin: 0, fontSize: "17px", fontWeight: 700, color: "#0F172A" }}>
          Quick Actions
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {[
            { label: "Add Property", href: "/admin/hotels", icon: Plus },
            { label: "Explore Destinations", href: "/admin/destinations", icon: MapPin },
            { label: "Manage Deals", href: "/admin/deals", icon: Tags },
            { label: "Booking Management", href: "/admin/bookings", icon: CalendarCheck },
          ].map((qa) => {
            const Icon = qa.icon;
            return (
              <Link
                key={qa.href}
                href={qa.href}
                style={{ textDecoration: "none" }}
                className="bg-white rounded-[12px] border border-[#E2E8F0] px-4 py-3.5 flex items-center gap-3 text-sm font-semibold text-[#0F172A] hover:border-[#0066CC] hover:text-[#0066CC] transition-colors shadow-2xs"
              >
                <Icon className="w-4 h-4 text-[#0066CC] shrink-0" />
                <span>{qa.label}</span>
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
}
