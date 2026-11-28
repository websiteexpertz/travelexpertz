"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import {
  Wallet,
  IndianRupee,
  ArrowLeft,
  Building2,
  CheckCircle2,
  Clock,
  Download,
  Search,
  ChevronRight,
  X,
  AlertCircle,
  TrendingUp,
  CreditCard,
  ArrowDownRight,
  FileSpreadsheet,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";

interface RevenueKPIs {
  grossBookingValue: number;
  netOwnerEarnings: number;
  paymentsCollected: {
    gross: number;
    net: number;
    onlineCashfree: number;
    directProperty: number;
    refundAmount: number;
    overpaymentAmount: number;
  };
  platformDeductions: {
    totalCommission: number;
    pendingCommissionPayableToPlatform: number;
  };
  settlements: {
    totalSettled: number;
    pendingLiability: number;
    settlementCount: number;
  };
  discrepancyBookingsCount: number;
  bookingCounts: {
    total: number;
    fullyPaid: number;
    partiallyPaid: number;
    pendingOrFailed: number;
    cancelled: number;
  };
}

interface ChartDataPoint {
  label: string;
  key: string;
  grossBookingValue: number;
  netOwnerEarnings: number;
  collected: number;
}

interface PropertyBreakdown {
  propertyId: string;
  propertyName: string;
  propertyType: string;
  bookingsCount: number;
  grossRevenue: number;
  platformCommission: number;
  netOwnerEarnings: number;
  directCollected: number;
  onlineCollected: number;
  outstandingBalance: number;
}

interface RecentActivityItem {
  id: string;
  bookingId: string;
  bookingReference: string;
  propertyName: string;
  customerName: string;
  date: string;
  type: string;
  amount: number;
  channel: string;
  status: string;
}

interface RevenueOverviewResponse {
  kpis: RevenueKPIs;
  chartData: ChartDataPoint[];
  paymentBreakdown: {
    onlineCashfree: number;
    directProperty: number;
    refundAmount: number;
  };
  propertyBreakdown: PropertyBreakdown[];
  recentActivity: RecentActivityItem[];
  properties: Array<{ id: string; name: string; type: string }>;
  filter: {
    range: string;
    propertyId: string;
    from: string;
    to: string;
  };
}

interface TransactionItem {
  id: string;
  bookingId: string;
  bookingReference: string;
  propertyId: string;
  propertyName: string;
  customerName: string;
  date: string;
  type: "COLLECTION" | "COMMISSION" | "REFUND" | "SETTLEMENT";
  channel: string;
  paymentMethod: string;
  gatewayReference: string;
  recipient: "YATRA_EXPERTZ" | "PROPERTY_OWNER";
  grossAmount: number;
  platformDeduction: number;
  netAmount: number;
  status: "VERIFIED" | "RECORDED_AT_PROPERTY" | "PENDING" | "REFUNDED" | "FAILED";
  notes?: string;
}

interface SettlementItem {
  id: string;
  settlementReference: string;
  periodStart: string;
  periodEnd: string;
  eligibleGrossAmount: number;
  platformCommissionDeductions: number;
  otherDeductions: number;
  netSettlementAmount: number;
  bookingCount: number;
  status: "PENDING" | "ON_HOLD" | "PROCESSING" | "SETTLED" | "FAILED" | "CANCELLED";
  utrReference?: string;
  settlementDate?: string;
  bankAccountSummary?: {
    bankName: string;
    maskedAccountNumber: string;
    ifsc: string;
  };
  failureReason?: string;
  notes?: string;
  createdAt: string;
}

interface BookingAllocation {
  bookingId: string;
  bookingReference: string;
  propertyName: string;
  checkInDate: string;
  checkOutDate: string;
  grossBookingAmount: number;
  onlineCollectedAmount: number;
  directPropertyCollectedAmount: number;
  platformCommission: number;
  netOwnerAllocation: number;
  notes?: string;
}

interface SettlementDetail extends SettlementItem {
  bookingAllocations: BookingAllocation[];
}

