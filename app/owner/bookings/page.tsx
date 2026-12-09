"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  Search,
  Calendar,
  CreditCard,
  Download,
  CheckCircle2,
  Clock,
  XCircle,
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Eye,
  RefreshCw,
  FileText,
  Building2,
  Users,
  Phone,
  Mail,
  MapPin,
  Copy,
  Check,
  Receipt,
  X,
  Info,
} from "lucide-react";

interface BookingItem {
  _id: string;
  bookingReference: string;
  propertyName: string;
  propertyType: string;
  propertyCity: string;
  propertyImage?: string;
  roomName: string;
  guestName: string;
  guestEmail: string;
  guestPhone: string;
  specialRequests?: string;
  checkin: string;
  checkout: string;
  guests: number;
  adults: number;
  children: number;
  nights: number;

  basePrice: number;
  taxes: number;
  platformFee: number;
  totalPrice: number;
  onlinePaid: number;
  propertyPaid: number;
  totalPaid: number;
  outstandingAmount: number;
  refundedAmount: number;
  paymentOption: "full" | "commission";
  paymentStatus: string;
  rawPaymentStatus: string;
  bookingStatus: string;

  stayStatus: string;
  billingStatus: string;
  actualCheckInAt?: string;
  actualCheckOutAt?: string;
  billingFinalizedAt?: string;
  finalInvoiceNumber?: string;
  finalInvoiceDocumentId?: string;
  voucherDocumentId?: string;
  createdAt: string;
}

interface BookingCounts {
  total: number;
  confirmed: number;
  upcomingCheckIns: number;
  checkedIn: number;
  completed: number;
  cancelled: number;
}

interface PaginationInfo {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

interface PropertyOption {
  _id: string;
  name: string;
  type: string;
}

interface SingleBookingDetail {
  _id: string;
  bookingReference: string;
  bookingStatus: string;
  createdAt: string;
  overview: {
    property: {
      name: string;
      type: string;
      address: string;
      city: string;
      state: string;
      location: string;
      landmark: string;
      contactPhone: string;
      contactEmail: string;
      image: string;
    };
    room: {
      name: string;
      type: string;
      bedType: string;
      maxGuests: number;
      price: number;
    };
    guest: {
      name: string;
      email: string;
      phone: string;
      specialRequests: string;
    };
    schedule: {
      checkinDate: string;
      checkoutDate: string;
      checkInTime: string;
      checkOutTime: string;
      nights: number;
      guests: number;
      adults: number;
      children: number;
    };
  };
  payment: {
    summary: {
      totalAmount: number;
      amountReceived: number;
      onlineReceived: number;
      propertyReceived: number;
      outstandingAmount: number;
      refundedAmount: number;
    };
    breakdown: {
      basePrice: number;
      taxes: number;
      taxBreakdown?: {
        totalTax?: number;
        components?: Array<{
          rate: number;
          label: string;
          taxableAmount: number;
          taxAmount: number;
        }>;
      } | null;
      roomItems?: Array<{
        roomName?: string;
        name?: string;
        roomCount?: number;
        nightlyRate?: number;
        nights?: number;
        amount?: number;
      }>;
      discountAmount?: number;
      platformFee: number;
      totalPrice: number;
      onlineReceived: number;
      propertyReceived: number;
      outstandingAmount: number;
    };
    arrangement: {
      option: string;
      label: string;
      balanceDueAtHotel: number;
    };
    status: string;
    rawStatus: string;
    transactions: Array<{
      gateway: string;
      method: string;
      orderId: string;
      transactionId: string;
      amount: number;
      status: string;
      timestamp: string;
    }>;
    propertyPayments: Array<{
      amount: number;
      method: string;
      date: string;
      reference: string;
      recordedBy: string;
    }>;
    refund: {
      status: string;
      amount: number;
      reference?: string;
      date?: string;
    };
    settlement: {
      available: boolean;
      message: string;
      notice: string;
    };
  };
  stay: {
    stayStatus: string;
    billingStatus: string;
    actualCheckInAt: string | null;
    actualCheckOutAt: string | null;
    billingFinalizedAt: string | null;
    canCheckIn: boolean;
    canCheckOut: boolean;
    canFinalizeBilling: boolean;
    outstandingBalance: number;
  };
  documents: {
    voucher: {
      documentId: string;
      documentNumber: string;
      status: string;
      generatedAt: string;
      downloadUrl: string;
    } | null;
    invoice: {
      documentId: string;
      documentNumber: string;
      status: string;
      generatedAt: string;
      downloadUrl: string;
    } | null;
    isInvoiceAvailable: boolean;
    invoiceNotice: string | null;
  };
}

export default function BookingsPage() {
  const [bookings, setBookings] = useState<BookingItem[]>([]);
  const [properties, setProperties] = useState<PropertyOption[]>([]);
  const [counts, setCounts] = useState<BookingCounts>({
    total: 0,
    confirmed: 0,
    upcomingCheckIns: 0,
    checkedIn: 0,
    completed: 0,
    cancelled: 0,
  });
  const [pagination, setPagination] = useState<PaginationInfo>({
    page: 1,
    limit: 10,
    total: 0,
    totalPages: 1,
  });

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters State
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedProperty, setSelectedProperty] = useState("all");
  const [bookingStatusFilter, setBookingStatusFilter] = useState("all");
  const [paymentStatusFilter, setPaymentStatusFilter] = useState("all");
  const [stayStatusFilter, setStayStatusFilter] = useState("all");
  const [checkInFrom, setCheckInFrom] = useState("");
  const [checkInTo, setCheckInTo] = useState("");
  const [checkOutFrom, setCheckOutFrom] = useState("");
  const [checkOutTo, setCheckOutTo] = useState("");
  const [sortBy, setSortBy] = useState("newest");
  const [currentPage, setCurrentPage] = useState(1);

