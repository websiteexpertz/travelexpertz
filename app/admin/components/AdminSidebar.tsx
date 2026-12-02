"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import {
  Building2,
  CalendarCheck,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  Headphones,
  LayoutDashboard,
  LayoutTemplate,
  LogOut,
  MapPin,
  Settings,
  ShieldCheck,
  Tags,
  Users,
  X,
} from "lucide-react";
import styles from "../admin-design.module.css";

export interface NavSubItem {
  label: string;
  href: string;
}

export interface NavGroup {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  href?: string;
  items?: NavSubItem[];
}

export const ADMIN_NAV_GROUPS: NavGroup[] = [
  {
    id: "dashboard",
    label: "Dashboard",
    icon: LayoutDashboard,
    href: "/admin",
  },
  {
    id: "properties",
    label: "Property Management",
    icon: Building2,
    items: [
      { label: "Hotels", href: "/admin/hotels" },
      { label: "Manage Hotels", href: "/admin/hotels/manage" },
      { label: "Homestays", href: "/admin/homestays" },
      { label: "Luxury Properties", href: "/admin/luxury" },
      { label: "Property Approvals", href: "/admin/property-approvals" },
    ],
  },
  {
    id: "bookings",
    label: "Booking Management",
    icon: CalendarCheck,
    items: [
      { label: "All Bookings", href: "/admin/bookings" },
      { label: "Service Bookings", href: "/admin/service-bookings" },
      { label: "Cab Bookings", href: "/admin/cab-bookings" },
      { label: "Cab Management", href: "/admin/cabs" },
    ],
  },
  {
    id: "users",
    label: "User Management",
    icon: Users,
    items: [{ label: "Users & Owners", href: "/admin/users" }],
  },
  {
    id: "deals",
    label: "Deals & Promotions",
    icon: Tags,
    items: [
      { label: "Deals & Offers", href: "/admin/deals" },
      { label: "Packages", href: "/admin/packages" },
    ],
  },
  {
    id: "destinations",
    label: "Destinations",
    icon: MapPin,
    items: [
      { label: "Explore Destinations", href: "/admin/destinations/explore" },
      { label: "Lesser Known Destinations", href: "/admin/destinations" },
      { label: "Hero Banners", href: "/admin/hero-banners" },
      { label: "Destinations CMS", href: "/admin/destinations-cms" },
    ],
  },
  {
    id: "website",
    label: "Website Management",
    icon: LayoutTemplate,
    items: [
      { label: "About Us", href: "/admin/about" },
      { label: "About Us Images", href: "/admin/about-us-images" },
      { label: "Blogs", href: "/admin/blogs" },
      { label: "Upcoming Events", href: "/admin/events" },
      { label: "Services", href: "/admin/services" },
      { label: "Why Us", href: "/admin/whyus" },
    ],
  },
  {
    id: "support",
    label: "Customer Support",
    icon: Headphones,
    items: [
      { label: "Inquiries", href: "/admin/inquiries" },
      { label: "Reviews", href: "/admin/reviews" },
      { label: "Testimonials", href: "/admin/testimonials" },
      { label: "Communications", href: "/admin/communications" },
    ],
  },
  {
    id: "administration",
    label: "Administration",
    icon: Settings,
    items: [
      { label: "Cancellation Policy", href: "/admin/cancellation-policy" },
      { label: "FAQs", href: "/admin/faqs" },
      { label: "Form Fields", href: "/admin/form-fields" },
    ],
  },
];

export function resolveAdminRouteMeta(pathname: string): {
  title: string;
  breadcrumb: string;
} {
  if (pathname === "/admin") {
    return { title: "Dashboard", breadcrumb: "Admin Portal / Dashboard" };
  }
  if (pathname.startsWith("/admin/destinations/explore")) {
    return {
      title: "Explore Destinations",
      breadcrumb: "Admin Portal / Destinations / Explore",
    };
  }
  for (const group of ADMIN_NAV_GROUPS) {
    if (group.href && pathname === group.href) {
      return { title: group.label, breadcrumb: `Admin Portal / ${group.label}` };
    }
    if (group.items) {
      for (const item of group.items) {
        if (pathname === item.href || pathname.startsWith(`${item.href}/`)) {
          return {
            title: item.label,
            breadcrumb: `Admin Portal / ${group.label} / ${item.label}`,
          };
        }
      }
    }
  }
  return { title: "Super Admin", breadcrumb: "Admin Portal" };
}

interface AdminSidebarProps {
  collapsed?: boolean;
  adminUsername?: string;
  onLogout: () => void;
  isMobileDrawer?: boolean;
  onCloseMobile?: () => void;
  onRequestExpand?: () => void;
}

