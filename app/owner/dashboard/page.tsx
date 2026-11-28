"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Building2,
  CalendarCheck,
  IndianRupee,
  Clock,
  PlusCircle,
  ArrowRight,
  TrendingUp,
  RefreshCw,
  Sparkles,
  LogIn,
  LogOut,
  AlertCircle,
} from "lucide-react";

interface DashboardKPIs {
  totalProperties: number;
  approvedProperties: number;
  pendingProperties: number;
  rejectedProperties: number;
  totalBookings: number;
  confirmedBookings: number;
  completedBookings: number;
  cancelledBookings: number;
  checkedInBookings: number;
  pendingBookings: number;
  totalRevenue: number;
  pendingSettlements: {
    amount: number;
    status: string;
    label: string;
  };
}

interface ChartItem {
  date?: string;
  month?: string;
  label: string;
  revenue: number;
  bookings: number;
}

interface MiniBooking {
  _id: string;
  bookingReference: string;
  guestName: string;
  guestPhone: string;
  propertyName: string;
  checkin: string;
  checkout: string;
  guests: number;
  totalPrice: number;
  paidAmount: number;
  bookingStatus: string;
  stayStatus: string;
}

interface RecentBooking {
  _id: string;
  bookingReference: string;
  guestName: string;
  guestEmail: string;
  guestPhone: string;
  propertyName: string;
  propertyType: string;
  checkin: string;
  checkout: string;
  nights: number;
  guests: number;
  totalPrice: number;
  paidAmount: number;
  outstandingAmount: number;
  bookingStatus: string;
  stayStatus: string;
  billingStatus: string;
  createdAt: string;
}

interface PropertySummary {
  _id: string;
  name: string;
  type: string;
  city: string;
  price: number;
  status: string;
  rejectionReason?: string;
  createdAt: string;
}

interface DashboardData {
  owner: {
    id: string;
    ownerName: string;
    businessName: string;
    businessType: string;
    email: string;
    phone?: string;
    profileImage?: string;
    verified: boolean;
  };
  kpis: DashboardKPIs;
  revenueChart: {
    range7d: ChartItem[];
    range30d: ChartItem[];
    range6m: ChartItem[];
  };
  todayActivity: {
    date: string;
    checkinsCount: number;
    checkoutsCount: number;
    inHouseCount: number;
    checkins: MiniBooking[];
    checkouts: MiniBooking[];
  };
  recentBookings: RecentBooking[];
  unreadNotifications: number;
  propertySummary: PropertySummary[];
}