  // Modal State
  const [selectedBookingDetail, setSelectedBookingDetail] =
    useState<SingleBookingDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [detailModalOpen, setDetailModalOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<
    "overview" | "payment" | "stay" | "documents"
  >("overview");
  const [actionLoading, setActionLoading] = useState(false);
  const [copiedRef, setCopiedRef] = useState(false);

  // Confirmation Modals
  const [confirmCheckInOpen, setConfirmCheckInOpen] = useState(false);
  const [confirmCheckOutOpen, setConfirmCheckOutOpen] = useState(false);
  const [confirmFinalizeOpen, setConfirmFinalizeOpen] = useState(false);

  // Fetch Bookings with Server-side Pagination & Filters
  const fetchBookings = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const token =
        localStorage.getItem("ownerToken") || localStorage.getItem("token");
      const headers: Record<string, string> = {};
      if (token) headers["Authorization"] = `Bearer ${token}`;

      const params = new URLSearchParams({
        page: String(currentPage),
        limit: "10",
        sort: sortBy,
      });

      if (searchTerm.trim()) params.set("search", searchTerm.trim());
      if (selectedProperty !== "all") params.set("propertyId", selectedProperty);
      if (bookingStatusFilter !== "all")
        params.set("bookingStatus", bookingStatusFilter);
      if (paymentStatusFilter !== "all")
        params.set("paymentStatus", paymentStatusFilter);
      if (stayStatusFilter !== "all") params.set("stayStatus", stayStatusFilter);
      if (checkInFrom) params.set("checkInFrom", checkInFrom);
      if (checkInTo) params.set("checkInTo", checkInTo);
      if (checkOutFrom) params.set("checkOutFrom", checkOutFrom);
      if (checkOutTo) params.set("checkOutTo", checkOutTo);

      const res = await fetch(`/api/owner/bookings?${params.toString()}`, {
        headers,
        credentials: "include",
      });

      if (!res.ok) {
        throw new Error("Failed to load bookings");
      }

      const json = await res.json();
      setBookings(json.bookings || []);
      setProperties(json.properties || []);
      setCounts(
        json.counts || {
          total: 0,
          confirmed: 0,
          upcomingCheckIns: 0,
          checkedIn: 0,
          completed: 0,
          cancelled: 0,
        }
      );
      setPagination(
        json.pagination || {
          page: 1,
          limit: 10,
          total: 0,
          totalPages: 1,
        }
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Error fetching bookings";
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, [
    currentPage,
    sortBy,
    searchTerm,
    selectedProperty,
    bookingStatusFilter,
    paymentStatusFilter,
    stayStatusFilter,
    checkInFrom,
    checkInTo,
    checkOutFrom,
    checkOutTo,
  ]);

  useEffect(() => {
    fetchBookings();
  }, [fetchBookings]);

  // Open Booking Details in Modal
  const openBookingDetail = async (
    bookingId: string,
    initialTab: "overview" | "payment" | "stay" | "documents" = "overview"
  ) => {
    setActiveTab(initialTab);
    setDetailModalOpen(true);
    setLoadingDetail(true);
    try {
      const token =
        localStorage.getItem("ownerToken") || localStorage.getItem("token");
      const headers: Record<string, string> = {};
      if (token) headers["Authorization"] = `Bearer ${token}`;

      const res = await fetch(`/api/owner/bookings/${bookingId}`, {
        headers,
        credentials: "include",
      });

      if (!res.ok) {
        throw new Error("Failed to load booking details");
      }

      const json = await res.json();
      setSelectedBookingDetail(json.data);
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "Error loading booking details";
      alert(msg);
      setDetailModalOpen(false);
    } finally {
      setLoadingDetail(false);
    }
  };

  // Check-In Action Handler
  const handleExecuteCheckIn = async () => {
    if (!selectedBookingDetail) return;
    setActionLoading(true);
    try {
      const token =
        localStorage.getItem("ownerToken") || localStorage.getItem("token");
      const headers: Record<string, string> = {};
      if (token) headers["Authorization"] = `Bearer ${token}`;

      const res = await fetch(
        `/api/bookings/${selectedBookingDetail._id}/check-in`,
        {
          method: "POST",
          headers,
          credentials: "include",
        }
      );

      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || "Failed to mark guest check-in");
      }

      setConfirmCheckInOpen(false);
      // Reload detail and list
      openBookingDetail(selectedBookingDetail._id, "stay");
      fetchBookings();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Check-in failed";
      alert(msg);
    } finally {
      setActionLoading(false);
    }
  };

  // Check-Out Action Handler
  const handleExecuteCheckOut = async () => {
    if (!selectedBookingDetail) return;
    setActionLoading(true);
    try {
      const token =
        localStorage.getItem("ownerToken") || localStorage.getItem("token");
      const headers: Record<string, string> = {};
      if (token) headers["Authorization"] = `Bearer ${token}`;

      const res = await fetch(
        `/api/bookings/${selectedBookingDetail._id}/check-out`,
        {
          method: "POST",
          headers,
          credentials: "include",
        }
      );

      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || "Failed to mark guest checkout");
      }

      setConfirmCheckOutOpen(false);
      openBookingDetail(selectedBookingDetail._id, "stay");
      fetchBookings();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Checkout failed";
      alert(msg);
    } finally {
      setActionLoading(false);
    }
  };

  // Finalize Billing Handler
  const handleExecuteFinalizeBilling = async () => {
    if (!selectedBookingDetail) return;
    setActionLoading(true);
    try {
      const token =
        localStorage.getItem("ownerToken") || localStorage.getItem("token");
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (token) headers["Authorization"] = `Bearer ${token}`;

      const res = await fetch(
        `/api/bookings/${selectedBookingDetail._id}/finalize-billing`,
        {
          method: "POST",
          headers,
          credentials: "include",
          body: JSON.stringify({}),
        }
      );

      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || "Failed to finalize billing");
      }

      setConfirmFinalizeOpen(false);
      openBookingDetail(selectedBookingDetail._id, "stay");
      fetchBookings();
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "Billing finalization failed";
      alert(msg);
    } finally {
      setActionLoading(false);
    }
  };

  const copyBookingRef = (refText: string) => {
    navigator.clipboard.writeText(refText);
    setCopiedRef(true);
    setTimeout(() => setCopiedRef(false), 2000);
  };

  const resetFilters = () => {
    setSearchTerm("");
    setSelectedProperty("all");
    setBookingStatusFilter("all");
    setPaymentStatusFilter("all");
    setStayStatusFilter("all");
    setCheckInFrom("");
    setCheckInTo("");
    setCheckOutFrom("");
    setCheckOutTo("");
    setSortBy("newest");
    setCurrentPage(1);
  };

  const formatCurrency = (val: number) => {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 0,
    }).format(val || 0);
  };

  const formatDate = (dateStr?: string | Date) => {
    if (!dateStr) return "N/A";
    try {
      const d = new Date(dateStr);
      return d.toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
      });
    } catch {
      return String(dateStr);
    }
  };

  const formatDateTime = (dateStr?: string | Date) => {
    if (!dateStr) return "N/A";
    try {
      const d = new Date(dateStr);
      return d.toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch {
      return String(dateStr);
    }
  };

  // Status Badges
  const getBookingStatusBadge = (status: string) => {
    const s = (status || "").toLowerCase();
    if (s === "confirmed") {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
          <span>Confirmed</span>
        </span>
      );
    }
    if (s === "cancelled") {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200">
          <XCircle className="w-3.5 h-3.5 text-rose-600" />
          <span>Cancelled</span>
        </span>
      );
    }
    if (s === "completed") {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-purple-50 text-purple-700 border border-purple-200">
          <CheckCircle2 className="w-3.5 h-3.5 text-purple-600" />
          <span>Completed</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200">
        <Clock className="w-3.5 h-3.5 text-amber-600" />
        <span>Pending</span>
      </span>
    );
  };

  const getPaymentStatusBadge = (status: string) => {
    const s = (status || "").toLowerCase();
    if (s === "paid" || s === "completed") {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
          <span>Fully Paid</span>
        </span>
      );
    }
    if (s === "partially_paid") {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200">
          <Clock className="w-3.5 h-3.5 text-amber-600" />
          <span>Partially Paid</span>
        </span>
      );
    }
    if (s === "pending") {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200">
          <Clock className="w-3.5 h-3.5 text-amber-600" />
          <span>Pending</span>
        </span>
      );
    }
    if (s === "refunded") {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200">
          <RefreshCw className="w-3.5 h-3.5 text-blue-600" />
          <span>Refunded</span>
        </span>
      );
    }
    if (s === "partially_refunded") {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200">
          <RefreshCw className="w-3.5 h-3.5 text-amber-600" />
          <span>Partially Refunded</span>
        </span>
      );
    }
    if (s === "failed") {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200">
          <XCircle className="w-3.5 h-3.5 text-rose-600" />
          <span>Failed</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200">
        <AlertCircle className="w-3.5 h-3.5 text-rose-600" />
        <span>Unpaid</span>
      </span>
    );
  };

  const getStayStatusBadge = (status?: string) => {
    switch (status) {
      case "CHECKED_IN":
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-blue-50 text-blue-700 border border-blue-200">
            🏨 Checked In
          </span>
        );
      case "CHECKED_OUT":
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-purple-50 text-purple-700 border border-purple-200">
            ✓ Checked Out
          </span>
        );
      case "NO_SHOW":
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-rose-50 text-rose-700 border border-rose-200">
            ✕ No Show
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-slate-100 text-slate-600 border border-slate-200">
            ⏳ Awaiting Arrival
          </span>
        );
    }
  };

  return (
    <div className="space-y-6 pb-16">
      {/* 1. Header with Title & Action */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
            Booking Details
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Manage your reservations, guest stays and payments.
          </p>
        </div>
        <button
          onClick={() => fetchBookings()}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-xs transition-colors shadow-2xs self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          <span>Refresh Data</span>
        </button>
      </div>

      {error && (
        <div className="p-4 bg-rose-50 border border-rose-200 text-rose-700 text-sm rounded-2xl flex items-center justify-between">
          <span>{error}</span>
          <button
            onClick={() => fetchBookings()}
            className="text-xs font-bold underline hover:no-underline ml-4"
          >
            Retry
          </button>
        </div>
      )}

      {/* 2. Summary Cards (Database Backed) */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 sm:gap-4">
        <div className="bg-white rounded-2xl p-4 border border-slate-200/90 shadow-2xs">
          <p className="text-xs font-semibold text-slate-500">Total Bookings</p>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-black text-slate-900">
              {counts.total}
            </span>
            <FileText className="w-4 h-4 text-slate-400" />
          </div>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-emerald-100 shadow-2xs">
          <p className="text-xs font-semibold text-emerald-700">Confirmed</p>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-black text-emerald-700">
              {counts.confirmed}
            </span>
            <CheckCircle2 className="w-4 h-4 text-emerald-500" />
          </div>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-blue-100 shadow-2xs">
          <p className="text-xs font-semibold text-blue-700">Upcoming Check-ins</p>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-black text-blue-700">
              {counts.upcomingCheckIns}
            </span>
            <Calendar className="w-4 h-4 text-blue-500" />
          </div>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-sky-100 shadow-2xs">
          <p className="text-xs font-semibold text-sky-700">Checked-in Guests</p>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-black text-sky-700">
              {counts.checkedIn}
            </span>
            <Building2 className="w-4 h-4 text-sky-500" />
          </div>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-purple-100 shadow-2xs">
          <p className="text-xs font-semibold text-purple-700">Completed Stays</p>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-black text-purple-700">
              {counts.completed}
            </span>
            <CheckCircle2 className="w-4 h-4 text-purple-500" />
          </div>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-rose-100 shadow-2xs">
          <p className="text-xs font-semibold text-rose-700">Cancelled</p>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-black text-rose-700">
              {counts.cancelled}
            </span>
            <XCircle className="w-4 h-4 text-rose-500" />
          </div>
        </div>
      </div>

      {/* 3. Search and Multi-Filter Controls */}
      <div className="bg-white rounded-[14px] p-5 border border-slate-200/90 shadow-2xs space-y-4">
        {/* Row 1: Search & Primary Selectors */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          {/* Search Input */}
          <div className="relative md:col-span-2">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search by Booking ID, Guest Name or Phone..."
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0066CC]/20 focus:border-[#0066CC] transition-all"
            />
          </div>

          {/* Property Selector */}
          <div>
            <select
              value={selectedProperty}
              onChange={(e) => {
                setSelectedProperty(e.target.value);
                setCurrentPage(1);
              }}
              aria-label="Filter by Property"
              className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#0066CC]/20 focus:border-[#0066CC]"
            >
              <option value="all">All Properties</option>
              {properties.map((p) => (
                <option key={p._id} value={p._id}>
                  {p.name} ({p.type})
                </option>
              ))}
            </select>
          </div>

          {/* Sort By */}
          <div>
            <select
              value={sortBy}
              onChange={(e) => {
                setSortBy(e.target.value);
                setCurrentPage(1);
              }}
              aria-label="Sort Bookings"
              className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#0066CC]/20 focus:border-[#0066CC]"
            >
              <option value="newest">Sort: Newest Bookings</option>
              <option value="oldest">Sort: Oldest Bookings</option>
              <option value="checkin_asc">Sort: Upcoming Check-in</option>
              <option value="checkout_asc">Sort: Upcoming Checkout</option>
              <option value="amount_desc">Sort: Amount (High to Low)</option>
              <option value="amount_asc">Sort: Amount (Low to High)</option>
            </select>
          </div>
        </div>

        {/* Row 2: Secondary Status & Date Range Filters */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 pt-3 border-t border-slate-100">
          <div>
            <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
              Booking Status
            </label>
            <select
              value={bookingStatusFilter}
              onChange={(e) => {
                setBookingStatusFilter(e.target.value);
                setCurrentPage(1);
              }}
              aria-label="Booking Status Filter"
              className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-slate-700"
            >
              <option value="all">All Statuses</option>
              <option value="confirmed">Confirmed</option>
              <option value="pending">Pending</option>
              <option value="cancelled">Cancelled</option>
              <option value="completed">Completed</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
              Payment Status
            </label>
            <select
              value={paymentStatusFilter}
              onChange={(e) => {
                setPaymentStatusFilter(e.target.value);
                setCurrentPage(1);
              }}
              aria-label="Payment Status Filter"
              className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-slate-700"
            >
              <option value="all">All Payments</option>
              <option value="paid">Fully Paid</option>
              <option value="partially_paid">Partially Paid</option>
              <option value="pending">Pending</option>
              <option value="unpaid">Unpaid</option>
              <option value="refunded">Refunded</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
              Stay Status
            </label>
            <select
              value={stayStatusFilter}
              onChange={(e) => {
                setStayStatusFilter(e.target.value);
                setCurrentPage(1);
              }}
              aria-label="Stay Status Filter"
              className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-slate-700"
            >
              <option value="all">All Stays</option>
              <option value="NOT_CHECKED_IN">Awaiting Arrival</option>
              <option value="CHECKED_IN">Checked In</option>
              <option value="CHECKED_OUT">Checked Out</option>
              <option value="NO_SHOW">No Show</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
              Check-In From
            </label>
            <input
              type="date"
              value={checkInFrom}
              onChange={(e) => {
                setCheckInFrom(e.target.value);
                setCurrentPage(1);
              }}
              aria-label="Check-In From Date"
              className="w-full px-2 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
              Check-In To
            </label>
            <input
              type="date"
              value={checkInTo}
              onChange={(e) => {
                setCheckInTo(e.target.value);
                setCurrentPage(1);
              }}
              aria-label="Check-In To Date"
              className="w-full px-2 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700"
            />
          </div>

          <div className="flex items-end">
            <button
              onClick={resetFilters}
              className="w-full py-2 px-3 border border-slate-200 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100 transition-colors"
            >
              Reset Filters
            </button>
          </div>
        </div>
      </div>

      {/* 4. Bookings Table (Responsive) */}
      <div className="bg-white rounded-[14px] border border-slate-200/90 shadow-2xs overflow-hidden">
        {loading ? (
          <div className="py-24 text-center space-y-3">
            <RefreshCw className="w-8 h-8 animate-spin text-[#0066CC] mx-auto" />
            <p className="text-xs font-semibold text-slate-500">
              Loading authorized reservations...
            </p>
          </div>
        ) : bookings.length === 0 ? (
          <div className="py-20 text-center space-y-3 px-4">
            <Calendar className="w-12 h-12 text-slate-300 mx-auto" />
            <h3 className="text-base font-bold text-slate-800">
              No bookings found
            </h3>
            <p className="text-xs text-slate-500 max-w-sm mx-auto">
              There are no reservations matching your current search or filter
              criteria. Try clearing filters or selecting another property.
            </p>
            <button
              onClick={resetFilters}
              className="mt-2 px-4 py-2 bg-blue-50 hover:bg-blue-100 text-[#0066CC] text-xs font-bold rounded-xl transition-colors"
            >
              Clear All Filters
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider text-[11px]">
                  <th className="py-3.5 px-4">Booking ID</th>
                  <th className="py-3.5 px-4">Guest</th>
                  <th className="py-3.5 px-4">Property & Room</th>
                  <th className="py-3.5 px-4">Stay Dates</th>
                  <th className="py-3.5 px-4">Financials</th>
                  <th className="py-3.5 px-4">Booking Status</th>
                  <th className="py-3.5 px-4">Payment Status</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium text-slate-800">
                {bookings.map((b) => (
                  <tr
                    key={b._id}
                    className="hover:bg-slate-50/60 transition-colors group"
                  >
                    {/* Booking ID */}
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="font-extrabold text-slate-900 flex items-center gap-1.5">
                        <span>{b.bookingReference}</span>
                      </div>
                      <span className="text-[10px] text-slate-400 block mt-0.5">
                        {formatDate(b.createdAt)}
                      </span>
                    </td>

                    {/* Guest */}
                    <td className="py-3.5 px-4">
                      <div className="font-bold text-slate-900">{b.guestName}</div>
                      <div className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-1">
                        <Phone className="w-3 h-3 text-slate-400 shrink-0" />
                        <span>{b.guestPhone || "No phone"}</span>
                      </div>
                    </td>

                    {/* Property & Room */}
                    <td className="py-3.5 px-4">
                      <div className="font-bold text-slate-900 line-clamp-1">
                        {b.propertyName}
                      </div>
                      <div className="text-[11px] text-slate-500 line-clamp-1 mt-0.5">
                        {b.roomName} • {b.guests} guests
                      </div>
                    </td>

                    {/* Stay Dates */}
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="flex items-center gap-1 text-slate-700 font-semibold">
                        <span>{formatDate(b.checkin)}</span>
                        <span className="text-slate-400">→</span>
                        <span>{formatDate(b.checkout)}</span>
                      </div>
                      <div className="mt-1 flex items-center gap-1.5">
                        <span className="text-[11px] text-slate-500">
                          {b.nights} {b.nights === 1 ? "night" : "nights"}
                        </span>
                        {getStayStatusBadge(b.stayStatus)}
                      </div>
                    </td>

                    {/* Financials */}
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="font-extrabold text-slate-900">
                        {formatCurrency(b.totalPrice)}
                      </div>
                      <div className="text-[11px] mt-0.5 flex items-center gap-2">
                        <span className="text-emerald-700 font-semibold">
                          Paid: {formatCurrency(b.totalPaid)}
                        </span>
                        {b.outstandingAmount > 0 && (
                          <span className="text-amber-700 font-semibold">
                            Due: {formatCurrency(b.outstandingAmount)}
                          </span>
                        )}
                      </div>
                    </td>

                    {/* Booking Status */}
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      {getBookingStatusBadge(b.bookingStatus)}
                    </td>

                    {/* Payment Status */}
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      {getPaymentStatusBadge(b.paymentStatus)}
                    </td>

                    {/* Actions */}
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => openBookingDetail(b._id, "overview")}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-200 hover:border-blue-400 bg-white hover:bg-blue-50 text-slate-700 hover:text-blue-700 font-semibold text-xs flex items-center gap-1 transition-colors shadow-2xs"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>View</span>
                        </button>

                        <button
                          onClick={() => openBookingDetail(b._id, "payment")}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-200 hover:border-emerald-400 bg-white hover:bg-emerald-50 text-slate-700 hover:text-emerald-700 font-semibold text-xs flex items-center gap-1 transition-colors shadow-2xs"
                        >
                          <CreditCard className="w-3.5 h-3.5" />
                          <span>Payments</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* 5. Pagination Bar */}
        {!loading && bookings.length > 0 && (
          <div className="p-4 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-3 bg-slate-50/50">
            <span className="text-xs text-slate-500 font-medium">
              Showing {(pagination.page - 1) * pagination.limit + 1} to{" "}
              {Math.min(pagination.page * pagination.limit, pagination.total)} of{" "}
              {pagination.total} reservations
            </span>

            <div className="flex items-center gap-1">
              <button
                disabled={pagination.page <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1 transition-colors"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Previous</span>
              </button>

              <span className="px-3 py-1.5 text-xs font-bold text-slate-800">
                Page {pagination.page} of {pagination.totalPages}
              </span>

              <button
                disabled={pagination.page >= pagination.totalPages}
                onClick={() =>
                  setCurrentPage((p) => Math.min(pagination.totalPages, p + 1))
                }
                className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1 transition-colors"
              >
                <span>Next</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* =========================================================================
          6. COMPREHENSIVE 4-TAB BOOKING DETAIL MODAL
         ========================================================================= */}
      {detailModalOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white w-full max-w-4xl rounded-[14px] border border-slate-200 shadow-2xl overflow-hidden max-h-[92vh] flex flex-col animate-in fade-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-[#0066CC]/10 text-[#0066CC] flex items-center justify-center font-black">
                  <Receipt className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-base font-extrabold text-slate-900 tracking-tight">
                      Reservation{" "}
                      {selectedBookingDetail?.bookingReference || "..."}
                    </h2>
                    {selectedBookingDetail && (
                      <button
                        onClick={() =>
                          copyBookingRef(selectedBookingDetail.bookingReference)
                        }
                        className="text-slate-400 hover:text-blue-600 transition-colors p-1"
                        title="Copy Booking ID"
                      >
                        {copiedRef ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    )}
                  </div>
                  <p className="text-xs text-slate-500">
                    Booked on{" "}
                    {formatDate(selectedBookingDetail?.createdAt)} •{" "}
                    {selectedBookingDetail?.overview.property.name}
                  </p>
                </div>
              </div>

              <button
                onClick={() => setDetailModalOpen(false)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 flex items-center justify-center transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* 4 Navigation Tabs */}
            <div className="flex items-center gap-1 px-5 border-b border-slate-200 bg-white">
              <button
                onClick={() => setActiveTab("overview")}
                className={`py-3 px-3.5 text-xs font-bold border-b-2 flex items-center gap-2 transition-all ${
                  activeTab === "overview"
                    ? "border-[#0066CC] text-[#0066CC]"
                    : "border-transparent text-slate-500 hover:text-slate-800"
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
                <span>1. Booking Overview</span>
              </button>

              <button
                onClick={() => setActiveTab("payment")}
                className={`py-3 px-3.5 text-xs font-bold border-b-2 flex items-center gap-2 transition-all ${
                  activeTab === "payment"
                    ? "border-[#0066CC] text-[#0066CC]"
                    : "border-transparent text-slate-500 hover:text-slate-800"
                }`}
              >
                <CreditCard className="w-3.5 h-3.5" />
                <span>2. Payment Details</span>
              </button>

              <button
                onClick={() => setActiveTab("stay")}
                className={`py-3 px-3.5 text-xs font-bold border-b-2 flex items-center gap-2 transition-all ${
                  activeTab === "stay"
                    ? "border-[#0066CC] text-[#0066CC]"
                    : "border-transparent text-slate-500 hover:text-slate-800"
                }`}
              >
                <Building2 className="w-3.5 h-3.5" />
                <span>3. Stay Management</span>
              </button>

              <button
                onClick={() => setActiveTab("documents")}
                className={`py-3 px-3.5 text-xs font-bold border-b-2 flex items-center gap-2 transition-all ${
                  activeTab === "documents"
                    ? "border-[#0066CC] text-[#0066CC]"
                    : "border-transparent text-slate-500 hover:text-slate-800"
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                <span>4. Documents</span>
              </button>
            </div>

            {/* Modal Content Body */}
            <div className="p-6 overflow-y-auto flex-1 space-y-6">
              {loadingDetail || !selectedBookingDetail ? (
                <div className="py-20 text-center space-y-3">
                  <RefreshCw className="w-8 h-8 animate-spin text-[#0066CC] mx-auto" />
                  <p className="text-xs font-semibold text-slate-500">
                    Retrieving authorized reservation records...
                  </p>
                </div>
              ) : (
                <>
                  {/* TAB 1: BOOKING OVERVIEW */}
                  {activeTab === "overview" && (
                    <div className="space-y-6">
                      {/* Property & Stay Summary Grid */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="bg-slate-50 rounded-2xl p-4 border border-slate-200/80 space-y-3">
                          <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                            Property Details
                          </h4>
                          <div>
                            <div className="text-sm font-extrabold text-slate-900">
                              {selectedBookingDetail.overview.property.name}
                            </div>
                            <span className="inline-block mt-1 px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-blue-100 text-[#0066CC]">
                              {selectedBookingDetail.overview.property.type}
                            </span>
                          </div>
                          <div className="text-xs text-slate-600 flex items-start gap-1.5">
                            <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                            <span>
                              {selectedBookingDetail.overview.property.address ||
                                selectedBookingDetail.overview.property.city ||
                                "Address provided on booking"}
                            </span>
                          </div>
                          {selectedBookingDetail.overview.property.contactPhone && (
                            <div className="text-xs text-slate-600 flex items-center gap-1.5">
                              <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              <span>
                                Host Phone:{" "}
                                {selectedBookingDetail.overview.property.contactPhone}
                              </span>
                            </div>
                          )}
                        </div>

                        <div className="bg-slate-50 rounded-2xl p-4 border border-slate-200/80 space-y-3">
                          <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                            Room & Occupancy
                          </h4>
                          <div>
                            <div className="text-sm font-extrabold text-slate-900">
                              {selectedBookingDetail.overview.room.name}
                            </div>
                            <span className="text-xs text-slate-500">
                              {selectedBookingDetail.overview.room.bedType}
                            </span>
                          </div>
                          <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-200/60 text-center">
                            <div className="bg-white p-2 rounded-xl border border-slate-200/70">
                              <span className="text-[10px] text-slate-400 block font-bold">
                                NIGHTS
                              </span>
                              <span className="text-sm font-black text-slate-800">
                                {selectedBookingDetail.overview.schedule.nights}
                              </span>
                            </div>
                            <div className="bg-white p-2 rounded-xl border border-slate-200/70">
                              <span className="text-[10px] text-slate-400 block font-bold">
                                GUESTS
                              </span>
                              <span className="text-sm font-black text-slate-800">
                                {selectedBookingDetail.overview.schedule.guests}
                              </span>
                            </div>
                            <div className="bg-white p-2 rounded-xl border border-slate-200/70">
                              <span className="text-[10px] text-slate-400 block font-bold">
                                STATUS
                              </span>
                              <span className="text-xs font-bold text-emerald-700">
                                {selectedBookingDetail.bookingStatus.toUpperCase()}
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Guest Operational Details */}
                      <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-2xs space-y-4">
                        <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
                          <Users className="w-3.5 h-3.5" />
                          <span>Guest Information (Stay Management)</span>
                        </h4>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                          <div>
                            <span className="text-[11px] font-semibold text-slate-400 block">
                              Primary Guest
                            </span>
                            <span className="text-sm font-bold text-slate-900">
                              {selectedBookingDetail.overview.guest.name}
                            </span>
                          </div>

                          <div>
                            <span className="text-[11px] font-semibold text-slate-400 block">
                              Contact Number
                            </span>
                            <span className="text-sm font-bold text-slate-900 flex items-center gap-1">
                              <Phone className="w-3 h-3 text-slate-400" />
                              {selectedBookingDetail.overview.guest.phone || "N/A"}
                            </span>
                          </div>

                          <div>
                            <span className="text-[11px] font-semibold text-slate-400 block">
                              Email Address
                            </span>
                            <span className="text-xs font-bold text-slate-900 truncate flex items-center gap-1">
                              <Mail className="w-3 h-3 text-slate-400" />
                              {selectedBookingDetail.overview.guest.email || "N/A"}
                            </span>
                          </div>
                        </div>

                        {selectedBookingDetail.overview.guest.specialRequests && (
                          <div className="mt-3 p-3 bg-amber-50/70 rounded-xl border border-amber-200 text-xs text-amber-900">
                            <span className="font-bold block mb-0.5">
                              Special Requests:
                            </span>
                            {selectedBookingDetail.overview.guest.specialRequests}
                          </div>
                        )}
                      </div>

                      {/* Dates and Times */}
                      <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-2xs space-y-4">
                        <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
                          <Calendar className="w-3.5 h-3.5" />
                          <span>Schedule & Check-in / Checkout Timings</span>
                        </h4>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                            <span className="text-[11px] font-bold text-blue-700 block uppercase tracking-wider">
                              Scheduled Arrival
                            </span>
                            <div className="text-base font-extrabold text-slate-900 mt-1">
                              {formatDate(
                                selectedBookingDetail.overview.schedule.checkinDate
                              )}
                            </div>
                            <span className="text-xs text-slate-500 mt-0.5 block">
                              From{" "}
                              {selectedBookingDetail.overview.schedule.checkInTime}
                            </span>
                          </div>

                          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                            <span className="text-[11px] font-bold text-purple-700 block uppercase tracking-wider">
                              Scheduled Departure
                            </span>
                            <div className="text-base font-extrabold text-slate-900 mt-1">
                              {formatDate(
                                selectedBookingDetail.overview.schedule.checkoutDate
                              )}
                            </div>
                            <span className="text-xs text-slate-500 mt-0.5 block">
                              Until{" "}
                              {selectedBookingDetail.overview.schedule.checkOutTime}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* TAB 2: PAYMENT DETAILS */}
                  {activeTab === "payment" && (
                    <div className="space-y-6">
                      {/* Financial 4 Summary Cards */}
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
                          <span className="text-[11px] font-semibold text-slate-500 block">
                            Total Booking
                          </span>
                          <span className="text-lg font-black text-slate-900 mt-1 block">
                            {formatCurrency(
                              selectedBookingDetail.payment.summary.totalAmount
                            )}
                          </span>
                        </div>

                        <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-100">
                          <span className="text-[11px] font-semibold text-emerald-700 block">
                            Amount Received
                          </span>
                          <span className="text-lg font-black text-emerald-700 mt-1 block">
                            {formatCurrency(
                              selectedBookingDetail.payment.summary.amountReceived
                            )}
                          </span>
                        </div>

                        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-100">
                          <span className="text-[11px] font-semibold text-amber-700 block">
                            Outstanding Due
                          </span>
                          <span className="text-lg font-black text-amber-700 mt-1 block">
                            {formatCurrency(
                              selectedBookingDetail.payment.summary.outstandingAmount
                            )}
                          </span>
                        </div>

                        <div className="p-4 rounded-2xl bg-blue-50 border border-blue-100">
                          <span className="text-[11px] font-semibold text-blue-700 block">
                            Refunded Amount
                          </span>
                          <span className="text-lg font-black text-blue-700 mt-1 block">
                            {formatCurrency(
                              selectedBookingDetail.payment.summary.refundedAmount
                            )}
                          </span>
                        </div>
                      </div>

                      {/* Payment Arrangement Banner */}
                      <div className="p-4 rounded-2xl bg-gradient-to-r from-blue-50 to-indigo-50 border border-blue-200 flex items-center justify-between">
                        <div>
                          <span className="text-[11px] font-bold text-blue-700 uppercase tracking-wider block">
                            Payment Arrangement
                          </span>
                          <span className="text-sm font-extrabold text-slate-900">
                            {selectedBookingDetail.payment.arrangement.label}
                          </span>
                        </div>
                        {getPaymentStatusBadge(selectedBookingDetail.payment.status)}
                      </div>

                      {/* Authoritative Financial Breakdown */}
                      <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-2xs space-y-3">
                        <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                          Authoritative Financial Breakdown
                        </h4>
                        <div className="divide-y divide-slate-100 text-xs">
                          <div className="py-2.5 flex justify-between">
                            <span className="text-slate-600">
                              Accommodation / Room Charges
                            </span>
                            <span className="font-bold text-slate-800">
                              {formatCurrency(
                                selectedBookingDetail.payment.breakdown.basePrice
                              )}
                            </span>
                          </div>

                          {selectedBookingDetail.payment.breakdown.roomItems &&
                            selectedBookingDetail.payment.breakdown.roomItems.length > 1 && (
                              <div className="py-2.5">
                                <span className="text-slate-600 block mb-1">
                                  Room Charges (itemized)
                                </span>
                                <div className="space-y-1">
                                  {selectedBookingDetail.payment.breakdown.roomItems.map(
                                    (item, idx) => (
                                      <div
                                        key={idx}
                                        className="flex justify-between text-slate-500"
                                      >
                                        <span>
                                          {item.roomName || item.name || "Room"} —{" "}
                                          {formatCurrency(Number(item.nightlyRate || 0))} ×{" "}
                                          {item.roomCount || 1} × {item.nights || 1} night
                                          {(item.nights || 1) > 1 ? "s" : ""}
                                        </span>
                                        <span>{formatCurrency(Number(item.amount || 0))}</span>
                                      </div>
                                    )
                                  )}
                                </div>
                              </div>
                            )}

                          <div className="py-2.5 flex justify-between">
                            <span className="text-slate-600">
                              Accommodation Taxes &amp; Charges
                            </span>
                            <span className="font-bold text-slate-800">
                              {formatCurrency(
                                selectedBookingDetail.payment.breakdown.taxes
                              )}
                            </span>
                          </div>

                          {selectedBookingDetail.payment.breakdown.taxBreakdown?.components &&
                            selectedBookingDetail.payment.breakdown.taxBreakdown.components.length > 0 && (
                              <div className="py-2 pl-4 space-y-1">
                                {selectedBookingDetail.payment.breakdown.taxBreakdown.components.map(
                                  (component, idx) => (
                                    <div
                                      key={idx}
                                      className="flex justify-between text-slate-500"
                                    >
                                      <span>
                                        {component.label} ({component.rate}%)
                                      </span>
                                      <span>
                                        {formatCurrency(Number(component.taxAmount || 0))}
                                      </span>
                                    </div>
                                  )
                                )}
                              </div>
                            )}

                          {Number(selectedBookingDetail.payment.breakdown.discountAmount || 0) > 0 && (
                            <div className="py-2.5 flex justify-between text-emerald-700">
                              <span>Discount</span>
                              <span className="font-bold">
                                -{formatCurrency(
                                  Number(selectedBookingDetail.payment.breakdown.discountAmount)
                                )}
                              </span>
                            </div>
                          )}

                          <div className="py-2.5 flex justify-between">
                            <span className="text-slate-600">
                              Platform / Service Fee
                            </span>
                            <span className="font-bold text-slate-800">
                              {formatCurrency(
                                selectedBookingDetail.payment.breakdown.platformFee
                              )}
                            </span>
                          </div>

                          <div className="py-3 flex justify-between text-sm font-extrabold text-slate-900 border-t-2 border-slate-200">
                            <span>Total Booking Amount</span>
                            <span>
                              {formatCurrency(
                                selectedBookingDetail.payment.breakdown.totalPrice
                              )}
                            </span>
                          </div>

                          <div className="py-2.5 flex justify-between text-emerald-700 font-semibold">
                            <span>Online Amount Received (Cashfree Verified)</span>
                            <span>
                              +{" "}
                              {formatCurrency(
                                selectedBookingDetail.payment.breakdown.onlineReceived
                              )}
                            </span>
                          </div>

                          {selectedBookingDetail.payment.breakdown.propertyReceived >
                            0 && (
                            <div className="py-2.5 flex justify-between text-emerald-700 font-semibold">
                              <span>Amount Recorded at Property</span>
                              <span>
                                +{" "}
                                {formatCurrency(
                                  selectedBookingDetail.payment.breakdown
                                    .propertyReceived
                                )}
                              </span>
                            </div>
                          )}

                          <div className="py-3 flex justify-between text-sm font-extrabold text-amber-700 border-t border-slate-200">
                            <span>Outstanding Balance Due</span>
                            <span>
                              {formatCurrency(
                                selectedBookingDetail.payment.breakdown
                                  .outstandingAmount
                              )}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Payment Transactions & Cashfree Order Details */}
                      <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-2xs space-y-3">
                        <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider flex items-center justify-between">
                          <span>Gateway Transactions & References</span>
                          <span className="text-[10px] text-slate-400 font-medium">
                            Authorized Operational References Only
                          </span>
                        </h4>

                        {selectedBookingDetail.payment.transactions.length === 0 ? (
                          <p className="text-xs text-slate-400 py-3 text-center">
                            No online payment gateway transactions recorded for this
                            booking.
                          </p>
                        ) : (
                          <div className="space-y-2">
                            {selectedBookingDetail.payment.transactions.map(
                              (t, idx) => (
                                <div
                                  key={idx}
                                  className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-2"
                                >
                                  <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-2">
                                      <span className="font-extrabold text-slate-800">
                                        {t.gateway}
                                      </span>
                                      <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-200 text-slate-700">
                                        {t.method}
                                      </span>
                                    </div>
                                    <span className="font-black text-slate-900">
                                      {formatCurrency(t.amount)}
                                    </span>
                                  </div>

                                  <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-500 pt-2 border-t border-slate-200/60">
                                    <div>
                                      <span className="font-semibold text-slate-400 block">
                                        Cashfree Order ID:
                                      </span>
                                      <span className="font-mono text-slate-700">
                                        {t.orderId}
                                      </span>
                                    </div>
                                    <div>
                                      <span className="font-semibold text-slate-400 block">
                                        Transaction Reference:
                                      </span>
                                      <span className="font-mono text-slate-700">
                                        {t.transactionId}
                                      </span>
                                    </div>
                                    <div>
                                      <span className="font-semibold text-slate-400 block">
                                        Date & Time:
                                      </span>
                                      <span>{formatDateTime(t.timestamp)}</span>
                                    </div>
                                    <div>
                                      <span className="font-semibold text-slate-400 block">
                                        Verification Status:
                                      </span>
                                      <span className="font-bold text-emerald-700">
                                        {t.status}
                                      </span>
                                    </div>
                                  </div>
                                </div>
                              )
                            )}
                          </div>
                        )}
                      </div>

                      {/* Settlement Readiness Notice (Step 4 / Step 5 Bridge) */}
                      <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex items-start gap-3">
                        <Info className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                        <div className="text-xs space-y-0.5">
                          <div className="font-bold text-slate-800">
                            Owner Settlement Status
                          </div>
                          <p className="text-slate-500">
                            {selectedBookingDetail.payment.settlement.message}
                          </p>
                          <p className="text-[11px] text-slate-400">
                            {selectedBookingDetail.payment.settlement.notice}
                          </p>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* TAB 3: STAY MANAGEMENT */}
                  {activeTab === "stay" && (
                    <div className="space-y-6">
                      {/* Stay Status Overview */}
                      <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-2xs space-y-4">
                        <div className="flex items-center justify-between">
                          <div>
                            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
                              Current Stay Status
                            </span>
                            <div className="mt-1">
                              {getStayStatusBadge(
                                selectedBookingDetail.stay.stayStatus
                              )}
                            </div>
                          </div>

                          <div>
                            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block text-right">
                              Billing Status
                            </span>
                            <span className="inline-block mt-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-slate-100 text-slate-700 border border-slate-200">
                              {selectedBookingDetail.stay.billingStatus}
                            </span>
                          </div>
                        </div>

                        {/* Timestamps */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-slate-100">
                          <div className="p-3 bg-slate-50 rounded-xl border border-slate-200/80">
                            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                              Actual Check-in Timestamp
                            </span>
                            <span className="text-xs font-bold text-slate-800 mt-1 block">
                              {selectedBookingDetail.stay.actualCheckInAt
                                ? formatDateTime(
                                    selectedBookingDetail.stay.actualCheckInAt
                                  )
                                : "Not checked in yet"}
                            </span>
                          </div>

                          <div className="p-3 bg-slate-50 rounded-xl border border-slate-200/80">
                            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                              Actual Checkout Timestamp
                            </span>
                            <span className="text-xs font-bold text-slate-800 mt-1 block">
                              {selectedBookingDetail.stay.actualCheckOutAt
                                ? formatDateTime(
                                    selectedBookingDetail.stay.actualCheckOutAt
                                  )
                                : "Not checked out yet"}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Outstanding Balance Alert on Stay */}
                      {selectedBookingDetail.stay.outstandingBalance > 0 && (
                        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 flex items-start gap-3">
                          <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                          <div className="text-xs">
                            <div className="font-extrabold text-amber-900">
                              Outstanding Amount of{" "}
                              {formatCurrency(
                                selectedBookingDetail.stay.outstandingBalance
                              )}{" "}
                              Remaining
                            </div>
                            <p className="text-amber-700 mt-0.5">
                              Please collect this balance from the guest before or
                              during checkout. Marking checkout does not
                              automatically record funds as collected.
                            </p>
                          </div>
                        </div>
                      )}

                      {/* Stay Action Controls */}
                      <div className="bg-slate-50 rounded-2xl p-5 border border-slate-200 space-y-4">
                        <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                          Authorized Stay Operations
                        </h4>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          {/* 1. Mark Check-In */}
                          <button
                            disabled={
                              !selectedBookingDetail.stay.canCheckIn ||
                              actionLoading
                            }
                            onClick={() => setConfirmCheckInOpen(true)}
                            className="p-3.5 rounded-xl border border-blue-200 bg-white hover:bg-blue-50 text-[#0066CC] font-bold text-xs disabled:opacity-40 disabled:cursor-not-allowed flex flex-col items-center justify-center gap-1.5 transition-all shadow-2xs"
                          >
                            <Building2 className="w-4 h-4" />
                            <span>Mark Check-In</span>
                          </button>

                          {/* 2. Mark Check-Out */}
                          <button
                            disabled={
                              !selectedBookingDetail.stay.canCheckOut ||
                              actionLoading
                            }
                            onClick={() => setConfirmCheckOutOpen(true)}
                            className="p-3.5 rounded-xl border border-purple-200 bg-white hover:bg-purple-50 text-purple-700 font-bold text-xs disabled:opacity-40 disabled:cursor-not-allowed flex flex-col items-center justify-center gap-1.5 transition-all shadow-2xs"
                          >
                            <CheckCircle2 className="w-4 h-4" />
                            <span>Mark Checkout</span>
                          </button>

                          {/* 3. Finalize Billing */}
                          <button
                            disabled={
                              !selectedBookingDetail.stay.canFinalizeBilling ||
                              actionLoading
                            }
                            onClick={() => setConfirmFinalizeOpen(true)}
                            className="p-3.5 rounded-xl border border-emerald-200 bg-white hover:bg-emerald-50 text-emerald-700 font-bold text-xs disabled:opacity-40 disabled:cursor-not-allowed flex flex-col items-center justify-center gap-1.5 transition-all shadow-2xs"
                          >
                            <Receipt className="w-4 h-4" />
                            <span>Finalize Billing</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* TAB 4: DOCUMENTS */}
                  {activeTab === "documents" && (
                    <div className="space-y-4">
                      {/* Document 1: Booking Voucher */}
                      <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-2xs flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-xl bg-blue-50 text-[#0066CC] flex items-center justify-center">
                            <FileText className="w-5 h-5" />
                          </div>
                          <div>
                            <div className="text-xs font-bold text-slate-900">
                              Booking Confirmation Voucher
                            </div>
                            <span className="text-[11px] text-slate-500 block">
                              Reference:{" "}
                              {selectedBookingDetail.documents.voucher
                                ?.documentNumber ||
                                selectedBookingDetail.bookingReference}
                            </span>
                          </div>
                        </div>

                        {selectedBookingDetail.documents.voucher?.downloadUrl ? (
                          <a
                            href={
                              selectedBookingDetail.documents.voucher.downloadUrl
                            }
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-3 py-2 rounded-xl bg-[#0066CC] hover:bg-blue-700 text-white font-bold text-xs flex items-center gap-1.5 transition-colors shadow-2xs"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>Download PDF</span>
                          </a>
                        ) : (
                          <span className="text-xs text-slate-400 font-semibold">
                            Generated at Booking
                          </span>
                        )}
                      </div>

                      {/* Document 2: Final Stay Invoice */}
                      <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-2xs flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-xl bg-purple-50 text-purple-700 flex items-center justify-center">
                            <Receipt className="w-5 h-5" />
                          </div>
                          <div>
                            <div className="text-xs font-bold text-slate-900">
                              Final Stay Tax Invoice
                            </div>
                            <span className="text-[11px] text-slate-500 block">
                              {selectedBookingDetail.documents.invoice
                                ?.documentNumber ||
                                "Requires billing finalization"}
                            </span>
                          </div>
                        </div>

                        {selectedBookingDetail.documents.invoice?.downloadUrl ? (
                          <a
                            href={
                              selectedBookingDetail.documents.invoice.downloadUrl
                            }
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-3 py-2 rounded-xl bg-purple-700 hover:bg-purple-800 text-white font-bold text-xs flex items-center gap-1.5 transition-colors shadow-2xs"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>Download Invoice</span>
                          </a>
                        ) : (
                          <div className="text-right">
                            <span className="text-xs font-semibold text-slate-400 block">
                              Not Finalized
                            </span>
                            <span className="text-[10px] text-slate-400">
                              Available after checkout & finalization
                            </span>
                          </div>
                        )}
                      </div>

                      {selectedBookingDetail.documents.invoiceNotice && (
                        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 flex items-center gap-2">
                          <Info className="w-4 h-4 text-slate-400 shrink-0" />
                          <span>
                            {selectedBookingDetail.documents.invoiceNotice}
                          </span>
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Modal Footer */}
            <div className="p-4 border-t border-slate-100 bg-slate-50/50 flex items-center justify-between">
              <span className="text-xs text-slate-400">
                Yatra Expertz Owner Portal • Secure Reservation Access
              </span>
              <button
                onClick={() => setDetailModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold text-xs transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          7. CONFIRMATION MODALS (CHECK-IN, CHECKOUT, FINALIZE)
         ========================================================================= */}
      {/* Confirm Check-In Modal */}
      {confirmCheckInOpen && selectedBookingDetail && (
        <div className="fixed inset-0 z-60 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-[14px] max-w-md w-full p-6 border border-slate-200 shadow-2xl space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-blue-50 text-[#0066CC] flex items-center justify-center">
              <Building2 className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-slate-900">
                Confirm Guest Check-In
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                Are you sure you want to mark guest arrival for{" "}
                <strong>{selectedBookingDetail.overview.guest.name}</strong> at{" "}
                <strong>{selectedBookingDetail.overview.property.name}</strong>?
              </p>
            </div>
            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs text-slate-600 space-y-1">
              <div>
                Booking ID: {selectedBookingDetail.bookingReference}
              </div>
              <div>
                Arrival Scheduled:{" "}
                {formatDate(selectedBookingDetail.overview.schedule.checkinDate)}
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                disabled={actionLoading}
                onClick={() => setConfirmCheckInOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-slate-700 font-bold text-xs hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                disabled={actionLoading}
                onClick={handleExecuteCheckIn}
                className="px-4 py-2 rounded-xl bg-[#0066CC] hover:bg-blue-700 text-white font-bold text-xs flex items-center gap-1.5"
              >
                {actionLoading && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                <span>Confirm Check-In</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Checkout Modal */}
      {confirmCheckOutOpen && selectedBookingDetail && (
        <div className="fixed inset-0 z-60 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-[14px] max-w-md w-full p-6 border border-slate-200 shadow-2xl space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-purple-50 text-purple-700 flex items-center justify-center">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-slate-900">
                Confirm Guest Checkout
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                Marking checkout indicates the guest has vacated the room.
              </p>
            </div>

            {selectedBookingDetail.stay.outstandingBalance > 0 && (
              <div className="p-3.5 bg-amber-50 rounded-xl border border-amber-200 text-xs text-amber-800 space-y-1">
                <span className="font-bold block">Outstanding Balance Warning:</span>
                <span>
                  Guest still has an outstanding balance of{" "}
                  <strong>
                    {formatCurrency(selectedBookingDetail.stay.outstandingBalance)}
                  </strong>
                  . Please verify payment before confirming departure.
                </span>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                disabled={actionLoading}
                onClick={() => setConfirmCheckOutOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-slate-700 font-bold text-xs hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                disabled={actionLoading}
                onClick={handleExecuteCheckOut}
                className="px-4 py-2 rounded-xl bg-purple-700 hover:bg-purple-800 text-white font-bold text-xs flex items-center gap-1.5"
              >
                {actionLoading && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                <span>Confirm Checkout</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Finalize Billing Modal */}
      {confirmFinalizeOpen && selectedBookingDetail && (
        <div className="fixed inset-0 z-60 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-[14px] max-w-md w-full p-6 border border-slate-200 shadow-2xl space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
              <Receipt className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-slate-900">
                Finalize Stay Billing & Generate Invoice
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                This will finalize the stay charges, create an immutable tax
                invoice PDF, and make it available for download.
              </p>
            </div>
            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs text-slate-700 flex justify-between font-semibold">
              <span>Total Invoiced Amount:</span>
              <span className="font-bold">
                {formatCurrency(selectedBookingDetail.payment.summary.totalAmount)}
              </span>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                disabled={actionLoading}
                onClick={() => setConfirmFinalizeOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-slate-700 font-bold text-xs hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                disabled={actionLoading}
                onClick={handleExecuteFinalizeBilling}
                className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs flex items-center gap-1.5"
              >
                {actionLoading && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                <span>Finalize & Create Invoice</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