export default function AdminSidebar({
  collapsed = false,
  adminUsername = "Administrator",
  onLogout,
  isMobileDrawer = false,
  onCloseMobile,
  onRequestExpand,
}: AdminSidebarProps) {
  const pathname = usePathname();
  const [openGroupIds, setOpenGroupIds] = useState<string[]>(["properties"]);

  // Automatically expand the group containing the active route
  useEffect(() => {
    for (const group of ADMIN_NAV_GROUPS) {
      if (
        group.items?.some(
          (item) => pathname === item.href || pathname.startsWith(`${item.href}/`),
        )
      ) {
        setOpenGroupIds((prev) =>
          prev.includes(group.id) ? prev : [...prev, group.id],
        );
      }
    }
  }, [pathname]);

  const toggleGroup = (groupId: string) => {
    if (collapsed && onRequestExpand) {
      onRequestExpand();
      setOpenGroupIds((prev) =>
        prev.includes(groupId) ? prev : [...prev, groupId],
      );
      return;
    }
    setOpenGroupIds((prev) =>
      prev.includes(groupId)
        ? prev.filter((id) => id !== groupId)
        : [...prev, groupId],
    );
  };

  const handleLinkClick = () => {
    if (isMobileDrawer && onCloseMobile) {
      onCloseMobile();
    }
  };

  const isCompact = collapsed && !isMobileDrawer;

  return (
    <aside className={styles.adminSidebar} aria-label="Super Admin Navigation">
      {/* Top Section: Combined Branding & Super Admin Designation */}
      <div className={styles.sidebarTop}>
        <div
          className={`${styles.brandRow} ${isCompact ? styles.brandRowCollapsed : ""}`}
        >
          <Link
            href="/admin"
            onClick={handleLinkClick}
            style={{
              display: "flex",
              alignItems: "center",
              gap: "12px",
              textDecoration: "none",
              minWidth: 0,
              flex: 1,
              justifyContent: isCompact ? "center" : "flex-start",
            }}
          >
            <div className={styles.brandLogoBox}>
              <Image
                src="/logo.webp"
                alt="Yatra Expertz"
                width={40}
                height={40}
                className="object-contain"
                priority
              />
            </div>
            {!isCompact && (
              <div className={styles.brandText}>
                <span className={styles.brandTitle}>Yatra Expertz</span>
                <span className={styles.brandSubtitle}>
                  <ShieldCheck className="w-[14px] h-[14px] shrink-0 text-[#94A3B8]" />
                  <span>Super Admin</span>
                </span>
              </div>
            )}
          </Link>

          {isMobileDrawer && onCloseMobile && (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close navigation menu"
              style={{
                background: "transparent",
                border: "none",
                color: "#94A3B8",
                cursor: "pointer",
                padding: "4px",
                display: "inline-flex",
              }}
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>
      </div>

      {/* Middle Section: Independent Scrollable Navigation */}
      {!isCompact && <div className={styles.navSectionLabel}>WORKSPACE</div>}
      <nav className={styles.sidebarNav}>
        {ADMIN_NAV_GROUPS.map((group) => {
          const Icon = group.icon;
          const isSingle = Boolean(group.href);
          const isGroupActive = isSingle
            ? pathname === group.href
            : Boolean(
                group.items?.some(
                  (item) =>
                    pathname === item.href || pathname.startsWith(`${item.href}/`),
                ),
              );
          const isExpanded = !isCompact && openGroupIds.includes(group.id);

          if (isSingle && group.href) {
            return (
              <Link
                key={group.id}
                href={group.href}
                onClick={handleLinkClick}
                title={isCompact ? group.label : undefined}
                className={`${styles.navItem} ${
                  isGroupActive ? styles.navItemActive : ""
                } ${isCompact ? styles.navItemCollapsed : ""}`}
              >
                <span className={styles.navItemLeft}>
                  <Icon className={styles.navIcon} />
                  {!isCompact && <span className={styles.navLabel}>{group.label}</span>}
                </span>
              </Link>
            );
          }

          return (
            <div key={group.id}>
              <button
                type="button"
                onClick={() => toggleGroup(group.id)}
                title={isCompact ? group.label : undefined}
                aria-expanded={isExpanded}
                className={`${styles.navItem} ${
                  isGroupActive && isCompact ? styles.navItemActive : ""
                } ${isCompact ? styles.navItemCollapsed : ""}`}
              >
                <span className={styles.navItemLeft}>
                  <Icon className={styles.navIcon} />
                  {!isCompact && <span className={styles.navLabel}>{group.label}</span>}
                </span>
                {!isCompact &&
                  (isExpanded ? (
                    <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                  ) : (
                    <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                  ))}
              </button>

              {isExpanded && group.items && (
                <div className={styles.subNavList}>
                  {group.items.map((sub) => {
                    const subActive =
                      pathname === sub.href ||
                      (sub.href !== "/admin/hotels" &&
                        pathname.startsWith(`${sub.href}/`));
                    return (
                      <Link
                        key={sub.href}
                        href={sub.href}
                        onClick={handleLinkClick}
                        className={`${styles.subNavLink} ${
                          subActive ? styles.subNavLinkActive : ""
                        }`}
                      >
                        {sub.label}
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </nav>

      {/* Bottom Section: Anchored Website Link & Logout */}
      <div className={styles.sidebarBottom}>
        <Link
          href="/"
          onClick={handleLinkClick}
          title={isCompact ? "View Live Website" : undefined}
          className={`${styles.navItem} ${isCompact ? styles.navItemCollapsed : ""}`}
        >
          <span className={styles.navItemLeft}>
            <ExternalLink className={styles.navIcon} />
            {!isCompact && <span className={styles.navLabel}>View Live Website</span>}
          </span>
        </Link>

        <button
          type="button"
          onClick={onLogout}
          title={isCompact ? "Logout" : undefined}
          className={`${styles.logoutBtn} ${isCompact ? styles.logoutBtnCollapsed : ""}`}
        >
          <LogOut className="w-4 h-4 shrink-0" />
          {!isCompact && <span>Logout</span>}
        </button>
      </div>
    </aside>
  );
}
