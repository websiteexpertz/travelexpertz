"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Building2,
  PlusCircle,
  Search,
  Filter,
  Eye,
  Edit3,
  Calendar,
  BedDouble,
  CheckCircle2,
  Clock,
  XCircle,
  Trash2,
  ExternalLink,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  MapPin,
  X,
  ShieldCheck,
  ShieldAlert,
  IndianRupee,
} from "lucide-react";

interface PropertyItem {
  _id: string;
  referenceId: string;
  name: string;
  type: string;
  propertyType: string;
  city: string;
  state: string;
  location: string;
  price: number;
  image: string;
  imagesCount: number;
  roomsCount: number;
  status: "draft" | "pending" | "approved" | "rejected";
  active: boolean;
  rejectionReason?: string;
  submittedAt?: string;
  updatedAt?: string;
  createdAt: string;
}

interface PropertyCounts {
  total: number;
  approved: number;
  pending: number;
  rejected: number;
  draft: number;
}

interface PaginationInfo {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export default function OwnerPropertiesPage() {
  const router = useRouter();
  const [properties, setProperties] = useState<PropertyItem[]>([]);
  const [counts, setCounts] = useState<PropertyCounts>({
    total: 0,
    approved: 0,
    pending: 0,
    rejected: 0,
    draft: 0,
  });
  const [pagination, setPagination] = useState<PaginationInfo>({
    page: 1,
    limit: 9,
    total: 0,
    totalPages: 1,
  });

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [searchTerm, setSearchTerm] = useState<string>("");
  const [sortBy, setSortBy] = useState<string>("newest");
  const [currentPage, setCurrentPage] = useState<number>(1);

  // Modals
  const [previewProperty, setPreviewProperty] = useState<PropertyItem | null>(null);
  const [availabilityProperty, setAvailabilityProperty] = useState<PropertyItem | null>(null);
  const [deleteLoadingId, setDeleteLoadingId] = useState<string | null>(null);

  const fetchProperties = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const token =
        localStorage.getItem("ownerToken") || localStorage.getItem("token");
      const headers: Record<string, string> = {};
      if (token) headers["Authorization"] = `Bearer ${token}`;

      const params = new URLSearchParams({
        filter: statusFilter,
        type: typeFilter,
        sort: sortBy,
        page: String(currentPage),
        limit: "9",
      });

      if (searchTerm.trim()) {
        params.set("search", searchTerm.trim());
      }

      const res = await fetch(`/api/owner/properties?${params.toString()}`, {
        headers,
        credentials: "include",
      });

      if (!res.ok) {
        if (res.status === 401) {
          router.push("/owner/auth/login");
          return;
        }
        throw new Error("Failed to load properties");
      }

      const data = await res.json();
      setProperties(data.properties || []);
      setCounts(data.counts || { total: 0, approved: 0, pending: 0, rejected: 0, draft: 0 });
      setPagination(data.pagination || { page: 1, limit: 9, total: 0, totalPages: 1 });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to load properties";
      console.error("Error loading properties:", err);
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, [currentPage, router, searchTerm, sortBy, statusFilter, typeFilter]);

  useEffect(() => {
    fetchProperties();
  }, [fetchProperties]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setCurrentPage(1);
    fetchProperties();
  };

  const handleDeleteProperty = async (id: string, name: string) => {
    const confirmed = window.confirm(
      `Are you sure you want to delete "${name}"?\n\nNote: If this property has active or historical bookings, deletion will be blocked by system guardrails.`
    );
    if (!confirmed) return;

    setDeleteLoadingId(id);
    try {
      const token =
        localStorage.getItem("ownerToken") || localStorage.getItem("token");
      const headers: Record<string, string> = {};
      if (token) headers["Authorization"] = `Bearer ${token}`;

      const res = await fetch(`/api/owner/properties/${id}`, {
        method: "DELETE",
        headers,
        credentials: "include",
      });

      const data = await res.json();

      if (!res.ok) {
        alert(data.error || "Failed to delete property");
        return;
      }

      alert("Property deleted successfully.");
      fetchProperties();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Error deleting property";
      alert("Error deleting property: " + msg);
    } finally {
      setDeleteLoadingId(null);
    }
  };

