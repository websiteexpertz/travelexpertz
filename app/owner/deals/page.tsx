"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  Building2,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  Edit3,
  ExternalLink,
  Eye,
  History,
  Loader2,
  MapPin,
  PauseCircle,
  PlayCircle,
  Plus,
  RefreshCw,
  Search,
  Tags,
  Trash2,
  X,
} from "lucide-react";

interface OwnerPropertyItem {
  _id: string;
  referenceId: string;
  name: string;
  type: "hotel" | "homestay";
  propertyType: string;
  location: string;
  image: string;
  price: number;
  status: string;
  active: boolean;
  isEligibleForPublicDeals: boolean;
  dealsCount: number;
  activeDeal: OwnerDealItem | null;
  scheduledDeal: OwnerDealItem | null;
  primaryDeal: OwnerDealItem | null;
}

interface OwnerDealItem {
  _id: string;
  propertyId: string;
  propertyType: "hotel" | "homestay";
  propertyName: string;
  propertyLocation: string;
  propertyImage: string;
  isPropertyEligible: boolean;
  title: string;
  description?: string;
  additionalTerms?: string;
  roomScope: "all" | "selected";
  applicableRoomIds: string[];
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
  minimumNights?: number | null;
  applicableDays: "all" | "weekdays" | "weekends";
  maximumBookings?: number | null;
  usedBookings: number;
  publicationStatus: "draft" | "published" | "paused";
  computedStatus:
    | "active"
    | "scheduled"
    | "expired"
    | "paused"
    | "draft"
    | "disabled"
    | "pending_approval"
    | "rejected";
  adminDisabled?: boolean;
  adminDisabledReason?: string;
}

interface AssociatedBooking {
  _id: string;
  bookingReference: string;
  guestName: string;
  checkin: string;
  checkout: string;
  rooms: number;
  nights: number;
  totalPrice: number;
  discountAmount: number;
  bookingStatus: string;
  paymentStatus: string;
}