export default function OwnerDashboard() {
  const router = useRouter();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [chartRange, setChartRange] = useState<"7d" | "30d" | "6m">("7d");

  useEffect(() => {
    fetchDashboardData();
  }, []);

  const fetchDashboardData = async () => {
    setLoading(true);
    setError(null);
    try {
      const token =
        localStorage.getItem("ownerToken") || localStorage.getItem("token");

      const headers: Record<string, string> = {};
      if (token) headers["Authorization"] = `Bearer ${token}`;

      const res = await fetch("/api/owner/dashboard", {
        headers,
        credentials: "include",
      });

      if (!res.ok) {
        if (res.status === 401) {
          router.push("/owner/auth/login");
          return;
        }
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.error || `Error ${res.status}: Failed to load`);
      }

      const json = await res.json();
      setData(json);
    } catch (err: any) {
      console.error("Dashboard data fetch error:", err);
      setError(err.message || "Failed to load dashboard data. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const formatCurrency = (val: number) => {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 0,
    }).format(val || 0);
  };

  const formatDateDisplay = (dateStr: string) => {
    if (!dateStr) return "-";
    try {
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return dateStr;
      return new Intl.DateTimeFormat("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
      }).format(d);
    } catch {
      return dateStr;
    }
  };

  // Derive authentic metrics from database without fictional fallback amounts
  const totalProperties = data?.kpis?.totalProperties ?? 0;
  const approvedProperties = data?.kpis?.approvedProperties ?? 0;
  const pendingProperties = data?.kpis?.pendingProperties ?? 0;
  const rejectedProperties = data?.kpis?.rejectedProperties ?? 0;

  const totalBookings = data?.kpis?.totalBookings ?? 0;
  const confirmedBookings = data?.kpis?.confirmedBookings ?? 0;
  const inHouseCount = data?.todayActivity?.inHouseCount ?? 0;
  const checkinsCount = data?.todayActivity?.checkinsCount ?? 0;
  const checkoutsCount = data?.todayActivity?.checkoutsCount ?? 0;

  const totalRevenue = data?.kpis?.totalRevenue ?? 0;
  const pendingSettlementAmount = data?.kpis?.pendingSettlements?.amount ?? 0;
  const pendingSettlementLabel =
    data?.kpis?.pendingSettlements?.label ?? "Platform liability";

  // Dynamic revenue chart computation from real API series
  const rawChartSeries =
    chartRange === "7d"
      ? data?.revenueChart?.range7d || []
      : chartRange === "30d"
      ? data?.revenueChart?.range30d || []
      : data?.revenueChart?.range6m || [];

  const svgWidth = 640;
  const svgHeight = 180;

  // Generate dynamic chart points based on actual revenue data
  const activeChartPoints = (() => {
    if (!rawChartSeries || rawChartSeries.length === 0) {
      const fallbackLabels =
        chartRange === "7d"
          ? ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
          : chartRange === "30d"
          ? ["Week 1", "Week 2", "Week 3", "Week 4"]
          : ["Jun", "Jul", "Aug", "Sep", "Oct", "Nov"];
      return fallbackLabels.map((label, idx) => ({
        label,
        val: 0,
        x: 50 + (idx / Math.max(fallbackLabels.length - 1, 1)) * 540,
        y: 160,
      }));
    }

    const maxVal = Math.max(...rawChartSeries.map((s) => s.revenue || 0), 1000);
    return rawChartSeries.map((item, idx) => {
      const x = 50 + (idx / Math.max(rawChartSeries.length - 1, 1)) * 540;
      const rev = item.revenue || 0;
      const y = Math.round(160 - (rev / maxVal) * 120);
      return {
        label: item.label,
        val: rev,
        x,
        y,
      };
    });
  })();

  // Build smooth bezier SVG path
  const buildSmoothPath = (points: { x: number; y: number }[]) => {
    if (points.length === 0) return "";
    let d = `M ${points[0].x} ${points[0].y}`;
    for (let i = 0; i < points.length - 1; i++) {
      const p0 = points[i];
      const p1 = points[i + 1];
      const cx = (p0.x + p1.x) / 2;
      d += ` C ${cx} ${p0.y}, ${cx} ${p1.y}, ${p1.x} ${p1.y}`;
    }
    return d;
  };

  const linePath = buildSmoothPath(activeChartPoints);
  const areaPath =
    activeChartPoints.length > 0
      ? `${linePath} L ${activeChartPoints[activeChartPoints.length - 1].x} ${svgHeight} L ${activeChartPoints[0].x} ${svgHeight} Z`
      : "";

  // Database-backed bookings without fictional sample fallback
  const displayBookings = data?.recentBookings?.slice(0, 5) || [];

  // Database-backed property portfolio summary
  const displayProperties = data?.propertySummary?.slice(0, 2) || [];

  return (
    <div className="space-y-[24px]">
      {/* 1. Welcome Banner Card */}
      <div className="welcome-banner relative overflow-hidden rounded-[14px] bg-[#0F172A] p-6 sm:p-7 text-white border border-slate-800 shadow-sm">
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 text-slate-200 border border-white/15 text-xs font-semibold">
              <Sparkles className="w-3.5 h-3.5 text-blue-400" />
              <span>OWNER DASHBOARD</span>
            </div>
            <h2 className="text-2xl sm:text-[26px] font-bold !text-white tracking-tight mt-3">
              Welcome back, {data?.owner?.ownerName || "Owner"}!
            </h2>
            <p className="text-slate-300 text-sm mt-1.5 max-w-2xl">
              Manage your properties, monitor guest stays and track your earnings — all in one place.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/owner/properties/add"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#0066CC] hover:bg-blue-600 text-white font-medium text-sm transition shadow-sm"
            >
              <PlusCircle className="w-4 h-4" />
              <span>List Your Property</span>
            </Link>
            <button
              onClick={fetchDashboardData}
              disabled={loading}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-white/10 hover:bg-white/20 text-white font-medium text-sm border border-white/15 transition focus:outline-none"
              title="Refresh dashboard metrics"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
              <span>Refresh</span>
            </button>
          </div>
        </div>
      </div>

      {/* Error Banner */}
      {error && (
        <div className="p-4 rounded-[14px] bg-rose-50 border border-rose-200 text-rose-800 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 text-sm">
            <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            onClick={fetchDashboardData}
            className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 transition-colors shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {/* 2. Four Primary KPI Cards (18px Spacing, 14px radius) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-[18px]">
        {/* KPI 1: Total Properties */}
        <div className="bg-white rounded-[14px] p-5 border border-slate-200/80 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500">
                Total Properties
              </span>
              <div className="w-8 h-8 rounded-lg bg-blue-50 text-[#0066CC] flex items-center justify-center">
                <Building2 className="w-4 h-4" />
              </div>
            </div>
            <div className="text-3xl font-bold text-slate-900 tracking-tight my-2">
              {totalProperties}
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-2 py-0.5 rounded text-xs font-medium bg-emerald-50 text-emerald-700">
                {approvedProperties} Approved
              </span>
              <span className="px-2 py-0.5 rounded text-xs font-medium bg-amber-50 text-amber-700">
                {pendingProperties} Pending
              </span>
            </div>
          </div>
          <Link
            href="/owner/properties"
            className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs font-medium text-[#0066CC] hover:underline"
          >
            <span>View all properties</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {/* KPI 2: Total Bookings */}
        <div className="bg-white rounded-[14px] p-5 border border-slate-200/80 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500">
                Total Bookings
              </span>
              <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
                <CalendarCheck className="w-4 h-4" />
              </div>
            </div>
            <div className="text-3xl font-bold text-slate-900 tracking-tight my-2">
              {totalBookings}
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-2 py-0.5 rounded text-xs font-medium bg-blue-50 text-blue-700">
                {confirmedBookings} Confirmed
              </span>
              <span className="px-2 py-0.5 rounded text-xs font-medium bg-teal-50 text-teal-700">
                {inHouseCount} In-house
              </span>
            </div>
          </div>
          <Link
            href="/owner/bookings"
            className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs font-medium text-[#0066CC] hover:underline"
          >
            <span>Manage bookings</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {/* KPI 3: Payments Collected */}
        <div className="bg-white rounded-[14px] p-5 border border-slate-200/80 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500">
                Payments Collected
              </span>
              <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
                <IndianRupee className="w-4 h-4" />
              </div>
            </div>
            <div className="text-3xl font-bold text-slate-900 tracking-tight my-2">
              {formatCurrency(totalRevenue)}
            </div>
            <div className="text-xs text-slate-400 py-0.5">
              verified payment receipts
            </div>
          </div>
          <Link
            href="/owner/revenue"
            className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs font-medium text-[#0066CC] hover:underline"
          >
            <span>View revenue details</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {/* KPI 4: Pending Settlements */}
        <div className="bg-white rounded-[14px] p-5 border border-slate-200/80 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500">
                Pending Settlements
              </span>
              <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
                <Clock className="w-4 h-4" />
              </div>
            </div>
            <div className="text-3xl font-bold text-slate-900 tracking-tight my-2">
              {formatCurrency(pendingSettlementAmount)}
            </div>
            <div className="text-xs text-slate-400 py-0.5 truncate">
              {pendingSettlementLabel}
            </div>
          </div>
          <Link
            href="/owner/revenue"
            className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs font-medium text-[#0066CC] hover:underline"
          >
            <span>View settlements</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>

      {/* 3. Middle Section: Revenue Overview (Left 2 Cols) & Property Portfolio (Right 1 Col) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-[24px]">
        {/* Left: Revenue Overview Chart */}
        <div className="lg:col-span-2 bg-white rounded-[14px] p-6 border border-slate-200/80 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Revenue Overview
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Verified collections over time
                </p>
              </div>

              {/* Time Filter Pills */}
              <div className="inline-flex rounded-lg p-1 bg-slate-100 text-xs font-medium self-start sm:self-auto">
                <button
                  onClick={() => setChartRange("7d")}
                  className={`px-3 py-1 rounded-md transition-all ${
                    chartRange === "7d"
                      ? "bg-white text-slate-800 shadow-xs"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  7 Days
                </button>
                <button
                  onClick={() => setChartRange("30d")}
                  className={`px-3 py-1 rounded-md transition-all ${
                    chartRange === "30d"
                      ? "bg-white text-slate-800 shadow-xs"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  30 Days
                </button>
                <button
                  onClick={() => setChartRange("6m")}
                  className={`px-3 py-1 rounded-md transition-all ${
                    chartRange === "6m"
                      ? "bg-white text-slate-800 shadow-xs"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  6 Months
                </button>
              </div>
            </div>

            {/* Smooth SVG Spline Area Chart */}
            <div className="pt-4 flex">
              {/* Y-Axis Labels */}
              <div className="flex flex-col justify-between text-[11px] text-slate-400 pr-3 pb-6 text-right select-none">
                <span>₹40k</span>
                <span>₹30k</span>
                <span>₹20k</span>
                <span>₹10k</span>
                <span>₹0</span>
              </div>

              {/* Chart Canvas */}
              <div className="flex-1 flex flex-col">
                <div className="relative w-full h-[180px]">
                  <svg
                    viewBox={`0 0 ${svgWidth} ${svgHeight}`}
                    preserveAspectRatio="none"
                    className="w-full h-full overflow-visible"
                  >
                    <defs>
                      <linearGradient id="chartGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#0066CC" stopOpacity="0.22" />
                        <stop offset="100%" stopColor="#0066CC" stopOpacity="0.0" />
                      </linearGradient>
                    </defs>

                    {/* Gradient Area Fill */}
                    <path d={areaPath} fill="url(#chartGrad)" />

                    {/* Blue Spline Stroke Line */}
                    <path
                      d={linePath}
                      fill="none"
                      stroke="#0066CC"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                    />

                    {/* Data Points */}
                    {activeChartPoints.map((pt, idx) => (
                      <circle
                        key={idx}
                        cx={pt.x}
                        cy={pt.y}
                        r="3.5"
                        fill="#FFFFFF"
                        stroke="#0066CC"
                        strokeWidth="2"
                        className="transition-transform hover:scale-125"
                      />
                    ))}
                  </svg>
                </div>

                {/* X-Axis Labels */}
                <div className="flex justify-between text-[11px] text-slate-400 pt-2 px-4 select-none">
                  {activeChartPoints.map((pt, idx) => (
                    <span key={idx}>{pt.label}</span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right: Property Portfolio */}
        <div className="bg-white rounded-[14px] p-6 border border-slate-200/80 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Property Portfolio
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Listing approval status
                </p>
              </div>
              <Link
                href="/owner/properties"
                className="text-xs font-medium text-[#0066CC] hover:underline"
              >
                View all →
              </Link>
            </div>

            {/* 3 Status Count Boxes */}
            <div className="grid grid-cols-3 gap-2.5 my-4">
              <div className="p-2.5 rounded-lg bg-emerald-50/80 border border-emerald-100 text-center">
                <span className="text-lg font-bold text-emerald-700 block">
                  {approvedProperties}
                </span>
                <span className="text-[11px] font-medium text-emerald-600">
                  Approved
                </span>
              </div>
              <div className="p-2.5 rounded-lg bg-amber-50/80 border border-amber-100 text-center">
                <span className="text-lg font-bold text-amber-700 block">
                  {pendingProperties}
                </span>
                <span className="text-[11px] font-medium text-amber-600">
                  Pending
                </span>
              </div>
              <div className="p-2.5 rounded-lg bg-rose-50/80 border border-rose-100 text-center">
                <span className="text-lg font-bold text-rose-700 block">
                  {rejectedProperties}
                </span>
                <span className="text-[11px] font-medium text-rose-600">
                  Rejected
                </span>
              </div>
            </div>

            {/* Property list items or empty state */}
            {displayProperties.length === 0 ? (
              <div className="py-6 text-center">
                <p className="text-xs text-slate-500">No properties listed yet.</p>
                <p className="text-[11px] text-slate-400 mt-0.5">Click below to submit your first stay.</p>
              </div>
            ) : (
              <div className="space-y-3 pt-1">
                {displayProperties.map((p, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-8 h-8 rounded-lg bg-blue-50 text-[#0066CC] flex items-center justify-center shrink-0">
                        <Building2 className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-800 truncate">
                          {p.name}
                        </p>
                        <p className="text-[11px] text-slate-400 truncate">
                          {p.city}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`font-medium shrink-0 ${
                        p.status === "Approved"
                          ? "text-emerald-600"
                          : "text-amber-600"
                      }`}
                    >
                      {p.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <Link
            href="/owner/properties/add"
            className="w-full mt-4 py-2.5 rounded-lg border border-slate-200 hover:border-slate-300 text-slate-700 text-xs font-semibold flex items-center justify-center gap-1.5 transition"
          >
            <PlusCircle className="w-3.5 h-3.5" />
            <span>List Another Property</span>
          </Link>
        </div>
      </div>

      {/* 4. Today's Guest Activity Card */}
      <div className="bg-white rounded-[14px] p-6 border border-slate-200/80 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Today&apos;s Guest Activity
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Arrivals, departures and current stays
            </p>
          </div>

          <div className="flex items-center gap-2 text-xs font-medium">
            <span className="px-2.5 py-1 rounded bg-blue-50 text-blue-700 font-semibold">
              {inHouseCount} In-house
            </span>
            <span className="px-2.5 py-1 rounded bg-emerald-50 text-emerald-700 font-semibold">
              {checkinsCount} Check-ins
            </span>
            <span className="px-2.5 py-1 rounded bg-amber-50 text-amber-700 font-semibold">
              {checkoutsCount} Checkouts
            </span>
          </div>
        </div>

        {/* 2 Horizontal Arrival / Departure Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-2">
          {/* Expected arrivals */}
          <div className="rounded-xl border border-emerald-100 bg-emerald-50/30 p-4 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                <LogIn className="w-4 h-4" />
              </div>
              <div>
                <p className="text-sm font-bold text-slate-800">
                  Expected arrivals
                </p>
                <p className="text-xs text-slate-400">
                  Guests arriving today.
                </p>
              </div>
            </div>
            <div className="text-2xl font-bold text-slate-800">
              {checkinsCount}
            </div>
          </div>

          {/* Expected departures */}
          <div className="rounded-xl border border-amber-100 bg-amber-50/30 p-4 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                <LogOut className="w-4 h-4" />
              </div>
              <div>
                <p className="text-sm font-bold text-slate-800">
                  Expected departures
                </p>
                <p className="text-xs text-slate-400">
                  Guest departing today.
                </p>
              </div>
            </div>
            <div className="text-2xl font-bold text-slate-800">
              {checkoutsCount}
            </div>
          </div>
        </div>
      </div>

      {/* 5. Recent Bookings Card */}
      <div className="bg-white rounded-[14px] p-6 border border-slate-200/80 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Recent Bookings
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Latest reservations across your properties
            </p>
          </div>

          <Link
            href="/owner/bookings"
            className="text-xs font-medium text-[#0066CC] hover:underline"
          >
            View all bookings →
          </Link>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-y border-slate-100 text-slate-500 font-semibold">
                <th className="py-2.5 pl-2 font-medium">Booking ID</th>
                <th className="py-2.5 font-medium">Guest</th>
                <th className="py-2.5 font-medium">Property</th>
                <th className="py-2.5 font-medium">Check-In</th>
                <th className="py-2.5 font-medium">Amount</th>
                <th className="py-2.5 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {displayBookings.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500">
                    <div className="flex flex-col items-center justify-center">
                      <CalendarCheck className="w-7 h-7 text-slate-300 mb-1.5" />
                      <span className="font-medium text-xs text-slate-600">No bookings recorded yet</span>
                      <span className="text-[11px] text-slate-400 mt-0.5">
                        New guest reservations across your properties will appear here automatically.
                      </span>
                    </div>
                  </td>
                </tr>
              ) : (
                displayBookings.map((b) => (
                  <tr key={b._id} className="hover:bg-slate-50/60 transition-colors">
                    <td className="py-3 pl-2 font-semibold text-slate-900">
                      {b.bookingReference}
                    </td>
                    <td className="py-3 text-slate-600">
                      {b.guestName}
                    </td>
                    <td className="py-3 text-slate-600">
                      {b.propertyName}
                    </td>
                    <td className="py-3 text-slate-600">
                      {formatDateDisplay(b.checkin)}
                    </td>
                    <td className="py-3 font-semibold text-slate-900">
                      {formatCurrency(b.paidAmount)}
                    </td>
                    <td className="py-3">
                      <span className="px-2 py-0.5 rounded text-xs font-medium text-emerald-600">
                        {b.bookingStatus}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 6. Page Footer */}
      <div className="pt-4 pb-8 flex items-center justify-between text-xs text-slate-400 select-none">
        <span>Yatra Expertz · Owner Portal</span>
        <span>Partner Support · All Rights Reserved</span>
      </div>
    </div>
  );
}