  const formatCurrency = (val: number) => {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 0,
    }).format(val || 0);
  };

  const getStatusBadge = (status: string) => {
    const s = (status || "").toLowerCase();
    if (s === "approved") {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
          <span>Approved</span>
        </span>
      );
    }
    if (s === "pending") {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200">
          <Clock className="w-3.5 h-3.5 text-amber-600" />
          <span>Pending Review</span>
        </span>
      );
    }
    if (s === "rejected") {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200">
          <XCircle className="w-3.5 h-3.5 text-rose-600" />
          <span>Rejected</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-100 text-slate-700 border border-slate-200">
        <Edit3 className="w-3.5 h-3.5 text-slate-500" />
        <span>Draft</span>
      </span>
    );
  };

  return (
    <div className="space-y-6 pb-12">
      {/* 1. Header with Title & Action */}
      {error && (
        <div className="p-4 bg-rose-50 border border-rose-200 text-rose-700 text-sm rounded-2xl flex items-center justify-between">
          <span>{error}</span>
          <button
            onClick={() => fetchProperties()}
            className="text-xs font-bold underline hover:no-underline ml-4"
          >
            Retry
          </button>
        </div>
      )}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
            My Properties
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Manage your hotels, homestays, and accommodation listings across Yatra Expertz.
          </p>
        </div>

        <Link
          href="/owner/properties/add"
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#0066CC] hover:bg-blue-600 text-white font-semibold text-sm transition-all shadow-lg shadow-blue-900/30 hover:scale-[1.02] focus:outline-none focus:ring-2 focus:ring-blue-400 self-start sm:self-auto"
        >
          <PlusCircle className="w-4 h-4" />
          <span>List Your Property</span>
        </Link>
      </div>

      {/* 2. Property Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3.5">
        <button
          onClick={() => {
            setStatusFilter("all");
            setCurrentPage(1);
          }}
          className={`p-4 rounded-2xl border text-left transition-all ${
            statusFilter === "all"
              ? "bg-blue-50/60 border-blue-300 ring-2 ring-blue-500/20"
              : "bg-white border-slate-200/80 hover:border-slate-300"
          }`}
        >
          <span className="text-xs font-bold text-slate-500 uppercase tracking-wider block">
            Total Properties
          </span>
          <span className="text-2xl font-extrabold text-slate-900 mt-1 block">
            {counts.total}
          </span>
          <span className="text-[11px] text-blue-600 font-semibold mt-1 block">
            All Listings
          </span>
        </button>

        <button
          onClick={() => {
            setStatusFilter("approved");
            setCurrentPage(1);
          }}
          className={`p-4 rounded-2xl border text-left transition-all ${
            statusFilter === "approved"
              ? "bg-emerald-50/60 border-emerald-300 ring-2 ring-emerald-500/20"
              : "bg-white border-slate-200/80 hover:border-slate-300"
          }`}
        >
          <span className="text-xs font-bold text-emerald-600 uppercase tracking-wider block">
            Approved
          </span>
          <span className="text-2xl font-extrabold text-slate-900 mt-1 block">
            {counts.approved}
          </span>
          <span className="text-[11px] text-emerald-700 font-semibold mt-1 block">
            Active on Portal
          </span>
        </button>

        <button
          onClick={() => {
            setStatusFilter("pending");
            setCurrentPage(1);
          }}
          className={`p-4 rounded-2xl border text-left transition-all ${
            statusFilter === "pending"
              ? "bg-amber-50/60 border-amber-300 ring-2 ring-amber-500/20"
              : "bg-white border-slate-200/80 hover:border-slate-300"
          }`}
        >
          <span className="text-xs font-bold text-amber-600 uppercase tracking-wider block">
            Pending
          </span>
          <span className="text-2xl font-extrabold text-slate-900 mt-1 block">
            {counts.pending}
          </span>
          <span className="text-[11px] text-amber-700 font-semibold mt-1 block">
            Under Admin Review
          </span>
        </button>

        <button
          onClick={() => {
            setStatusFilter("draft");
            setCurrentPage(1);
          }}
          className={`p-4 rounded-2xl border text-left transition-all ${
            statusFilter === "draft"
              ? "bg-slate-100 border-slate-300 ring-2 ring-slate-400/20"
              : "bg-white border-slate-200/80 hover:border-slate-300"
          }`}
        >
          <span className="text-xs font-bold text-slate-500 uppercase tracking-wider block">
            Drafts
          </span>
          <span className="text-2xl font-extrabold text-slate-900 mt-1 block">
            {counts.draft}
          </span>
          <span className="text-[11px] text-slate-600 font-semibold mt-1 block">
            Incomplete
          </span>
        </button>

        <button
          onClick={() => {
            setStatusFilter("rejected");
            setCurrentPage(1);
          }}
          className={`p-4 rounded-2xl border text-left transition-all col-span-2 sm:col-span-1 ${
            statusFilter === "rejected"
              ? "bg-rose-50/60 border-rose-300 ring-2 ring-rose-500/20"
              : "bg-white border-slate-200/80 hover:border-slate-300"
          }`}
        >
          <span className="text-xs font-bold text-rose-600 uppercase tracking-wider block">
            Rejected
          </span>
          <span className="text-2xl font-extrabold text-slate-900 mt-1 block">
            {counts.rejected}
          </span>
          <span className="text-[11px] text-rose-700 font-semibold mt-1 block">
            Requires Changes
          </span>
        </button>
      </div>

      {/* 3. Search & Filters Bar */}
      <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-xs flex flex-col md:flex-row items-center justify-between gap-3">
        {/* Search Input */}
        <form onSubmit={handleSearchSubmit} className="relative w-full md:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search by name or reference ID..."
            className="w-full pl-9 pr-4 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500 bg-slate-50/50"
          />
        </form>

        {/* Dropdowns */}
        <div className="flex flex-wrap items-center gap-2.5 w-full md:w-auto">
          {/* Property Type Filter */}
          <div className="flex items-center gap-1.5 text-xs text-slate-500">
            <Filter className="w-3.5 h-3.5 text-slate-400" />
            <select
              value={typeFilter}
              onChange={(e) => {
                setTypeFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="text-xs py-2 px-3 rounded-xl border border-slate-200 bg-white font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="all">All Types</option>
              <option value="hotel">Hotels</option>
              <option value="homestay">Homestays</option>
              <option value="villa">Villas</option>
              <option value="resort">Resorts</option>
            </select>
          </div>

          {/* Sort By */}
          <select
            value={sortBy}
            onChange={(e) => {
              setSortBy(e.target.value);
              setCurrentPage(1);
            }}
            className="text-xs py-2 px-3 rounded-xl border border-slate-200 bg-white font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="newest">Newest First</option>
            <option value="oldest">Oldest First</option>
            <option value="updated">Recently Updated</option>
          </select>

          <button
            onClick={fetchProperties}
            className="p-2 rounded-xl text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
            title="Refresh list"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {/* 4. Properties Grid / Cards */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div
              key={i}
              className="bg-white rounded-[14px] p-5 border border-slate-200/80 shadow-xs animate-pulse space-y-4"
            >
              <div className="h-44 bg-slate-200 rounded-2xl w-full" />
              <div className="h-5 bg-slate-200 rounded-md w-3/4" />
              <div className="h-4 bg-slate-200 rounded-md w-1/2" />
              <div className="h-10 bg-slate-100 rounded-xl w-full" />
            </div>
          ))}
        </div>
      ) : properties.length === 0 ? (
        /* Empty State */
        <div className="bg-white rounded-[14px] p-12 text-center border border-slate-200/80 shadow-xs max-w-2xl mx-auto my-8">
          <div className="w-16 h-16 rounded-[14px] bg-blue-50 text-blue-600 flex items-center justify-center mx-auto mb-4">
            <Building2 className="w-8 h-8" />
          </div>
          <h3 className="text-lg font-bold text-slate-900">
            {searchTerm || statusFilter !== "all" || typeFilter !== "all"
              ? "No properties match your filter criteria"
              : "You haven't listed any properties yet."}
          </h3>
          <p className="text-sm text-slate-500 mt-1.5 max-w-md mx-auto">
            {searchTerm || statusFilter !== "all" || typeFilter !== "all"
              ? "Try adjusting your search keywords or resetting filters to view all your properties."
              : "Expand your hospitality business on Yatra Expertz. List your hotel or homestay to start welcoming guests from all over India."}
          </p>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            {searchTerm || statusFilter !== "all" || typeFilter !== "all" ? (
              <button
                onClick={() => {
                  setSearchTerm("");
                  setStatusFilter("all");
                  setTypeFilter("all");
                  setCurrentPage(1);
                }}
                className="px-5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs transition-colors"
              >
                Reset Filters
              </button>
            ) : (
              <Link
                href="/owner/properties/add"
                className="px-6 py-3 rounded-xl bg-[#0066CC] hover:bg-blue-600 text-white font-semibold text-sm transition-all shadow-lg shadow-blue-900/30 inline-flex items-center gap-2"
              >
                <PlusCircle className="w-4 h-4" />
                <span>List Your First Property</span>
              </Link>
            )}
          </div>
        </div>
      ) : (
        /* Active Cards Grid */
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {properties.map((p) => {
            const isApproved = p.status === "approved";
            const isHomestay = p.type === "homestay";
            const publicUrl = isHomestay ? `/homestays/${p._id}` : `/hotels/${p._id}`;

            return (
              <div
                key={p._id}
                className="bg-white rounded-[14px] overflow-hidden border border-slate-200/80 shadow-xs hover:shadow-md transition-shadow flex flex-col justify-between group"
              >
                <div>
                  {/* Property Banner Image & Badges */}
                  <div className="relative h-48 w-full bg-slate-100 overflow-hidden">
                    {p.image ? (
                      <img
                        src={p.image}
                        alt={p.name}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        onError={(e) => {
                          (e.target as HTMLElement).style.display = "none";
                        }}
                      />
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center text-slate-400 bg-slate-50">
                        <Building2 className="w-10 h-10 mb-1" />
                        <span className="text-xs">No cover image</span>
                      </div>
                    )}

                    {/* Top Overlay Badges */}
                    <div className="absolute top-3 left-3 right-3 flex items-center justify-between pointer-events-none">
                      <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-slate-900/80 text-white backdrop-blur-xs tracking-wider uppercase">
                        {p.propertyType || p.type}
                      </span>
                      <div>{getStatusBadge(p.status)}</div>
                    </div>

                    {/* Bottom Gradient overlay with Ref ID */}
                    <div className="absolute bottom-2 left-3 right-3 flex items-center justify-between text-white text-[11px] font-semibold drop-shadow-sm">
                      <span className="bg-black/60 px-2 py-0.5 rounded-md backdrop-blur-xs">
                        {p.referenceId}
                      </span>
                      {p.imagesCount > 0 && (
                        <span className="bg-black/60 px-2 py-0.5 rounded-md backdrop-blur-xs">
                          📷 {p.imagesCount} photos
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Property Body */}
                  <div className="p-5 space-y-3">
                    <div>
                      <h3 className="font-bold text-slate-900 text-base leading-snug line-clamp-1 group-hover:text-blue-600 transition-colors">
                        {p.name}
                      </h3>
                      <div className="flex items-center gap-1.5 text-xs text-slate-500 mt-1">
                        <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span className="truncate">{p.location || `${p.city}, ${p.state}`}</span>
                      </div>
                    </div>

                    {/* Meta Specs: Rooms and Price */}
                    <div className="pt-2 flex items-center justify-between border-t border-slate-100 text-xs">
                      <div className="flex items-center gap-1.5 text-slate-600">
                        <BedDouble className="w-4 h-4 text-slate-400" />
                        <span>{p.roomsCount} Room Categor{p.roomsCount === 1 ? "y" : "ies"}</span>
                      </div>
                      <div className="text-right">
                        <span className="text-sm font-extrabold text-slate-900">
                          {formatCurrency(p.price)}
                        </span>
                        <span className="text-[10px] text-slate-400 block -mt-0.5">
                          starting / night
                        </span>
                      </div>
                    </div>

                    {/* Rejection Notice Banner */}
                    {p.status === "rejected" && p.rejectionReason && (
                      <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs space-y-1">
                        <div className="flex items-center gap-1.5 font-bold">
                          <ShieldAlert className="w-4 h-4 text-rose-600" />
                          <span>Admin Feedback:</span>
                        </div>
                        <p className="text-[11px] leading-relaxed">
                          {p.rejectionReason}
                        </p>
                      </div>
                    )}
                  </div>
                </div>

                {/* 4 Working Action Buttons */}
                <div className="p-4 bg-slate-50/70 border-t border-slate-100 flex flex-col gap-2">
                  <div className="grid grid-cols-2 gap-2">
                    {/* Action 1: Edit Property */}
                    <Link
                      href={`/owner/properties/add?edit=${p._id}`}
                      className="px-3 py-2 rounded-xl bg-white border border-slate-200 hover:border-blue-400 text-slate-700 hover:text-blue-600 font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors shadow-2xs"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Edit Details</span>
                    </Link>

                    {/* Action 2: Manage Rooms & Pricing */}
                    <Link
                      href={`/owner/properties/add?edit=${p._id}&step=4`}
                      className="px-3 py-2 rounded-xl bg-white border border-slate-200 hover:border-blue-400 text-slate-700 hover:text-blue-600 font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors shadow-2xs"
                    >
                      <IndianRupee className="w-3.5 h-3.5" />
                      <span>Rooms & Price</span>
                    </Link>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    {/* Action 3: Manage Availability */}
                    <button
                      onClick={() => setAvailabilityProperty(p)}
                      className="px-3 py-2 rounded-xl bg-white border border-slate-200 hover:border-blue-400 text-slate-700 hover:text-blue-600 font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors shadow-2xs"
                    >
                      <Calendar className="w-3.5 h-3.5" />
                      <span>Availability</span>
                    </button>

                    {/* Action 4: View Property (Public or Authorized Preview) */}
                    {isApproved ? (
                      <Link
                        href={publicUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3 py-2 rounded-xl bg-blue-50 border border-blue-200 text-blue-700 hover:bg-blue-100 font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Public View</span>
                      </Link>
                    ) : (
                      <button
                        onClick={() => setPreviewProperty(p)}
                        className="px-3 py-2 rounded-xl bg-slate-100 border border-slate-200 text-slate-700 hover:bg-slate-200 font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Preview</span>
                      </button>
                    )}
                  </div>

                  {/* Safe Delete/Archive Action */}
                  <div className="pt-2 flex justify-end">
                    <button
                      onClick={() => handleDeleteProperty(p._id, p.name)}
                      disabled={deleteLoadingId === p._id}
                      className="text-[11px] font-medium text-slate-400 hover:text-rose-600 transition-colors flex items-center gap-1"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>
                        {deleteLoadingId === p._id ? "Checking..." : "Delete Property"}
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 5. Pagination */}
      {pagination.totalPages > 1 && (
        <div className="flex items-center justify-between pt-6 border-t border-slate-200/80">
          <span className="text-xs text-slate-500">
            Showing {(pagination.page - 1) * pagination.limit + 1} to{" "}
            {Math.min(pagination.page * pagination.limit, pagination.total)} of{" "}
            {pagination.total} properties
          </span>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setCurrentPage((p) => Math.max(p - 1, 1))}
              disabled={pagination.page <= 1}
              className="p-2 rounded-xl border border-slate-200 bg-white disabled:opacity-40 text-slate-700 hover:bg-slate-50 text-xs font-semibold flex items-center gap-1"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>Previous</span>
            </button>

            <span className="text-xs font-bold text-slate-700 px-3">
              Page {pagination.page} of {pagination.totalPages}
            </span>

            <button
              onClick={() => setCurrentPage((p) => Math.min(p + 1, pagination.totalPages))}
              disabled={pagination.page >= pagination.totalPages}
              className="p-2 rounded-xl border border-slate-200 bg-white disabled:opacity-40 text-slate-700 hover:bg-slate-50 text-xs font-semibold flex items-center gap-1"
            >
              <span>Next</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* PREVIEW MODAL FOR UNAPPROVED / DRAFT PROPERTIES */}
      {previewProperty && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
          onClick={() => setPreviewProperty(null)}
        >
          <div
            className="bg-white rounded-[14px] max-w-xl w-full p-6 shadow-2xl space-y-4 my-8"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <span className="font-bold text-slate-900 text-base">
                  Authorized Owner Preview
                </span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                  Not Publicly Listed
                </span>
              </div>
              <button
                onClick={() => setPreviewProperty(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4">
              <div className="h-52 w-full rounded-2xl bg-slate-100 overflow-hidden relative">
                {previewProperty.image ? (
                  <img
                    src={previewProperty.image}
                    alt={previewProperty.name}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-slate-400">
                    No cover photo
                  </div>
                )}
                <div className="absolute top-3 right-3">
                  {getStatusBadge(previewProperty.status)}
                </div>
              </div>

              <div>
                <h3 className="text-xl font-extrabold text-slate-900">
                  {previewProperty.name}
                </h3>
                <p className="text-xs text-slate-500 mt-1 flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5" />
                  <span>{previewProperty.location || `${previewProperty.city}, ${previewProperty.state}`}</span>
                </p>
              </div>

              <div className="p-4 rounded-2xl bg-slate-50 text-xs space-y-2">
                <div className="flex justify-between">
                  <span className="text-slate-500">Property Reference:</span>
                  <span className="font-bold text-slate-900">{previewProperty.referenceId}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Property Category:</span>
                  <span className="font-bold text-slate-900 capitalize">{previewProperty.type}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Starting Rate:</span>
                  <span className="font-bold text-slate-900">{formatCurrency(previewProperty.price)} / night</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Room Categories:</span>
                  <span className="font-bold text-slate-900">{previewProperty.roomsCount} defined</span>
                </div>
              </div>

              <p className="text-[11px] text-slate-400 leading-relaxed text-center">
                This preview is visible exclusively to you. Once submitted and approved by the Super Admin team, your property will appear live in the public search index.
              </p>

              <div className="flex items-center gap-3 pt-2">
                <Link
                  href={`/owner/properties/add?edit=${previewProperty._id}`}
                  className="flex-1 py-2.5 rounded-xl bg-[#0066CC] hover:bg-blue-600 text-white font-semibold text-xs text-center transition-colors"
                >
                  Edit in Property Wizard
                </Link>
                <button
                  onClick={() => setPreviewProperty(null)}
                  className="px-5 py-2.5 rounded-xl border border-slate-200 text-slate-700 text-xs font-semibold hover:bg-slate-50"
                >
                  Close Preview
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* AVAILABILITY MANAGEMENT MODAL */}
      {availabilityProperty && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
          onClick={() => setAvailabilityProperty(null)}
        >
          <div
            className="bg-white rounded-[14px] max-w-lg w-full p-6 shadow-2xl space-y-4 my-8"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Calendar className="w-5 h-5 text-blue-600" />
                <span className="font-bold text-slate-900 text-base">
                  Manage Availability & Inventory
                </span>
              </div>
              <button
                onClick={() => setAvailabilityProperty(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              <div className="p-3 rounded-2xl bg-slate-50 border border-slate-100">
                <p className="text-xs font-bold text-slate-800">
                  {availabilityProperty.name}
                </p>
                <p className="text-[11px] text-slate-500">
                  {availabilityProperty.referenceId} • {availabilityProperty.roomsCount} Room Categories
                </p>
              </div>

              <div className="p-4 rounded-2xl bg-blue-50/60 border border-blue-200 text-xs text-blue-900 space-y-2">
                <div className="flex items-center gap-1.5 font-bold">
                  <ShieldCheck className="w-4 h-4 text-blue-600" />
                  <span>Integrated Real-Time Inventory Control</span>
                </div>
                <p className="text-[11px] leading-relaxed text-blue-800">
                  Room inventory counts configure the maximum concurrent bookings per date range. As guests make confirmed reservations, the portal automatically decrements availability to prevent overbooking.
                </p>
              </div>

              <div className="pt-2 flex items-center gap-3">
                <Link
                  href={`/owner/properties/add?edit=${availabilityProperty._id}&step=5`}
                  className="flex-1 py-2.5 rounded-xl bg-[#0066CC] hover:bg-blue-600 text-white font-semibold text-xs text-center transition-colors shadow-sm"
                >
                  Adjust Room Inventory Counts
                </Link>
                <button
                  onClick={() => setAvailabilityProperty(null)}
                  className="px-5 py-2.5 rounded-xl border border-slate-200 text-slate-700 text-xs font-semibold hover:bg-slate-50"
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
