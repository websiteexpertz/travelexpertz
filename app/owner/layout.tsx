"use client";

import { useEffect, useState, useRef } from "react";
import { useRouter, usePathname } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import {
  LayoutDashboard,
  Building2,
  PlusCircle,
  Tags,
  CalendarCheck,
  Wallet,
  User,
  LogOut,
  Bell,
  Menu,
  X,
  ChevronDown,
  CheckCircle2,
  ExternalLink,
  ShieldCheck,
  AlertCircle,
} from "lucide-react";

interface OwnerProfile {
  id: string;
  ownerName: string;
  businessName: string;
  businessType: string;
  email: string;
  phone?: string;
  profileImage?: string;
  verified?: boolean;
}

interface NotificationItem {
  _id: string;
  type: string;
  title: string;
  message: string;
  data?: {
    guestName?: string;
    propertyName?: string;
    checkin?: string;
    checkout?: string;
  };
  isRead: boolean;
  createdAt: string;
}

export default function OwnerLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();

  const [owner, setOwner] = useState<OwnerProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [profileDropdownOpen, setProfileDropdownOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [notificationsList, setNotificationsList] = useState<NotificationItem[]>([]);
  const [notificationsLoading, setNotificationsLoading] = useState(false);

  const profileRef = useRef<HTMLDivElement>(null);
  const notificationsRef = useRef<HTMLDivElement>(null);

  const isAuthRoute = pathname.includes("/owner/auth/");

  // Close dropdowns on outside click
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        profileRef.current &&
        !profileRef.current.contains(event.target as Node)
      ) {
        setProfileDropdownOpen(false);
      }
      if (
        notificationsRef.current &&
        !notificationsRef.current.contains(event.target as Node)
      ) {
        setNotificationsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Manage body scroll and Escape key for mobile drawer
  useEffect(() => {
    if (mobileMenuOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [mobileMenuOpen]);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setMobileMenuOpen(false);
      }
    }
    function handleResize() {
      if (window.innerWidth >= 1024) {
        setMobileMenuOpen(false);
        document.body.style.overflow = "";
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("resize", handleResize);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("resize", handleResize);
    };
  }, []);

  // Close mobile drawer on route change
  useEffect(() => {
    setMobileMenuOpen(false);
    setProfileDropdownOpen(false);
    setNotificationsOpen(false);
  }, [pathname]);

  // Auth & Session hydration
  useEffect(() => {
    if (isAuthRoute) {
      setLoading(false);
      return;
    }

    const token =
      localStorage.getItem("ownerToken") || localStorage.getItem("token");
    const storedUser =
      localStorage.getItem("owner") || localStorage.getItem("user");

    if (!token && !storedUser) {
      router.push("/owner/auth/login");
      return;
    }

    // Populate initial state from local cache to prevent layout flash
    if (storedUser) {
      try {
        const parsed = JSON.parse(storedUser);
        setOwner({
          id: parsed._id || parsed.id || "",
          ownerName: parsed.ownerName || parsed.name || "Property Owner",
          businessName: parsed.businessName || "Yatra Expertz Partner",
          businessType: parsed.businessType || "hotel",
          email: parsed.email || "",
          phone: parsed.phone || parsed.mobile || "",
          profileImage: parsed.profileImage || parsed.avatar || "",
          verified: Boolean(parsed.verified || parsed.isVerified),
        });
      } catch (err) {
        console.error("Failed to parse cached owner info:", err);
      }
    }

    // Fetch authoritative owner data and unread notifications
    fetchDashboardOwnerInfo(token);
  }, [pathname, isAuthRoute, router]);

  const fetchDashboardOwnerInfo = async (token: string | null) => {
    try {
      const headers: Record<string, string> = {};
      if (token) headers["Authorization"] = `Bearer ${token}`;

      const res = await fetch("/api/owner/dashboard", {
        headers,
        credentials: "include",
      });

      if (res.ok) {
        const data = await res.json();
        if (data.owner) {
          setOwner(data.owner);
          localStorage.setItem("owner", JSON.stringify(data.owner));
        }
        if (typeof data.unreadNotifications === "number") {
          setUnreadNotifications(data.unreadNotifications);
        }
      } else if (res.status === 401) {
        // Only redirect if both cookie and localStorage token failed
        const fallbackRes = await fetch("/api/owner/profile", {
          headers,
          credentials: "include",
        });
        if (!fallbackRes.ok && fallbackRes.status === 401) {
          router.push("/owner/auth/login");
        }
      }
    } catch (error) {
      console.error("Error refreshing owner session:", error);
    } finally {
      setLoading(false);
    }
  };

  const fetchFullNotifications = async () => {
    try {
      setNotificationsLoading(true);
      const token = localStorage.getItem("ownerToken");
      const headers: Record<string, string> = {};
      if (token) headers["Authorization"] = `Bearer ${token}`;

      const res = await fetch("/api/owner/notifications", {
        headers,
        credentials: "include",
      });
      if (res.ok) {
        const data = await res.json();
        setNotificationsList(data.notifications || []);
        setUnreadNotifications(data.unreadCount || 0);
      }
    } catch (error) {
      console.error("Failed to fetch notifications:", error);
    } finally {
      setNotificationsLoading(false);
    }
  };

  const handleToggleNotifications = () => {
    const nextState = !notificationsOpen;
    setNotificationsOpen(nextState);
    if (nextState) {
      fetchFullNotifications();
    }
  };

  const markAllNotificationsRead = async () => {
    try {
      const token = localStorage.getItem("ownerToken");
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (token) headers["Authorization"] = `Bearer ${token}`;

      await fetch("/api/owner/notifications", {
        method: "PUT",
        headers,
        credentials: "include",
        body: JSON.stringify({ markAll: true }),
      });

      setNotificationsList((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadNotifications(0);
    } catch (error) {
      console.error("Failed to mark notifications read:", error);
    }
  };

  const handleLogout = async () => {
    try {
      // Clear all client-side tokens first
      localStorage.removeItem("owner");
      localStorage.removeItem("user");
      localStorage.removeItem("ownerToken");
      localStorage.removeItem("token");
      sessionStorage.clear();

      // Clear server-side auth cookies via API
      await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    } catch {
      // Always redirect even if cleanup fails
    } finally {
      // Hard redirect — bypasses Next.js router cache so no stale auth state survives
      window.location.replace("/owner/auth/login");
    }
  };

  if (isAuthRoute) {
    return <>{children}</>;
  }

  // Exact 7 Navigation Items in Exact Order
  const navItems = [
    {
      id: "dashboard",
      label: "Dashboard",
      href: "/owner/dashboard",
      icon: LayoutDashboard,
      isActive: pathname === "/owner/dashboard",
    },
    {
      id: "properties",
      label: "My Properties",
      href: "/owner/properties",
      icon: Building2,
      isActive:
        pathname.startsWith("/owner/properties") &&
        pathname !== "/owner/properties/add",
    },
    {
      id: "list-property",
      label: "List Your Property",
      href: "/owner/properties/add",
      icon: PlusCircle,
      isActive: pathname === "/owner/properties/add",
    },
    {
      id: "deals",
      label: "Deals",
      href: "/owner/deals",
      icon: Tags,
      isActive: pathname.startsWith("/owner/deals"),
    },
    {
      id: "bookings",
      label: "Booking Details",
      href: "/owner/bookings",
      icon: CalendarCheck,
      isActive: pathname.startsWith("/owner/bookings"),
    },
    {
      id: "revenue",
      label: "Revenue",
      href: "/owner/revenue",
      icon: Wallet,
      isActive: pathname.startsWith("/owner/revenue"),
    },
    {
      id: "profile",
      label: "My Profile",
      href: "/owner/profile",
      icon: User,
      isActive: pathname.startsWith("/owner/profile"),
    },
  ];

  // Derive Current Page Title & Breadcrumbs
  let pageTitle = "Owner Dashboard";
  let breadcrumb = "Dashboard";

  if (pathname === "/owner/dashboard") {
    pageTitle = "Dashboard Overview";
    breadcrumb = "Dashboard";
  } else if (pathname === "/owner/properties/add") {
    pageTitle = "List Your Property";
    breadcrumb = "List Property";
  } else if (pathname.startsWith("/owner/deals")) {
    pageTitle = "Deals Management";
    breadcrumb = "Deals";
  } else if (pathname.startsWith("/owner/properties")) {
    pageTitle = "My Properties";
    breadcrumb = "Properties";
  } else if (pathname.startsWith("/owner/bookings")) {
    pageTitle = "Booking Details";
    breadcrumb = "Bookings";
  } else if (pathname.startsWith("/owner/revenue")) {
    pageTitle = "Revenue & Settlements";
    breadcrumb = "Revenue";
  } else if (pathname.startsWith("/owner/profile")) {
    pageTitle = "My Profile & KYC";
    breadcrumb = "Profile";
  }

  const ownerInitials = owner?.ownerName
    ? owner.ownerName
        .split(" ")
        .map((n) => n[0])
        .slice(0, 2)
        .join("")
        .toUpperCase()
    : "YE";

  return (
    <div className="owner-dashboard-shell min-h-screen bg-[#F8FAFC] flex flex-col lg:flex-row text-slate-800 antialiased">
      {/* Desktop Persistent Sidebar (1024px and above - Exactly 260px wide) */}
      <aside className="hidden lg:flex lg:flex-col w-[260px] shrink-0 sticky top-0 h-screen bg-[#0F172A] text-slate-100 border-r border-slate-800/80 z-30 select-none">
        {/* Brand Header (76px high to align with top header) */}
        <div className="h-[76px] px-6 flex items-center justify-between border-b border-slate-800/80 shrink-0">
          <Link
            href="/owner/dashboard"
            className="flex items-center gap-3 group focus:outline-none focus:ring-2 focus:ring-blue-500 rounded-lg p-1"
          >
            <div className="w-10 h-10 rounded-xl bg-white/10 p-1 flex items-center justify-center border border-white/10 shrink-0">
              <Image
                src="/logo.webp"
                alt="Yatra Expertz"
                width={32}
                height={32}
                className="object-contain"
                priority
              />
            </div>
            <div className="flex flex-col">
              <span className="font-bold tracking-tight text-white text-[15px] leading-tight">
                Yatra Expertz
              </span>
              <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-widest mt-0.5">
                OWNER PORTAL
              </span>
            </div>
          </Link>
        </div>

        {/* Owner Account Snippet (Below Brand) */}
        <div className="px-5 py-3.5 border-b border-slate-800/60 bg-slate-900/40 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-[#1E293B] text-white border border-slate-700/60 flex items-center justify-center font-bold text-xs shrink-0 overflow-hidden">
              {owner?.profileImage ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={owner.profileImage}
                  alt={owner.ownerName}
                  className="w-full h-full object-cover"
                />
              ) : (
                ownerInitials
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-white truncate">
                {owner?.ownerName || "Property Owner"}
              </p>
              <div className="flex items-center gap-1.5 text-xs text-slate-400">
                <span className="truncate">Partner account</span>
                {owner?.verified && (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Main Navigation (Items 1 to 6) */}
        <nav
          className="flex-1 px-3 py-4 space-y-1.5 overflow-y-auto"
          aria-label="Owner dashboard main navigation"
        >
          <p className="px-3 pb-2 text-[11px] font-bold tracking-wider text-slate-500 uppercase">
            MANAGEMENT
          </p>
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = item.isActive;
            return (
              <Link
                key={item.id}
                href={item.href}
                className={`flex items-center gap-3 px-3.5 py-2.5 min-h-[46px] rounded-[10px] text-sm font-medium transition-all ${
                  active
                    ? "bg-[#0066CC] !text-white shadow-sm font-semibold"
                    : "text-slate-300 hover:bg-slate-800/70 hover:text-white"
                }`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    active ? "!text-white" : "text-slate-400"
                  }`}
                />
                <span className={`truncate ${active ? "!text-white" : ""}`}>
                  {item.label}
                </span>
              </Link>
            );
          })}
        </nav>

        {/* Separated Logout Action */}
        <div className="p-4 border-t border-slate-800/80 bg-slate-900/50 shrink-0 space-y-2">
          <button
            onClick={handleLogout}
            className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-slate-400 hover:text-rose-400 hover:bg-rose-950/20 rounded-lg transition-colors focus:outline-none"
          >
            <LogOut className="w-4 h-4" />
            <span>Logout</span>
          </button>
          <div className="px-3 pt-0.5 text-[11px] text-slate-500 truncate">
            Yatra Expertz · Partner portal
          </div>
        </div>
      </aside>

      {/* Mobile Drawer (Below 1024px) */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          {/* Backdrop */}
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs transition-opacity"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />

          {/* Drawer Sidebar */}
          <aside className="fixed top-0 bottom-0 left-0 w-[260px] bg-[#0F172A] text-slate-100 flex flex-col shadow-2xl z-50 animate-in slide-in-from-left duration-200">
            {/* Mobile Brand Header (76px high) */}
            <div className="h-[76px] px-6 flex items-center justify-between border-b border-slate-800/80 shrink-0">
              <Link
                href="/owner/dashboard"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center gap-3"
              >
                <div className="w-10 h-10 rounded-xl bg-white/10 p-1 flex items-center justify-center border border-white/10 shrink-0">
                  <Image
                    src="/logo.webp"
                    alt="Yatra Expertz"
                    width={32}
                    height={32}
                    className="object-contain"
                  />
                </div>
                <div className="flex flex-col">
                  <span className="font-bold tracking-tight text-white text-[15px] leading-tight">
                    Yatra Expertz
                  </span>
                  <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-widest mt-0.5">
                    OWNER PORTAL
                  </span>
                </div>
              </Link>
              <button
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 focus:outline-none"
                aria-label="Close navigation drawer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Mobile Business Pill */}
            <div className="px-5 py-3.5 border-b border-slate-800/60 bg-slate-900/50 shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-full bg-[#1E293B] text-white border border-slate-700/60 flex items-center justify-center font-bold text-xs shrink-0 overflow-hidden">
                  {owner?.profileImage ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={owner.profileImage}
                      alt={owner.ownerName}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    ownerInitials
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-white truncate">
                    {owner?.ownerName || "Property Owner"}
                  </p>
                  <p className="text-xs text-slate-400 truncate">
                    Partner account
                  </p>
                </div>
              </div>
            </div>

            {/* Mobile Nav Links */}
            <nav className="flex-1 px-3 py-4 space-y-1.5 overflow-y-auto">
              <p className="px-3 pb-2 text-[11px] font-bold tracking-wider text-slate-500 uppercase">
                MANAGEMENT
              </p>
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = item.isActive;
                return (
                  <Link
                    key={item.id}
                    href={item.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className={`flex items-center gap-3 px-3.5 py-2.5 min-h-[46px] rounded-[10px] text-sm font-medium transition-all ${
                      active
                        ? "bg-[#0066CC] !text-white font-semibold"
                        : "text-slate-300 hover:bg-slate-800/70 hover:text-white"
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className={`truncate ${active ? "!text-white font-semibold" : ""}`}>
                      {item.label}
                    </span>
                  </Link>
                );
              })}
            </nav>

            {/* Mobile Logout */}
            <div className="p-4 border-t border-slate-800/80 bg-slate-900/60 shrink-0">
              <button
                onClick={handleLogout}
                className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-slate-400 hover:text-rose-400 hover:bg-rose-950/20 rounded-lg transition-colors"
              >
                <LogOut className="w-4 h-4" />
                <span>Logout</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Column */}
      <div className="flex-1 min-w-0 flex flex-col bg-[#F8FAFC]">
        {/* Top Header (Exactly 76px high) */}
        <header className="owner-header sticky top-0 z-[100] h-[76px] bg-white border-b border-slate-200 px-4 sm:px-[28px] flex items-center justify-between shadow-2xs overflow-visible">
          {/* Left: Mobile Toggle & Page Title */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-xl text-slate-600 hover:text-slate-900 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
              aria-label="Open navigation sidebar"
            >
              <Menu className="w-6 h-6" />
            </button>

            <div className="flex flex-col min-w-0">
              <div className="flex items-center gap-1.5 text-xs text-slate-400 font-medium">
                <span>Owner Portal</span>
                <span>/</span>
                <span className="text-[#0066CC] font-semibold">{breadcrumb}</span>
              </div>
              <h1 className="text-[18px] sm:text-[20px] font-bold text-slate-900 tracking-tight truncate leading-tight mt-0.5">
                {pageTitle}
              </h1>
            </div>
          </div>

          {/* Right: Notifications & Profile Widget */}
          <div className="flex items-center gap-3 sm:gap-4 shrink-0">
            {/* Notifications Button */}
            <div className="relative" ref={notificationsRef}>
              <button
                onClick={handleToggleNotifications}
                className="relative p-2.5 rounded-full text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors border border-slate-200/80 focus:outline-none focus:ring-2 focus:ring-blue-500"
                aria-label={`View notifications (${unreadNotifications} unread)`}
              >
                <Bell className="w-4 h-4" />
                {unreadNotifications > 0 && (
                  <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-rose-500 ring-2 ring-white" />
                )}
              </button>

              {/* Notifications Dropdown Panel */}
              {notificationsOpen && (
                <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white rounded-2xl shadow-xl border border-slate-200/90 py-2 z-[200] animate-in fade-in slide-in-from-top-2 duration-150">
                  <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-slate-900 text-sm">Notifications</span>
                      {unreadNotifications > 0 && (
                        <span className="bg-blue-50 text-[#0066CC] text-xs px-2 py-0.5 rounded-full font-medium">
                          {unreadNotifications} new
                        </span>
                      )}
                    </div>
                    {unreadNotifications > 0 && (
                      <button
                        onClick={markAllNotificationsRead}
                        className="text-xs text-[#0066CC] hover:text-blue-700 font-semibold transition-colors"
                      >
                        Mark all as read
                      </button>
                    )}
                  </div>

                  <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                    {notificationsLoading ? (
                      <div className="py-8 text-center text-xs text-slate-400">Loading notifications...</div>
                    ) : notificationsList.length === 0 ? (
                      <div className="py-8 px-4 text-center">
                        <div className="w-10 h-10 mx-auto mb-2 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center">
                          <Bell className="w-5 h-5" />
                        </div>
                        <p className="text-sm font-medium text-slate-700">No notifications yet</p>
                        <p className="text-xs text-slate-500 mt-0.5">New booking and property alerts will appear here.</p>
                      </div>
                    ) : (
                      notificationsList.slice(0, 6).map((item) => (
                        <div
                          key={item._id}
                          className={`p-3.5 hover:bg-slate-50/80 transition-colors ${!item.isRead ? "bg-blue-50/30" : ""}`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-xs font-semibold text-slate-800">{item.title}</p>
                            <span className="text-[10px] text-slate-400 shrink-0">
                              {new Date(item.createdAt).toLocaleDateString("en-IN", { month: "short", day: "numeric" })}
                            </span>
                          </div>
                          <p className="text-xs text-slate-600 mt-1 line-clamp-2">{item.message}</p>
                        </div>
                      ))
                    )}
                  </div>

                  <div className="px-4 py-2 border-t border-slate-100 text-center">
                    <Link
                      href="/owner/bookings"
                      className="text-xs text-[#0066CC] hover:text-blue-700 font-semibold inline-flex items-center gap-1"
                    >
                      <span>Manage all bookings</span>
                      <ExternalLink className="w-3 h-3" />
                    </Link>
                  </div>
                </div>
              )}
            </div>

            {/* Vertical Divider */}
            <div className="h-8 w-[1px] bg-slate-200 hidden sm:block" />

            {/* Profile Dropdown */}
            <div className="relative" ref={profileRef}>
              <button
                onClick={() => setProfileDropdownOpen(!profileDropdownOpen)}
                className="flex items-center gap-2.5 p-1 rounded-xl hover:bg-slate-100 transition-colors focus:outline-none"
                aria-expanded={profileDropdownOpen}
                aria-haspopup="true"
              >
                <div className="w-9 h-9 rounded-full bg-blue-100 text-[#0066CC] border border-blue-200 flex items-center justify-center font-bold text-xs shadow-2xs overflow-hidden shrink-0">
                  {owner?.profileImage ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img src={owner.profileImage} alt={owner.ownerName} className="w-full h-full object-cover" />
                  ) : (
                    ownerInitials
                  )}
                </div>
                <div className="hidden sm:block text-left leading-tight">
                  <p className="text-xs font-bold text-slate-900 truncate max-w-[130px]">{owner?.ownerName || "Property Owner"}</p>
                  <p className="text-[10px] text-slate-400 font-medium truncate">Partner account</p>
                </div>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400 hidden sm:block" />
              </button>

              {profileDropdownOpen && (
                <div className="absolute right-0 mt-2 w-64 bg-white rounded-2xl shadow-xl border border-slate-200/90 py-2 z-[200] animate-in fade-in slide-in-from-top-2 duration-150">
                  <div className="px-4 py-3 border-b border-slate-100">
                    <p className="text-sm font-bold text-slate-900">{owner?.ownerName || "Property Owner"}</p>
                    <p className="text-xs text-slate-500 truncate mt-0.5">{owner?.email}</p>
                    {owner?.verified && (
                      <div className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                        <ShieldCheck className="w-3 h-3 text-emerald-600" />
                        <span>KYC Verified</span>
                      </div>
                    )}
                  </div>
                  <div className="py-1">
                    <Link href="/owner/profile" className="flex items-center gap-3 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 hover:text-blue-600 transition-colors">
                      <User className="w-4 h-4 text-slate-400" />
                      <span>My Profile & KYC</span>
                    </Link>
                    <Link href="/owner/properties" className="flex items-center gap-3 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 hover:text-blue-600 transition-colors">
                      <Building2 className="w-4 h-4 text-slate-400" />
                      <span>My Properties</span>
                    </Link>
                    <Link href="/owner/revenue" className="flex items-center gap-3 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 hover:text-blue-600 transition-colors">
                      <Wallet className="w-4 h-4 text-slate-400" />
                      <span>Revenue</span>
                    </Link>
                  </div>
                  <div className="pt-1 border-t border-slate-100">
                    <button
                      onClick={handleLogout}
                      className="w-full flex items-center gap-3 px-4 py-2.5 text-sm font-medium text-red-600 hover:bg-red-50 transition-colors text-left"
                    >
                      <LogOut className="w-4 h-4 text-red-500" />
                      <span>Logout</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Content Body (Exact 28px padding) */}
        <main className="flex-1 p-4 sm:p-[28px] w-full min-w-0">
          {children}
        </main>
      </div>
    </div>
  );
}