const formatInr = (value: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(Math.max(0, Math.round(value)));

function formatShortDate(dateStr: string) {
  if (!dateStr) return "—";
  const [y, m, d] = dateStr.split("-").map(Number);
  if (!y || !m || !d) return dateStr;
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

function discountLabel(
  deal: Pick<OwnerDealItem, "discountType" | "discountValue" | "freeNightConfig">,
) {
  if (deal.discountType === "free_night" && deal.freeNightConfig) {
    const fn = deal.freeNightConfig.freeNights;
    return `${fn} ${fn === 1 ? "NIGHT" : "NIGHTS"} FREE`;
  }
  return deal.discountType === "percentage"
    ? `${Math.round(deal.discountValue)}% OFF`
    : `${formatInr(deal.discountValue)} OFF / night`;
}

function statusBadgeClasses(status: OwnerDealItem["computedStatus"]) {
  switch (status) {
    case "active":
      return "bg-emerald-50 text-[#15803D] border-emerald-200";
    case "scheduled":
      return "bg-violet-50 text-[#7C3AED] border-violet-200";
    case "paused":
      return "bg-amber-50 text-[#D97706] border-amber-200";
    case "expired":
      return "bg-slate-100 text-[#64748B] border-slate-200";
    case "disabled":
    case "rejected":
      return "bg-red-50 text-[#DC2626] border-red-200";
    default:
      return "bg-slate-100 text-slate-600 border-slate-200";
  }
}

function OwnerDealsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialTab = searchParams.get("tab") === "deals" ? "deals" : "properties";

  const [activeTab, setActiveTab] = useState<"properties" | "deals">(initialTab);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);

  const [stats, setStats] = useState({
    totalProperties: 0,
    activeDeals: 0,
    scheduledDeals: 0,
    expiredDeals: 0,
  });
  const [properties, setProperties] = useState<OwnerPropertyItem[]>([]);
  const [deals, setDeals] = useState<OwnerDealItem[]>([]);

  // Property filters
  const [propSearch, setPropSearch] = useState("");
  const [propFilter, setPropFilter] = useState<
    "all" | "hotel" | "homestay" | "with_active" | "without_active" | "with_scheduled"
  >("all");

  // My Deals filters
  const [dealStatusFilter, setDealStatusFilter] = useState<
    "all" | "active" | "scheduled" | "expired" | "paused" | "draft"
  >("all");
  const [dealTypeFilter, setDealTypeFilter] = useState<
    "all" | "percentage" | "fixed" | "free_night"
  >("all");

  // Renew modal
  const [renewTarget, setRenewTarget] = useState<OwnerDealItem | null>(null);
  const [renewBookingStart, setRenewBookingStart] = useState("");
  const [renewBookingEnd, setRenewBookingEnd] = useState("");
  const [renewStayStart, setRenewStayStart] = useState("");
  const [renewStayEnd, setRenewStayEnd] = useState("");
  const [renewError, setRenewError] = useState("");

  // Details & Bookings modal
  const [detailsTarget, setDetailsTarget] = useState<OwnerDealItem | null>(null);
  const [detailsBookings, setDetailsBookings] = useState<AssociatedBooking[]>([]);
  const [detailsLoading, setDetailsLoading] = useState(false);

  const authHeaders = () => {
    const token =
      localStorage.getItem("ownerToken") || localStorage.getItem("token");
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (token) headers["Authorization"] = `Bearer ${token}`;
    return headers;
  };

  const fetchDealsData = useCallback(async () => {
    setLoading(true);
    setErrorMsg("");
    try {
      const res = await fetch("/api/owner/deals", {
        headers: authHeaders(),
        credentials: "include",
        cache: "no-store",
      });
      if (res.status === 401) {
        router.push("/owner/auth/login");
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Unable to load deals.");
        return;
      }
      setStats(
        data.stats || {
          totalProperties: 0,
          activeDeals: 0,
          scheduledDeals: 0,
          expiredDeals: 0,
        },
      );
      setProperties(Array.isArray(data.properties) ? data.properties : []);
      setDeals(Array.isArray(data.deals) ? data.deals : []);
    } catch {
      setErrorMsg("Unable to load deals. Please check your connection and retry.");
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    fetchDealsData();
  }, [fetchDealsData]);

  const filteredProperties = useMemo(() => {
    const q = propSearch.trim().toLowerCase();
    return properties.filter((p) => {
      if (q) {
        const match =
          p.name.toLowerCase().includes(q) ||
          p.referenceId.toLowerCase().includes(q) ||
          p._id.toLowerCase().includes(q) ||
          p.location.toLowerCase().includes(q);
        if (!match) return false;
      }
      if (propFilter === "hotel") return p.type === "hotel";
      if (propFilter === "homestay") return p.type === "homestay";
      if (propFilter === "with_active") return Boolean(p.activeDeal);
      if (propFilter === "without_active") return !p.activeDeal;
      if (propFilter === "with_scheduled") return Boolean(p.scheduledDeal);
      return true;
    });
  }, [properties, propSearch, propFilter]);

  const filteredDeals = useMemo(() => {
    return deals.filter((d) => {
      if (dealStatusFilter !== "all" && d.computedStatus !== dealStatusFilter) {
        return false;
      }
      if (dealTypeFilter !== "all" && d.discountType !== dealTypeFilter) {
        return false;
      }
      return true;
    });
  }, [deals, dealStatusFilter, dealTypeFilter]);

  const runDealAction = async (
    dealId: string,
    action: "publish" | "pause" | "resume" | "delete",
  ) => {
    setActionBusyId(dealId);
    setErrorMsg("");
    try {
      const url =
        action === "delete"
          ? `/api/owner/deals/${dealId}`
          : `/api/owner/deals/${dealId}/${action}`;
      const method = action === "delete" ? "DELETE" : "POST";

      const res = await fetch(url, {
        method,
        headers: authHeaders(),
        credentials: "include",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMsg(data.error || `Failed to ${action} deal.`);
        return;
      }
      await fetchDealsData();
    } catch {
      setErrorMsg(`Network error while attempting to ${action} deal.`);
    } finally {
      setActionBusyId(null);
    }
  };

  const openRenewModal = (deal: OwnerDealItem) => {
    const today = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Kolkata",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
    setRenewTarget(deal);
    setRenewBookingStart(today);
    setRenewBookingEnd("");
    setRenewStayStart(today);
    setRenewStayEnd("");
    setRenewError("");
  };

  const handleRenewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!renewTarget) return;
    setRenewError("");
    if (!renewBookingStart || !renewBookingEnd || !renewStayStart || !renewStayEnd) {
      setRenewError("Please fill in all booking and stay dates.");
      return;
    }
    setActionBusyId(renewTarget._id);
    try {
      const res = await fetch(`/api/owner/deals/${renewTarget._id}/renew`, {
        method: "POST",
        headers: authHeaders(),
        credentials: "include",
        body: JSON.stringify({
          bookingStartDate: renewBookingStart,
          bookingEndDate: renewBookingEnd,
          stayStartDate: renewStayStart,
          stayEndDate: renewStayEnd,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setRenewError(data.error || "Failed to renew deal.");
        return;
      }
      setRenewTarget(null);
      await fetchDealsData();
    } catch {
      setRenewError("Network error while renewing deal.");
    } finally {
      setActionBusyId(null);
    }
  };

  const openDetailsModal = async (deal: OwnerDealItem) => {
    setDetailsTarget(deal);
    setDetailsBookings([]);
    setDetailsLoading(true);
    try {
      const res = await fetch(`/api/owner/deals/${deal._id}`, {
        headers: authHeaders(),
        credentials: "include",
        cache: "no-store",
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && Array.isArray(data.bookings)) {
        setDetailsBookings(data.bookings);
      }
    } finally {
      setDetailsLoading(false);
    }
  };

  const kpiCards = [
    {
      label: "Total Properties",
      value: stats.totalProperties,
      icon: Building2,
      color: "#0066CC",
      bg: "bg-blue-50",
    },
    {
      label: "Active Deals",
      value: stats.activeDeals,
      icon: Tags,
      color: "#15803D",
      bg: "bg-emerald-50",
    },
    {
      label: "Scheduled Deals",
      value: stats.scheduledDeals,
      icon: CalendarClock,
      color: "#7C3AED",
      bg: "bg-violet-50",
    },
    {
      label: "Expired Deals",
      value: stats.expiredDeals,
      icon: History,
      color: "#D97706",
      bg: "bg-amber-50",
    },
  ];

  return (
    <div className="space-y-6">
      {/* Page Heading */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-[#0F172A]">
            Manage Your Property Deals
          </h2>
          <p className="text-sm text-[#475569] mt-1">
            Create special offers, attract more travellers and increase your property bookings.
          </p>
        </div>

        <button
          type="button"
          onClick={fetchDealsData}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* 4 KPI Cards (2-column grid on mobile, 4-column on desktop) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="bg-white rounded-2xl border border-[#E2E8F0] p-4 sm:p-5 flex items-center justify-between shadow-2xs"
            >
              <div>
                <p className="text-xs sm:text-sm font-medium text-[#475569]">
                  {card.label}
                </p>
                <p
                  className="text-2xl sm:text-3xl font-extrabold mt-1"
                  style={{ color: card.color }}
                >
                  {loading ? "—" : card.value}
                </p>
              </div>
              <div
                className={`w-10 h-10 sm:w-12 sm:h-12 rounded-xl ${card.bg} flex items-center justify-center shrink-0`}
              >
                <Icon className="w-5 h-5 sm:w-6 sm:h-6" style={{ color: card.color }} />
              </div>
            </div>
          );
        })}
      </div>

      {errorMsg && (
        <div className="flex items-center justify-between gap-3 p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-[#DC2626]">
          <div className="flex items-center gap-2.5">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={fetchDealsData}
            className="text-xs font-semibold underline shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {/* Primary Section Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200">
        <button
          type="button"
          onClick={() => setActiveTab("properties")}
          className={`px-4 py-2.5 text-sm font-semibold border-b-2 transition-colors ${
            activeTab === "properties"
              ? "border-[#0066CC] text-[#0066CC]"
              : "border-transparent text-[#475569] hover:text-[#0F172A]"
          }`}
        >
          Your Properties ({properties.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("deals")}
          className={`px-4 py-2.5 text-sm font-semibold border-b-2 transition-colors ${
            activeTab === "deals"
              ? "border-[#0066CC] text-[#0066CC]"
              : "border-transparent text-[#475569] hover:text-[#0F172A]"
          }`}
        >
          My Deals ({deals.length})
        </button>
      </div>

      {/* TAB 1: YOUR PROPERTIES */}
      {activeTab === "properties" && (
        <div className="bg-white rounded-2xl border border-[#E2E8F0] p-4 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={propSearch}
                onChange={(e) => setPropSearch(e.target.value)}
                placeholder="Search Properties by name, ID or location..."
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 text-sm text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0066CC]/25 focus:border-[#0066CC]"
              />
            </div>

            <select
              value={propFilter}
              onChange={(e) => setPropFilter(e.target.value as any)}
              className="px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-medium text-[#0F172A] bg-white focus:outline-none focus:ring-2 focus:ring-[#0066CC]/25"
            >
              <option value="all">All Properties</option>
              <option value="hotel">Hotels</option>
              <option value="homestay">Homestays</option>
              <option value="with_active">Properties With Active Deals</option>
              <option value="without_active">Properties Without Active Deals</option>
              <option value="with_scheduled">Properties With Scheduled Deals</option>
            </select>
          </div>

          {loading ? (
            <div className="py-12 text-center text-sm text-[#475569] flex flex-col items-center gap-2">
              <Loader2 className="w-6 h-6 animate-spin text-[#0066CC]" />
              <span>Loading your properties...</span>
            </div>
          ) : properties.length === 0 ? (
            <div className="py-12 text-center space-y-3">
              <div className="w-12 h-12 mx-auto rounded-full bg-slate-100 flex items-center justify-center text-slate-400">
                <Building2 className="w-6 h-6" />
              </div>
              <h3 className="text-base font-bold text-[#0F172A]">
                No Properties Found
              </h3>
              <p className="text-sm text-[#475569] max-w-md mx-auto">
                List your first property to start creating special offers.
              </p>
              <Link
                href="/owner/properties/add"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0066CC] text-white text-sm font-semibold hover:bg-blue-700"
              >
                <Plus className="w-4 h-4" />
                <span>List Your Property</span>
              </Link>
            </div>
          ) : filteredProperties.length === 0 ? (
            <div className="py-10 text-center text-sm text-[#475569]">
              No properties match your search or filter.
            </div>
          ) : (
            <div className="space-y-3.5">
              {filteredProperties.map((prop) => {
                const deal = prop.activeDeal || prop.scheduledDeal || prop.primaryDeal;
                return (
                  <div
                    key={prop._id}
                    className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-4 rounded-xl border border-[#E2E8F0] hover:border-slate-300 transition-colors bg-white"
                  >
                    <div className="flex items-start sm:items-center gap-4 min-w-0">
                      <div className="w-20 h-16 sm:w-24 sm:h-20 rounded-xl bg-slate-100 overflow-hidden shrink-0 flex items-center justify-center">
                        {prop.image ? (
                          /* eslint-disable-next-line @next/next/no-img-element */
                          <img
                            src={prop.image}
                            alt={prop.name}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <Building2 className="w-6 h-6 text-slate-400" />
                        )}
                      </div>

                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-base font-bold text-[#0F172A] truncate">
                            {prop.name}
                          </h3>
                          <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-slate-100 text-slate-600">
                            {prop.propertyType}
                          </span>
                          <span
                            className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${
                              prop.isEligibleForPublicDeals
                                ? "bg-emerald-50 text-[#15803D] border-emerald-200"
                                : "bg-amber-50 text-[#D97706] border-amber-200"
                            }`}
                          >
                            {prop.isEligibleForPublicDeals ? "Approved" : prop.status}
                          </span>
                        </div>

                        <p className="text-xs text-[#475569] flex items-center gap-1.5">
                          <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span className="truncate">
                            {prop.location || "Location pending"} · {prop.referenceId}
                          </span>
                        </p>

                        <div className="pt-0.5">
                          {deal ? (
                            <span
                              className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-lg border ${statusBadgeClasses(
                                deal.computedStatus,
                              )}`}
                            >
                              <Tags className="w-3.5 h-3.5" />
                              <span>
                                {deal.computedStatus === "active"
                                  ? "Active Deal"
                                  : deal.computedStatus === "scheduled"
                                    ? "Scheduled Deal"
                                    : deal.computedStatus === "paused"
                                      ? "Paused Deal"
                                      : deal.computedStatus === "draft"
                                        ? "Draft Deal"
                                        : "Expired Deal"}{" "}
                                · {discountLabel(deal)}
                              </span>
                            </span>
                          ) : (
                            <span className="text-xs font-medium text-slate-500">
                              No Active Deal
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                      {deal && (
                        <Link
                          href={`/owner/deals/${deal._id}/edit`}
                          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl border border-slate-300 text-xs sm:text-sm font-semibold text-[#0F172A] hover:bg-slate-50 transition-colors"
                        >
                          <Edit3 className="w-4 h-4" />
                          <span>Manage Deal</span>
                        </Link>
                      )}
                      <Link
                        href={`/owner/deals/create?propertyId=${prop._id}`}
                        className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#0066CC] hover:bg-blue-700 text-xs sm:text-sm font-semibold text-white transition-colors"
                      >
                        <Plus className="w-4 h-4" />
                        <span>Create Deal</span>
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: MY DEALS */}
      {activeTab === "deals" && (
        <div className="bg-white rounded-2xl border border-[#E2E8F0] p-4 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            {/* Status Filter Pills (horizontally scrollable on mobile) */}
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {(
                [
                  { id: "all", label: "All" },
                  { id: "active", label: "Active" },
                  { id: "scheduled", label: "Scheduled" },
                  { id: "expired", label: "Expired" },
                  { id: "paused", label: "Paused" },
                  { id: "draft", label: "Draft" },
                ] as const
              ).map((pill) => (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setDealStatusFilter(pill.id)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap border transition-colors ${
                    dealStatusFilter === pill.id
                      ? "bg-[#0066CC] text-white border-[#0066CC]"
                      : "bg-white text-[#475569] border-slate-200 hover:bg-slate-50"
                  }`}
                >
                  {pill.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <select
                value={dealTypeFilter}
                onChange={(e) => setDealTypeFilter(e.target.value as any)}
                className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-[#0F172A] bg-white focus:outline-none"
              >
                <option value="all">All Deal Types</option>
                <option value="percentage">Percentage Discount</option>
                <option value="fixed">Fixed Amount Discount</option>
                <option value="free_night">Free Night Offer</option>
              </select>

              {properties.length > 0 && (
                <Link
                  href={`/owner/deals/create?propertyId=${properties[0]._id}`}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#0066CC] hover:bg-blue-700 text-xs sm:text-sm font-semibold text-white shrink-0"
                >
                  <Plus className="w-4 h-4" />
                  <span>Create Deal</span>
                </Link>
              )}
            </div>
          </div>

          {loading ? (
            <div className="py-12 text-center text-sm text-[#475569] flex flex-col items-center gap-2">
              <Loader2 className="w-6 h-6 animate-spin text-[#0066CC]" />
              <span>Loading deals...</span>
            </div>
          ) : deals.length === 0 ? (
            <div className="py-12 text-center space-y-2">
              <h3 className="text-base font-bold text-[#0F172A]">
                No Deals Created Yet
              </h3>
              <p className="text-sm text-[#475569]">
                Create a deal for one of your properties to attract more travellers.
              </p>
            </div>
          ) : filteredDeals.length === 0 ? (
            <div className="py-10 text-center space-y-2">
              <h3 className="text-base font-bold text-[#0F172A]">
                No {dealStatusFilter === "all" ? "" : dealStatusFilter} Deals
              </h3>
              <p className="text-sm text-[#475569]">
                Create a new offer or resume an eligible existing deal.
              </p>
            </div>
          ) : (
            <div className="space-y-3.5">
              {filteredDeals.map((deal) => {
                const busy = actionBusyId === deal._id;
                const publicHref =
                  deal.propertyType === "homestay"
                    ? `/homestays/${deal.propertyId}`
                    : `/hotels/${deal.propertyId}`;

                return (
                  <div
                    key={deal._id}
                    className="p-4 sm:p-5 rounded-xl border border-[#E2E8F0] space-y-3 bg-white"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-base font-bold text-[#0F172A]">
                            {deal.title}
                          </h3>
                          <span
                            className={`text-[11px] font-bold uppercase px-2.5 py-0.5 rounded-full border ${statusBadgeClasses(
                              deal.computedStatus,
                            )}`}
                          >
                            {deal.computedStatus.replace("_", " ")}
                          </span>
                        </div>
                        <p className="text-sm font-medium text-[#475569] mt-0.5">
                          {deal.propertyName}
                          {deal.propertyLocation ? ` · ${deal.propertyLocation}` : ""}
                        </p>
                      </div>

                      <span className="inline-flex items-center px-3 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-sm font-extrabold text-[#15803D] self-start">
                        {discountLabel(deal)}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-[#475569]">
                      <span className="inline-flex items-center gap-1.5">
                        <CalendarDays className="w-3.5 h-3.5 text-slate-400" />
                        Booking: {formatShortDate(deal.bookingStartDate)} –{" "}
                        {formatShortDate(deal.bookingEndDate)}
                      </span>
                      <span>
                        Stay: {formatShortDate(deal.stayStartDate)} –{" "}
                        {formatShortDate(deal.stayEndDate)}
                      </span>
                      {deal.maximumBookings != null && (
                        <span>
                          Usage: {deal.usedBookings || 0} / {deal.maximumBookings} bookings
                        </span>
                      )}
                    </div>

                    {deal.discountType === "free_night" && deal.freeNightConfig && (
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs bg-blue-50/60 border border-blue-100 rounded-lg px-3 py-2 text-[#0F172A]">
                        <span className="font-bold text-[#0066CC]">
                          Book {deal.freeNightConfig.paidNights} {deal.freeNightConfig.paidNights === 1 ? "Night" : "Nights"}, Get {deal.freeNightConfig.freeNights} Free
                        </span>
                        <span>
                          Minimum Stay: {deal.freeNightConfig.minimumEligibleStay} Nights
                        </span>
                        <span>
                          Offer Application:{" "}
                          {deal.freeNightConfig.applicationMode === "repeat"
                            ? "Repeat per eligible stay cycle"
                            : "Once per booking"}
                        </span>
                      </div>
                    )}

                    {deal.adminDisabled && (
                      <p className="text-xs text-[#DC2626] bg-red-50 border border-red-200 rounded-lg px-3 py-1.5">
                        Disabled by Super Admin{deal.adminDisabledReason ? `: ${deal.adminDisabledReason}` : "."}
                      </p>
                    )}

                    {/* Status-Specific Actions */}
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {deal.computedStatus === "active" && (
                        <>
                          <Link
                            href={publicHref}
                            target="_blank"
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-[#0066CC] hover:bg-blue-50"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            <span>View on Website</span>
                          </Link>
                          <button
                            type="button"
                            onClick={() => openDetailsModal(deal)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-[#0F172A] hover:bg-slate-50"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>View Details &amp; Bookings</span>
                          </button>
                          <Link
                            href={`/owner/deals/${deal._id}/edit`}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-[#0F172A] hover:bg-slate-50"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>Edit Deal</span>
                          </Link>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => runDealAction(deal._id, "pause")}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-amber-200 text-xs font-semibold text-[#D97706] hover:bg-amber-50 disabled:opacity-50"
                          >
                            <PauseCircle className="w-3.5 h-3.5" />
                            <span>Pause Deal</span>
                          </button>
                        </>
                      )}

                      {deal.computedStatus === "scheduled" && (
                        <>
                          <button
                            type="button"
                            onClick={() => openDetailsModal(deal)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-[#0F172A] hover:bg-slate-50"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>View Details</span>
                          </button>
                          <Link
                            href={`/owner/deals/${deal._id}/edit`}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-[#0F172A] hover:bg-slate-50"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>Edit Deal</span>
                          </Link>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => runDealAction(deal._id, "pause")}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-amber-200 text-xs font-semibold text-[#D97706] hover:bg-amber-50 disabled:opacity-50"
                          >
                            <PauseCircle className="w-3.5 h-3.5" />
                            <span>Cancel Schedule</span>
                          </button>
                        </>
                      )}

                      {deal.computedStatus === "paused" && (
                        <>
                          <button
                            type="button"
                            onClick={() => openDetailsModal(deal)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-[#0F172A] hover:bg-slate-50"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>View Details</span>
                          </button>
                          <Link
                            href={`/owner/deals/${deal._id}/edit`}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-[#0F172A] hover:bg-slate-50"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>Edit Deal</span>
                          </Link>
                          <button
                            type="button"
                            disabled={busy || !deal.isPropertyEligible}
                            onClick={() => runDealAction(deal._id, "resume")}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#15803D] text-white text-xs font-semibold hover:bg-emerald-700 disabled:opacity-50"
                          >
                            <PlayCircle className="w-3.5 h-3.5" />
                            <span>Resume Deal</span>
                          </button>
                        </>
                      )}

                      {deal.computedStatus === "expired" && (
                        <>
                          <button
                            type="button"
                            onClick={() => openDetailsModal(deal)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-[#0F172A] hover:bg-slate-50"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>View Details</span>
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => openRenewModal(deal)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#0066CC] text-white text-xs font-semibold hover:bg-blue-700 disabled:opacity-50"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                            <span>Renew Deal</span>
                          </button>
                        </>
                      )}

                      {deal.computedStatus === "draft" && (
                        <>
                          <Link
                            href={`/owner/deals/${deal._id}/edit`}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-[#0F172A] hover:bg-slate-50"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>Edit</span>
                          </Link>
                          <button
                            type="button"
                            disabled={busy || !deal.isPropertyEligible}
                            onClick={() => runDealAction(deal._id, "publish")}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#0066CC] text-white text-xs font-semibold hover:bg-blue-700 disabled:opacity-50"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Publish</span>
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => runDealAction(deal._id, "delete")}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-red-200 text-xs font-semibold text-[#DC2626] hover:bg-red-50 disabled:opacity-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Delete Draft</span>
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* RENEW EXPIRED DEAL MODAL */}
      {renewTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleRenewSubmit}
            className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-md p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#0F172A]">Renew Deal</h3>
              <button
                type="button"
                onClick={() => setRenewTarget(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-[#475569]">
              Set a new validity period for <strong>{renewTarget.title}</strong>.
            </p>

            {renewError && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-[#DC2626]">
                {renewError}
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                  Booking Start *
                </label>
                <input
                  type="date"
                  required
                  value={renewBookingStart}
                  onChange={(e) => setRenewBookingStart(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                  Booking End *
                </label>
                <input
                  type="date"
                  required
                  min={renewBookingStart}
                  value={renewBookingEnd}
                  onChange={(e) => setRenewBookingEnd(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                  Stay Start *
                </label>
                <input
                  type="date"
                  required
                  value={renewStayStart}
                  onChange={(e) => setRenewStayStart(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                  Stay End *
                </label>
                <input
                  type="date"
                  required
                  min={renewStayStart}
                  value={renewStayEnd}
                  onChange={(e) => setRenewStayEnd(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setRenewTarget(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-[#475569]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={actionBusyId === renewTarget._id}
                className="px-5 py-2 rounded-xl bg-[#0066CC] text-white text-xs font-semibold hover:bg-blue-700 disabled:opacity-50"
              >
                {actionBusyId === renewTarget._id ? "Renewing..." : "Renew & Publish"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* VIEW DETAILS & ASSOCIATED BOOKINGS MODAL */}
      {detailsTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold text-[#0F172A]">
                  {detailsTarget.title}
                </h3>
                <p className="text-xs text-[#475569]">
                  {detailsTarget.propertyName} · {discountLabel(detailsTarget)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailsTarget(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-5">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs bg-slate-50 p-4 rounded-xl border border-slate-200">
                <div>
                  <span className="text-slate-500 block">Status</span>
                  <strong className="uppercase text-[#0F172A]">
                    {detailsTarget.computedStatus}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500 block">Applicable Days</span>
                  <strong className="capitalize text-[#0F172A]">
                    {detailsTarget.applicableDays}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500 block">Min Stay</span>
                  <strong className="text-[#0F172A]">
                    {detailsTarget.minimumNights ? `${detailsTarget.minimumNights} nights` : "None"}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500 block">Redemptions</span>
                  <strong className="text-[#0F172A]">
                    {detailsTarget.usedBookings || 0}
                    {detailsTarget.maximumBookings ? ` / ${detailsTarget.maximumBookings}` : ""}
                  </strong>
                </div>
              </div>

              <div>
                <h4 className="text-sm font-bold text-[#0F172A] mb-2">
                  Bookings Using This Deal
                </h4>
                {detailsLoading ? (
                  <p className="text-xs text-slate-500 py-4">Loading bookings...</p>
                ) : detailsBookings.length === 0 ? (
                  <p className="text-xs text-slate-500 py-4 bg-slate-50 rounded-xl px-4 border border-slate-200">
                    No bookings have redeemed this deal yet.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {detailsBookings.map((b) => (
                      <div
                        key={b._id}
                        className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl border border-slate-200 text-xs"
                      >
                        <div>
                          <p className="font-bold text-[#0F172A]">
                            {b.bookingReference} · {b.guestName}
                          </p>
                          <p className="text-slate-500">
                            {b.checkin} → {b.checkout} ({b.rooms} room, {b.nights} nights)
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="font-bold text-[#0F172A]">
                            {formatInr(b.totalPrice)}
                          </p>
                          <p className="text-[#15803D] font-medium">
                            Saved {formatInr(b.discountAmount)} · {b.bookingStatus}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function OwnerDealsPage() {
  return (
    <Suspense
      fallback={
        <div className="py-12 text-center text-sm text-slate-500">
          Loading Deals Management...
        </div>
      }
    >
      <OwnerDealsContent />
    </Suspense>
  );
}