export default function OwnerRevenuePage() {
  const [activeTab, setActiveTab] = useState<"overview" | "transactions" | "settlements">("overview");

  // Filters
  const [dateRange, setDateRange] = useState<string>("thisMonth");
  const [selectedPropertyId, setSelectedPropertyId] = useState<string>("");
  const [customFrom, setCustomFrom] = useState<string>("");
  const [customTo, setCustomTo] = useState<string>("");

  // Overview Data
  const [overview, setOverview] = useState<RevenueOverviewResponse | null>(null);
  const [loadingOverview, setLoadingOverview] = useState<boolean>(true);

  // Transactions Tab Data
  const [transactions, setTransactions] = useState<TransactionItem[]>([]);
  const [txnLoading, setTxnLoading] = useState<boolean>(false);
  const [txnSearch, setTxnSearch] = useState<string>("");
  const [txnType, setTxnType] = useState<string>("ALL");
  const [txnChannel, setTxnChannel] = useState<string>("ALL");
  const [txnPage, setTxnPage] = useState<number>(1);
  const [txnTotalPages, setTxnTotalPages] = useState<number>(1);
  const [txnTotalCount, setTxnTotalCount] = useState<number>(0);

  // Settlements Tab Data
  const [settlements, setSettlements] = useState<SettlementItem[]>([]);
  const [settlementsLoading, setSettlementsLoading] = useState<boolean>(false);
  const [settlementReadiness, setSettlementReadiness] = useState<{
    kycVerified: boolean;
    bankAccountProvided: boolean;
    isPayoutEligible: boolean;
    disclaimer: string;
  } | null>(null);
  const [selectedSettlement, setSelectedSettlement] = useState<SettlementDetail | null>(null);
  const [loadingSettlementDetail, setLoadingSettlementDetail] = useState<boolean>(false);

  // Export State
  const [exporting, setExporting] = useState<boolean>(false);

  const getAuthHeaders = (): Record<string, string> => {
    const token = typeof window !== "undefined" ? localStorage.getItem("ownerToken") : null;
    const headers: Record<string, string> = {};
    if (token) headers["Authorization"] = `Bearer ${token}`;
    return headers;
  };

  const formatCurrency = (val: number) => {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 0,
    }).format(val || 0);
  };

  const formatDate = (isoString?: string) => {
    if (!isoString) return "—";
    try {
      const d = new Date(isoString);
      return d.toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
      });
    } catch {
      return isoString;
    }
  };

  // Fetch Overview Data
  const fetchOverview = useCallback(async () => {
    setLoadingOverview(true);
    try {
      const params = new URLSearchParams();
      if (dateRange) params.set("range", dateRange);
      if (selectedPropertyId) params.set("propertyId", selectedPropertyId);
      if (dateRange === "custom" && customFrom && customTo) {
        params.set("from", customFrom);
        params.set("to", customTo);
      }

      const res = await fetch(`/api/owner/revenue?${params.toString()}`, {
        headers: getAuthHeaders(),
        credentials: "include",
      });

      if (res.ok) {
        const json = await res.json();
        setOverview(json);
      }
    } catch (err) {
      console.error("Failed to load revenue overview:", err);
    } finally {
      setLoadingOverview(false);
    }
  }, [dateRange, selectedPropertyId, customFrom, customTo]);

  // Fetch Transactions Data
  const fetchTransactions = useCallback(async (page = 1) => {
    setTxnLoading(true);
    try {
      const params = new URLSearchParams();
      params.set("page", String(page));
      params.set("limit", "15");
      if (selectedPropertyId) params.set("propertyId", selectedPropertyId);
      if (txnType !== "ALL") params.set("type", txnType);
      if (txnChannel !== "ALL") params.set("channel", txnChannel);
      if (txnSearch.trim()) params.set("search", txnSearch.trim());
      if (dateRange === "custom" && customFrom && customTo) {
        params.set("from", customFrom);
        params.set("to", customTo);
      }

      const res = await fetch(`/api/owner/revenue/transactions?${params.toString()}`, {
        headers: getAuthHeaders(),
        credentials: "include",
      });

      if (res.ok) {
        const json = await res.json();
        setTransactions(json.transactions || []);
        setTxnPage(json.pagination?.page || 1);
        setTxnTotalPages(json.pagination?.totalPages || 1);
        setTxnTotalCount(json.pagination?.total || 0);
      }
    } catch (err) {
      console.error("Failed to load transactions:", err);
    } finally {
      setTxnLoading(false);
    }
  }, [selectedPropertyId, txnType, txnChannel, txnSearch, dateRange, customFrom, customTo]);

  // Fetch Settlements Data
  const fetchSettlements = useCallback(async () => {
    setSettlementsLoading(true);
    try {
      const res = await fetch(`/api/owner/settlements`, {
        headers: getAuthHeaders(),
        credentials: "include",
      });

      if (res.ok) {
        const json = await res.json();
        setSettlements(json.settlements || []);
        setSettlementReadiness(json.payoutReadiness || null);
      }
    } catch (err) {
      console.error("Failed to load settlements:", err);
    } finally {
      setSettlementsLoading(false);
    }
  }, []);

  // Fetch Settlement Detail for Modal
  const openSettlementModal = async (id: string) => {
    setLoadingSettlementDetail(true);
    try {
      const res = await fetch(`/api/owner/settlements/${id}`, {
        headers: getAuthHeaders(),
        credentials: "include",
      });
      if (res.ok) {
        const json = await res.json();
        setSelectedSettlement(json.settlement);
      }
    } catch (err) {
      console.error("Failed to load settlement details:", err);
    } finally {
      setLoadingSettlementDetail(false);
    }
  };

  // Export Financial Statement CSV
  const handleExportCSV = async () => {
    setExporting(true);
    try {
      const params = new URLSearchParams();
      if (dateRange) params.set("range", dateRange);
      if (selectedPropertyId) params.set("propertyId", selectedPropertyId);
      if (dateRange === "custom" && customFrom && customTo) {
        params.set("from", customFrom);
        params.set("to", customTo);
      }

      const res = await fetch(`/api/owner/revenue/export?${params.toString()}`, {
        headers: getAuthHeaders(),
        credentials: "include",
      });

      if (res.ok) {
        const blob = await res.blob();
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `financial_statement_${dateRange}_${new Date().toISOString().slice(0, 10)}.csv`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        window.URL.revokeObjectURL(url);
      }
    } catch (err) {
      console.error("Failed to export statement:", err);
    } finally {
      setExporting(false);
    }
  };

  // Lifecycle
  useEffect(() => {
    fetchOverview();
  }, [fetchOverview]);

  useEffect(() => {
    if (activeTab === "transactions") {
      fetchTransactions(1);
    } else if (activeTab === "settlements") {
      fetchSettlements();
    }
  }, [activeTab, fetchTransactions, fetchSettlements]);

  // Derived properties list from overview
  const propertyOptions = overview?.properties || [];

  // Calculate maximum for chart scale
  const maxChartValue = Math.max(
    ...(overview?.chartData.map((d) => Math.max(d.grossBookingValue, d.netOwnerEarnings, d.collected)) || [1000])
  );

  return (
    <div className="space-y-6 pb-12">
      {/* Top Navigation & Status */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link
            href="/owner/dashboard"
            className="p-2 rounded-xl bg-white border border-slate-200 text-slate-600 hover:text-blue-600 hover:border-blue-200 transition-colors shadow-xs"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Revenue & Settlements
            </h1>
            <p className="text-xs text-slate-500 font-medium">
              Database-backed earnings, payment collections, and immutable settlement ledger
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Property Selector */}
          <select
            value={selectedPropertyId}
            onChange={(e) => setSelectedPropertyId(e.target.value)}
            className="text-xs font-semibold px-3 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 hover:border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500 shadow-xs"
          >
            <option value="">All Properties ({propertyOptions.length})</option>
            {propertyOptions.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>

          {/* Date Range Selector */}
          <select
            value={dateRange}
            onChange={(e) => setDateRange(e.target.value)}
            className="text-xs font-semibold px-3 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 hover:border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500 shadow-xs"
          >
            <option value="thisMonth">This Month</option>
            <option value="today">Today</option>
            <option value="yesterday">Yesterday</option>
            <option value="last7d">Last 7 Days</option>
            <option value="last30d">Last 30 Days</option>
            <option value="lastMonth">Last Month</option>
            <option value="last6m">Last 6 Months</option>
            <option value="custom">Custom Range</option>
          </select>

          {/* Export Statement CSV */}
          <button
            onClick={handleExportCSV}
            disabled={exporting}
            className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-xl bg-[#0F172A] hover:bg-slate-800 text-white shadow-xs transition-colors disabled:opacity-50"
          >
            {exporting ? (
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Download className="w-3.5 h-3.5" />
            )}
            <span>Export Statement</span>
          </button>
        </div>
      </div>

      {/* Custom Date Range Picker */}
      {dateRange === "custom" && (
        <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-xs flex flex-wrap items-center gap-4 text-xs">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-slate-600">From:</span>
            <input
              type="date"
              value={customFrom}
              onChange={(e) => setCustomFrom(e.target.value)}
              className="px-3 py-1.5 rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div className="flex items-center gap-2">
            <span className="font-semibold text-slate-600">To:</span>
            <input
              type="date"
              value={customTo}
              onChange={(e) => setCustomTo(e.target.value)}
              className="px-3 py-1.5 rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <button
            onClick={() => {
              if (activeTab === "overview") fetchOverview();
              else if (activeTab === "transactions") fetchTransactions(1);
            }}
            className="px-3 py-1.5 rounded-lg bg-blue-600 text-white font-medium hover:bg-blue-700"
          >
            Apply Dates
          </button>
        </div>
      )}

      {/* Tabs Header */}
      <div className="flex items-center border-b border-slate-200 space-x-1">
        <button
          onClick={() => setActiveTab("overview")}
          className={`flex items-center gap-2 px-5 py-3 text-sm font-semibold border-b-2 transition-colors ${
            activeTab === "overview"
              ? "border-[#0066CC] text-[#0066CC]"
              : "border-transparent text-slate-500 hover:text-slate-800"
          }`}
        >
          <TrendingUp className="w-4 h-4" />
          <span>Financial Overview</span>
        </button>
        <button
          onClick={() => setActiveTab("transactions")}
          className={`flex items-center gap-2 px-5 py-3 text-sm font-semibold border-b-2 transition-colors ${
            activeTab === "transactions"
              ? "border-[#0066CC] text-[#0066CC]"
              : "border-transparent text-slate-500 hover:text-slate-800"
          }`}
        >
          <FileSpreadsheet className="w-4 h-4" />
          <span>Transactions & Collections</span>
        </button>
        <button
          onClick={() => setActiveTab("settlements")}
          className={`flex items-center gap-2 px-5 py-3 text-sm font-semibold border-b-2 transition-colors ${
            activeTab === "settlements"
              ? "border-[#0066CC] text-[#0066CC]"
              : "border-transparent text-slate-500 hover:text-slate-800"
          }`}
        >
          <ShieldCheck className="w-4 h-4" />
          <span>Settlement Ledger</span>
          {settlements.length > 0 && (
            <span className="ml-1 px-2 py-0.5 rounded-full text-xs bg-slate-100 text-slate-700">
              {settlements.length}
            </span>
          )}
        </button>
      </div>

      {/* ======================================================== */}
      {/* TAB 1: OVERVIEW */}
      {/* ======================================================== */}
      {activeTab === "overview" && (
        <div className="space-y-6">
          {/* Discrepancy Alert Banner */}
          {(overview?.kpis?.discrepancyBookingsCount || 0) > 0 && (
            <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <h4 className="text-sm font-bold text-amber-900">
                  Payment Reconciliation Notices
                </h4>
                <p className="text-xs text-amber-700 mt-0.5">
                  {overview?.kpis.discrepancyBookingsCount} booking(s) require administrative review due to refund adjustments exceeding recorded receipts or unallocated overpayments.
                </p>
              </div>
            </div>
          )}

          {/* 6 Primary Financial KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {/* Card 1: Gross Booking Value */}
            <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-xs">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Gross Booking Value
                </span>
                <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                  <Building2 className="w-4 h-4" />
                </div>
              </div>
              <div className="text-2xl font-black text-slate-900 tracking-tight">
                {loadingOverview ? "..." : formatCurrency(overview?.kpis.grossBookingValue || 0)}
              </div>
              <div className="mt-2 flex items-center justify-between text-xs text-slate-500 font-medium">
                <span>{overview?.kpis.bookingCounts.total || 0} total bookings</span>
                <span className="text-emerald-600 font-semibold">
                  {overview?.kpis.bookingCounts.fullyPaid || 0} fully paid
                </span>
              </div>
            </div>

            {/* Card 2: Actual Payments Collected */}
            <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-xs">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Payments Collected (Net)
                </span>
                <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                  <IndianRupee className="w-4 h-4" />
                </div>
              </div>
              <div className="text-2xl font-black text-slate-900 tracking-tight">
                {loadingOverview ? "..." : formatCurrency(overview?.kpis.paymentsCollected.net || 0)}
              </div>
              <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
                <span>Online: {formatCurrency(overview?.kpis.paymentsCollected.onlineCashfree || 0)}</span>
                <span className="font-semibold text-slate-700">
                  Property: {formatCurrency(overview?.kpis.paymentsCollected.directProperty || 0)}
                </span>
              </div>
            </div>

            {/* Card 3: Platform Deductions */}
            <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-xs">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Platform Commission
                </span>
                <div className="w-9 h-9 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center">
                  <CreditCard className="w-4 h-4" />
                </div>
              </div>
              <div className="text-2xl font-black text-slate-900 tracking-tight">
                {loadingOverview ? "..." : formatCurrency(overview?.kpis.platformDeductions.totalCommission || 0)}
              </div>
              <div className="mt-2 text-xs text-slate-500 flex items-center justify-between">
                <span>Transparent platform fee</span>
                {(overview?.kpis.platformDeductions.pendingCommissionPayableToPlatform || 0) > 0 && (
                  <span className="text-amber-600 font-semibold">
                    Unsettled: {formatCurrency(overview?.kpis.platformDeductions.pendingCommissionPayableToPlatform || 0)}
                  </span>
                )}
              </div>
            </div>

            {/* Card 4: Net Owner Earnings */}
            <div className="bg-white rounded-2xl p-6 border border-blue-200/80 shadow-xs bg-gradient-to-br from-white to-blue-50/30">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-bold uppercase tracking-wider text-blue-700">
                  Net Owner Earnings
                </span>
                <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-xs">
                  <Wallet className="w-4 h-4" />
                </div>
              </div>
              <div className="text-2xl font-black text-blue-900 tracking-tight">
                {loadingOverview ? "..." : formatCurrency(overview?.kpis.netOwnerEarnings || 0)}
              </div>
              <div className="mt-2 text-xs text-blue-700 font-medium">
                Gross booking value minus platform commissions
              </div>
            </div>

            {/* Card 5: Amount Settled */}
            <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-xs">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Amount Settled
                </span>
                <div className="w-9 h-9 rounded-xl bg-teal-50 text-teal-600 flex items-center justify-center">
                  <CheckCircle2 className="w-4 h-4" />
                </div>
              </div>
              <div className="text-2xl font-black text-slate-900 tracking-tight">
                {loadingOverview ? "..." : formatCurrency(overview?.kpis.settlements.totalSettled || 0)}
              </div>
              <div className="mt-2 text-xs text-slate-500 flex items-center justify-between">
                <span>{overview?.kpis.settlements.settlementCount || 0} completed payouts</span>
                <span className="text-teal-700 font-semibold">Verified UTR</span>
              </div>
            </div>

            {/* Card 6: Pending Settlements */}
            <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-xs">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Pending Settlements
                </span>
                <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
                  <Clock className="w-4 h-4" />
                </div>
              </div>
              <div className="text-2xl font-black text-slate-900 tracking-tight">
                {loadingOverview ? "..." : formatCurrency(overview?.kpis.settlements.pendingLiability || 0)}
              </div>
              <div className="mt-2 text-xs text-amber-700 font-medium">
                Platform-held funds awaiting next payout cycle
              </div>
            </div>
          </div>

          {/* Interactive Revenue & Collections Chart */}
          <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Revenue & Payment Progression
                </h3>
                <p className="text-xs text-slate-500">
                  Timeline breakdown across {dateRange === "custom" ? "selected date range" : dateRange}
                </p>
              </div>
              <div className="flex items-center gap-4 text-xs font-semibold">
                <span className="flex items-center gap-1.5 text-slate-700">
                  <span className="w-3 h-3 rounded-sm bg-blue-600 inline-block" />
                  Gross Value
                </span>
                <span className="flex items-center gap-1.5 text-slate-700">
                  <span className="w-3 h-3 rounded-sm bg-emerald-500 inline-block" />
                  Net Earnings
                </span>
                <span className="flex items-center gap-1.5 text-slate-700">
                  <span className="w-3 h-3 rounded-sm bg-amber-400 inline-block" />
                  Collected
                </span>
              </div>
            </div>

            {loadingOverview ? (
              <div className="h-64 flex items-center justify-center text-xs text-slate-400">
                Loading time-series data...
              </div>
            ) : (overview?.chartData.length || 0) === 0 ? (
              <div className="h-48 flex items-center justify-center text-xs text-slate-400">
                No revenue records in this timeframe.
              </div>
            ) : (
              <div className="h-64 flex items-end gap-2 pt-6 pb-2 overflow-x-auto">
                {overview?.chartData.map((bucket, idx) => {
                  const grossHeight = maxChartValue > 0 ? (bucket.grossBookingValue / maxChartValue) * 100 : 0;
                  const netHeight = maxChartValue > 0 ? (bucket.netOwnerEarnings / maxChartValue) * 100 : 0;
                  const collHeight = maxChartValue > 0 ? (bucket.collected / maxChartValue) * 100 : 0;

                  return (
                    <div
                      key={bucket.key || idx}
                      className="flex-1 min-w-[36px] flex flex-col items-center justify-end h-full group relative"
                    >
                      {/* Bar Group */}
                      <div className="w-full flex items-end justify-center gap-1 h-48">
                        <div
                          style={{ height: `${Math.max(grossHeight, 4)}%` }}
                          className="w-2.5 rounded-t bg-blue-600 transition-all hover:opacity-80"
                          title={`Gross: ${formatCurrency(bucket.grossBookingValue)}`}
                        />
                        <div
                          style={{ height: `${Math.max(netHeight, 4)}%` }}
                          className="w-2.5 rounded-t bg-emerald-500 transition-all hover:opacity-80"
                          title={`Net: ${formatCurrency(bucket.netOwnerEarnings)}`}
                        />
                        <div
                          style={{ height: `${Math.max(collHeight, 4)}%` }}
                          className="w-2.5 rounded-t bg-amber-400 transition-all hover:opacity-80"
                          title={`Collected: ${formatCurrency(bucket.collected)}`}
                        />
                      </div>
                      {/* Label */}
                      <span className="text-[10px] font-medium text-slate-500 mt-2 truncate w-full text-center">
                        {bucket.label}
                      </span>

                      {/* Tooltip on hover */}
                      <div className="absolute bottom-full mb-2 hidden group-hover:block z-20 bg-slate-900 text-white rounded-lg p-2 text-[11px] shadow-lg whitespace-nowrap">
                        <div className="font-bold text-white mb-1">{bucket.label}</div>
                        <div>Gross: {formatCurrency(bucket.grossBookingValue)}</div>
                        <div>Net: {formatCurrency(bucket.netOwnerEarnings)}</div>
                        <div>Collected: {formatCurrency(bucket.collected)}</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Two-Column Details: Channels & Property Performance */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Payment Channel Breakdown */}
            <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-xs lg:col-span-1">
              <h3 className="text-sm font-bold text-slate-900 mb-1">
                Payment Channel Distribution
              </h3>
              <p className="text-xs text-slate-500 mb-4">
                Comparison of online gateway vs direct front-desk collections
              </p>

              <div className="space-y-4">
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-700 mb-1">
                    <span className="flex items-center gap-1.5">
                      <CreditCard className="w-3.5 h-3.5 text-blue-600" />
                      Cashfree Online Gateway
                    </span>
                    <span>{formatCurrency(overview?.paymentBreakdown.onlineCashfree || 0)}</span>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Collected directly into Yatra Expertz settlement reserve
                  </p>
                </div>

                <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-700 mb-1">
                    <span className="flex items-center gap-1.5">
                      <IndianRupee className="w-3.5 h-3.5 text-emerald-600" />
                      Direct at Property (Cash/UPI)
                    </span>
                    <span>{formatCurrency(overview?.paymentBreakdown.directProperty || 0)}</span>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Collected directly by property front desk (retained by host)
                  </p>
                </div>

                {(overview?.paymentBreakdown.refundAmount || 0) > 0 && (
                  <div className="p-4 rounded-xl bg-rose-50 border border-rose-100">
                    <div className="flex items-center justify-between text-xs font-semibold text-rose-800 mb-1">
                      <span className="flex items-center gap-1.5">
                        <ArrowDownRight className="w-3.5 h-3.5 text-rose-600" />
                        Processed Refunds
                      </span>
                      <span>-{formatCurrency(overview?.paymentBreakdown.refundAmount || 0)}</span>
                    </div>
                    <p className="text-[11px] text-rose-600">
                      Deducted from gross receipts
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* Property-Wise Performance Table */}
            <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-xs lg:col-span-2">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Property Revenue Breakdown
                  </h3>
                  <p className="text-xs text-slate-500">
                    Financial performance across all properties
                  </p>
                </div>
                <span className="text-xs text-slate-500 font-semibold">
                  {overview?.propertyBreakdown.length || 0} active
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500 font-semibold">
                      <th className="pb-3">Property</th>
                      <th className="pb-3 text-right">Bookings</th>
                      <th className="pb-3 text-right">Gross Value</th>
                      <th className="pb-3 text-right">Commission</th>
                      <th className="pb-3 text-right">Net Earnings</th>
                      <th className="pb-3 text-right">Direct Collected</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-slate-700">
                    {(overview?.propertyBreakdown.length || 0) === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-6 text-center text-slate-400">
                          No property transactions recorded for this period.
                        </td>
                      </tr>
                    ) : (
                      overview?.propertyBreakdown.map((p) => (
                        <tr key={p.propertyId} className="hover:bg-slate-50/50">
                          <td className="py-3 font-semibold text-slate-900">
                            {p.propertyName}
                            <span className="block text-[10px] text-slate-400 font-normal">
                              {p.propertyType}
                            </span>
                          </td>
                          <td className="py-3 text-right">{p.bookingsCount}</td>
                          <td className="py-3 text-right font-medium">
                            {formatCurrency(p.grossRevenue)}
                          </td>
                          <td className="py-3 text-right text-rose-600">
                            {formatCurrency(p.platformCommission)}
                          </td>
                          <td className="py-3 text-right font-bold text-blue-900">
                            {formatCurrency(p.netOwnerEarnings)}
                          </td>
                          <td className="py-3 text-right text-emerald-700">
                            {formatCurrency(p.directCollected)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Recent Financial Activity Stream */}
          <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-xs">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Recent Financial Activity
                </h3>
                <p className="text-xs text-slate-500">
                  Latest customer collections and front-desk recordings
                </p>
              </div>
              <button
                onClick={() => setActiveTab("transactions")}
                className="text-xs font-semibold text-blue-600 hover:text-blue-700 flex items-center gap-1"
              >
                <span>View All Transactions</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="divide-y divide-slate-100 text-xs">
              {(overview?.recentActivity.length || 0) === 0 ? (
                <div className="py-6 text-center text-slate-400">
                  No recent financial activities.
                </div>
              ) : (
                overview?.recentActivity.map((item) => (
                  <div
                    key={item.id}
                    className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-slate-50/50 rounded-xl px-2 transition-colors"
                  >
                    <div className="flex items-start gap-3">
                      <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 mt-0.5">
                        <IndianRupee className="w-4 h-4" />
                      </div>
                      <div>
                        <div className="font-semibold text-slate-900 flex items-center gap-2">
                          <span>{item.customerName || "Customer"}</span>
                          <Link
                            href={`/owner/bookings?search=${encodeURIComponent(item.bookingReference)}`}
                            className="text-[11px] text-blue-600 hover:underline font-mono"
                          >
                            #{item.bookingReference}
                          </Link>
                        </div>
                        <p className="text-slate-500 text-[11px]">
                          {item.propertyName} • {item.channel.replace(/_/g, " ")}
                        </p>
                      </div>
                    </div>
                    <div className="text-right sm:pl-4">
                      <div className="font-bold text-slate-900 text-sm">
                        {formatCurrency(item.amount)}
                      </div>
                      <span className="text-[10px] text-slate-400">
                        {formatDate(item.date)}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* TAB 2: TRANSACTIONS */}
      {/* ======================================================== */}
      {activeTab === "transactions" && (
        <div className="space-y-6">
          {/* Search & Filters */}
          <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-xs flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={txnSearch}
                onChange={(e) => setTxnSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") fetchTransactions(1);
                }}
                placeholder="Search by reference, booking ID, or guest..."
                className="w-full pl-9 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <select
              value={txnType}
              onChange={(e) => setTxnType(e.target.value)}
              className="text-xs font-semibold px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-slate-700"
            >
              <option value="ALL">All Transaction Types</option>
              <option value="COLLECTION">Collections</option>
              <option value="COMMISSION">Platform Commissions</option>
              <option value="REFUND">Refunds</option>
            </select>

            <select
              value={txnChannel}
              onChange={(e) => setTxnChannel(e.target.value)}
              className="text-xs font-semibold px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-slate-700"
            >
              <option value="ALL">All Channels</option>
              <option value="CASHFREE">Cashfree Online</option>
              <option value="FRONT_DESK_CASH">Front Desk Cash</option>
              <option value="FRONT_DESK_UPI">Front Desk UPI</option>
            </select>

            <button
              onClick={() => fetchTransactions(1)}
              className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold"
            >
              Filter
            </button>
          </div>

          {/* Transactions Table */}
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
            <div className="p-4 border-b border-slate-200 flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-700">
                Found {txnTotalCount} transaction records
              </span>
              <span className="text-slate-500">
                Page {txnPage} of {txnTotalPages}
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-slate-50/75 border-b border-slate-200 text-slate-500 font-semibold">
                    <th className="py-3 px-4">Txn Ref & Date</th>
                    <th className="py-3 px-4">Booking Ref</th>
                    <th className="py-3 px-4">Property</th>
                    <th className="py-3 px-4">Type & Recipient</th>
                    <th className="py-3 px-4">Channel</th>
                    <th className="py-3 px-4 text-right">Gross Amount</th>
                    <th className="py-3 px-4 text-right">Net Amount</th>
                    <th className="py-3 px-4 text-center">Status</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {txnLoading ? (
                    <tr>
                      <td colSpan={9} className="py-12 text-center text-slate-400">
                        Loading transaction ledger...
                      </td>
                    </tr>
                  ) : transactions.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-12 text-center text-slate-400">
                        No financial transactions match the selected filters.
                      </td>
                    </tr>
                  ) : (
                    transactions.map((txn) => (
                      <tr key={txn.id} className="hover:bg-slate-50/50">
                        <td className="py-3 px-4">
                          <span className="font-mono font-medium text-slate-900 block truncate max-w-[140px]" title={txn.id}>
                            {txn.gatewayReference || txn.id.slice(0, 14)}
                          </span>
                          <span className="text-[10px] text-slate-400">
                            {formatDate(txn.date)}
                          </span>
                        </td>
                        <td className="py-3 px-4">
                          <Link
                            href={`/owner/bookings?search=${encodeURIComponent(txn.bookingReference)}`}
                            className="font-mono text-blue-600 hover:underline font-semibold"
                          >
                            #{txn.bookingReference}
                          </Link>
                          <span className="block text-[10px] text-slate-500 truncate max-w-[110px]">
                            {txn.customerName}
                          </span>
                        </td>
                        <td className="py-3 px-4 font-medium text-slate-900">
                          {txn.propertyName}
                        </td>
                        <td className="py-3 px-4">
                          <span className="font-semibold block">{txn.type}</span>
                          <span className="text-[10px] text-slate-500">
                            Rec: {txn.recipient === "YATRA_EXPERTZ" ? "Platform" : "Host"}
                          </span>
                        </td>
                        <td className="py-3 px-4 font-mono text-[11px] text-slate-600">
                          {txn.channel.replace(/_/g, " ")}
                        </td>
                        <td className="py-3 px-4 text-right font-medium">
                          {formatCurrency(txn.grossAmount)}
                        </td>
                        <td className="py-3 px-4 text-right font-bold text-slate-900">
                          {formatCurrency(txn.netAmount)}
                        </td>
                        <td className="py-3 px-4 text-center">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                              txn.status === "VERIFIED"
                                ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                : txn.status === "RECORDED_AT_PROPERTY"
                                ? "bg-blue-50 text-blue-700 border border-blue-200"
                                : txn.status === "REFUNDED"
                                ? "bg-rose-50 text-rose-700 border border-rose-200"
                                : "bg-slate-100 text-slate-700 border border-slate-200"
                            }`}
                          >
                            {txn.status.replace(/_/g, " ")}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <Link
                            href={`/owner/bookings?search=${encodeURIComponent(txn.bookingReference)}`}
                            className="text-blue-600 hover:text-blue-800 font-semibold"
                          >
                            View Booking
                          </Link>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination Controls */}
            {txnTotalPages > 1 && (
              <div className="p-4 border-t border-slate-200 flex items-center justify-between text-xs">
                <button
                  disabled={txnPage <= 1 || txnLoading}
                  onClick={() => fetchTransactions(txnPage - 1)}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-50"
                >
                  Previous
                </button>
                <span className="text-slate-500 font-medium">
                  Page {txnPage} of {txnTotalPages}
                </span>
                <button
                  disabled={txnPage >= txnTotalPages || txnLoading}
                  onClick={() => fetchTransactions(txnPage + 1)}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-50"
                >
                  Next
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* TAB 3: SETTLEMENTS */}
      {/* ======================================================== */}
      {activeTab === "settlements" && (
        <div className="space-y-6">
          {/* Payout Boundary Notice */}
          <div className="bg-gradient-to-br from-slate-900 to-slate-800 rounded-2xl p-6 text-white shadow-xl">
            <div className="flex items-start gap-4">
              <div className="w-10 h-10 rounded-xl bg-blue-500/20 text-blue-300 flex items-center justify-center shrink-0 border border-blue-400/30">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div className="space-y-2">
                <h3 className="text-base font-bold text-white">
                  Immutable Settlement Ledger
                </h3>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Settlements represent finalized bank transfers executed by Yatra Expertz finance operations.
                  Every record is cryptographically backed by banking UTR references and multi-booking reconciliation allocations.
                </p>
                <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-slate-300">
                  <span className="flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    {settlementReadiness?.kycVerified ? "KYC Verified" : "KYC Verification Required"}
                  </span>
                  <span className="flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    {settlementReadiness?.bankAccountProvided ? "Bank Account Linked" : "Direct Bank Account (NEFT / RTGS / IMPS)"}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Settlements Table */}
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
            <div className="p-4 border-b border-slate-200 flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-700">
                Settlement History ({settlements.length})
              </span>
              <span className="text-slate-500">
                Official payouts disbursed to host bank accounts
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-slate-50/75 border-b border-slate-200 text-slate-500 font-semibold">
                    <th className="py-3 px-4">Settlement Ref</th>
                    <th className="py-3 px-4">Period</th>
                    <th className="py-3 px-4 text-right">Eligible Gross</th>
                    <th className="py-3 px-4 text-right">Commission Deductions</th>
                    <th className="py-3 px-4 text-right">Net Settlement</th>
                    <th className="py-3 px-4 text-center">Status</th>
                    <th className="py-3 px-4">UTR Reference</th>
                    <th className="py-3 px-4">Settled On</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {settlementsLoading ? (
                    <tr>
                      <td colSpan={9} className="py-12 text-center text-slate-400">
                        Loading settlement history...
                      </td>
                    </tr>
                  ) : settlements.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-12 text-center text-slate-400">
                        <Clock className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                        No past settlements recorded. Eligible completed bookings will be aggregated in the upcoming cycle.
                      </td>
                    </tr>
                  ) : (
                    settlements.map((s) => (
                      <tr key={s.id} className="hover:bg-slate-50/50">
                        <td className="py-3 px-4 font-mono font-bold text-slate-900">
                          {s.settlementReference}
                          <span className="block text-[10px] text-slate-400 font-normal">
                            {s.bookingCount} bookings
                          </span>
                        </td>
                        <td className="py-3 px-4 text-slate-600">
                          {formatDate(s.periodStart)} – {formatDate(s.periodEnd)}
                        </td>
                        <td className="py-3 px-4 text-right font-medium">
                          {formatCurrency(s.eligibleGrossAmount)}
                        </td>
                        <td className="py-3 px-4 text-right text-rose-600">
                          -{formatCurrency(s.platformCommissionDeductions)}
                        </td>
                        <td className="py-3 px-4 text-right font-black text-emerald-700 text-sm">
                          {formatCurrency(s.netSettlementAmount)}
                        </td>
                        <td className="py-3 px-4 text-center">
                          <span
                            className={`px-2.5 py-1 rounded-full text-[10px] font-bold ${
                              s.status === "SETTLED"
                                ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                : s.status === "PROCESSING"
                                ? "bg-blue-50 text-blue-700 border border-blue-200"
                                : s.status === "ON_HOLD"
                                ? "bg-amber-50 text-amber-700 border border-amber-200"
                                : s.status === "FAILED"
                                ? "bg-rose-50 text-rose-700 border border-rose-200"
                                : "bg-slate-100 text-slate-700 border border-slate-200"
                            }`}
                          >
                            {s.status}
                          </span>
                        </td>
                        <td className="py-3 px-4 font-mono text-slate-600">
                          {s.utrReference || "—"}
                        </td>
                        <td className="py-3 px-4 text-slate-600">
                          {formatDate(s.settlementDate)}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            onClick={() => openSettlementModal(s.id)}
                            className="px-3 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs transition-colors"
                          >
                            View Details
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* SETTLEMENT DETAILS MODAL */}
      {/* ======================================================== */}
      {selectedSettlement && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-[14px] max-w-3xl w-full max-h-[90vh] overflow-y-auto shadow-2xl border border-slate-200">
            {/* Modal Header */}
            <div className="p-6 border-b border-slate-200 flex items-center justify-between">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-blue-600">
                  Settlement Breakdown
                </span>
                <h3 className="text-xl font-bold text-slate-900">
                  #{selectedSettlement.settlementReference}
                </h3>
              </div>
              <button
                onClick={() => setSelectedSettlement(null)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 space-y-6">
              {loadingSettlementDetail ? (
                <div className="py-12 text-center text-xs text-slate-400">
                  <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-blue-600" />
                  Loading settlement breakdown...
                </div>
              ) : (
                <>
              {/* Financial Metrics Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 bg-slate-50 p-4 rounded-2xl border border-slate-100">
                <div>
                  <span className="text-[11px] font-semibold text-slate-500 uppercase">
                    Eligible Gross
                  </span>
                  <div className="text-base font-bold text-slate-900">
                    {formatCurrency(selectedSettlement.eligibleGrossAmount)}
                  </div>
                </div>
                <div>
                  <span className="text-[11px] font-semibold text-slate-500 uppercase">
                    Commission
                  </span>
                  <div className="text-base font-bold text-rose-600">
                    -{formatCurrency(selectedSettlement.platformCommissionDeductions)}
                  </div>
                </div>
                <div>
                  <span className="text-[11px] font-semibold text-slate-500 uppercase">
                    Net Disbursed
                  </span>
                  <div className="text-base font-extrabold text-emerald-700">
                    {formatCurrency(selectedSettlement.netSettlementAmount)}
                  </div>
                </div>
                <div>
                  <span className="text-[11px] font-semibold text-slate-500 uppercase">
                    Status
                  </span>
                  <div className="text-xs font-bold mt-1 text-slate-800">
                    {selectedSettlement.status}
                  </div>
                </div>
              </div>

              {/* Bank & UTR Details */}
              <div className="bg-blue-50/50 rounded-2xl p-4 border border-blue-100/80 text-xs space-y-1">
                <div className="font-semibold text-blue-900">
                  Bank Transfer Reference
                </div>
                <div className="text-slate-600">
                  UTR Reference: <span className="font-mono font-bold text-slate-900">{selectedSettlement.utrReference || "Pending Disbursal"}</span>
                </div>
                {selectedSettlement.bankAccountSummary && (
                  <div className="text-slate-600">
                    Account: {selectedSettlement.bankAccountSummary.bankName} (
                    <span className="font-mono">{selectedSettlement.bankAccountSummary.maskedAccountNumber}</span>) • IFSC: {selectedSettlement.bankAccountSummary.ifsc}
                  </div>
                )}
              </div>

              {/* Booking Allocations Table */}
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">
                  Reconciled Bookings ({selectedSettlement.bookingAllocations?.length || 0})
                </h4>
                <div className="border border-slate-200 rounded-xl overflow-hidden">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold">
                        <th className="py-2.5 px-3">Booking Ref</th>
                        <th className="py-2.5 px-3">Property</th>
                        <th className="py-2.5 px-3 text-right">Gross</th>
                        <th className="py-2.5 px-3 text-right">Commission</th>
                        <th className="py-2.5 px-3 text-right">Net Payout</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-slate-700">
                      {(selectedSettlement.bookingAllocations?.length || 0) === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-6 text-center text-slate-400">
                            No specific booking allocation items recorded.
                          </td>
                        </tr>
                      ) : (
                        selectedSettlement.bookingAllocations.map((alloc) => (
                          <tr key={alloc.bookingId} className="hover:bg-slate-50/50">
                            <td className="py-2.5 px-3 font-mono font-semibold text-blue-600">
                              #{alloc.bookingReference}
                            </td>
                            <td className="py-2.5 px-3">{alloc.propertyName}</td>
                            <td className="py-2.5 px-3 text-right">
                              {formatCurrency(alloc.grossBookingAmount)}
                            </td>
                            <td className="py-2.5 px-3 text-right text-rose-600">
                              -{formatCurrency(alloc.platformCommission)}
                            </td>
                            <td className="py-2.5 px-3 text-right font-bold text-emerald-700">
                              {formatCurrency(alloc.netOwnerAllocation)}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
                </>
              )}
            </div>

            {/* Modal Footer */}
            <div className="p-4 border-t border-slate-200 flex justify-end">
              <button
                onClick={() => setSelectedSettlement(null)}
                className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
