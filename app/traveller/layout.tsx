"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  UserRound,
  CalendarDays,
  ReceiptText,
  Star,
  Heart,
  Headset,
  ShieldCheck,
  Globe,
  LogOut,
  Bell,
  Menu,
  X,
} from "lucide-react";
import styles from "./dashboard.module.css";

const NAV_ITEMS = [
  { href: "/traveller/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/traveller/profile", label: "My Profile", icon: UserRound },
  { href: "/traveller/bookings", label: "My Bookings", icon: CalendarDays },
  { href: "/traveller/payments", label: "Payment History", icon: ReceiptText },
  { href: "/traveller/reviews", label: "My Reviews", icon: Star },
  { href: "/traveller/wishlist", label: "Wishlist", icon: Heart },
  { href: "/traveller/support", label: "Customer Support", icon: Headset },
  { href: "/traveller/settings", label: "Account & Security", icon: ShieldCheck },
];

function initialsOf(name: string) {
  const parts = (name || "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "YE";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export default function TravellerLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [authState, setAuthState] = useState<"loading" | "ready" | "denied">("loading");
  const [profile, setProfile] = useState<{ name: string; image: string }>({ name: "", image: "" });
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [lastPathname, setLastPathname] = useState(pathname);

  // Close drawer on route change (adjust state during render)
  if (lastPathname !== pathname) {
    setLastPathname(pathname);
    setMobileMenuOpen(false);
  }

  // Body scroll lock + Escape + desktop resize for the mobile drawer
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
      if (e.key === "Escape") setMobileMenuOpen(false);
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

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch("/api/auth/session", { credentials: "include", cache: "no-store" });
        const data = await res.json().catch(() => ({}));
        if (!active) return;
        if (!res.ok || !data.authenticated) {
          router.replace("/auth/login");
          return;
        }
        if (data.role === "owner") {
          router.replace("/owner/dashboard");
          return;
        }
        setAuthState("ready");
        try {
          const p = await fetch("/api/auth/user-profile", { credentials: "include", cache: "no-store" });
          if (p.ok) {
            const pj = await p.json();
            if (active) {
              setProfile({
                name: pj.name || pj.email || "Traveller",
                image: pj.image || "",
              });
            }
          }
        } catch {
          // Profile fetch is non-blocking.
        }
      } catch {
        if (active) router.replace("/auth/login");
      }
    })();
    return () => {
      active = false;
    };
  }, [router]);

  const handleLogout = async () => {
    try {
      await fetch("/api/user/logout", { method: "POST", credentials: "include" });
    } catch {
      // Ignore network errors on logout
    }
    localStorage.removeItem("user");
    localStorage.removeItem("owner");
    localStorage.removeItem("ownerToken");
    localStorage.removeItem("token");
    router.replace("/");
  };

  if (authState !== "ready") {
    return (
      <div className={styles.authGate} role="status">
        <span className={styles.spinner} />
        <p>Loading your traveller dashboard…</p>
      </div>
    );
  }

  const avatar =
    profile.image && profile.image.trim() ? (
      /* eslint-disable-next-line @next/next/no-img-element */
      <img src={profile.image} alt={profile.name} className={styles.avatarImg} />
    ) : (
      <span className={styles.avatarInitials}>{initialsOf(profile.name)}</span>
    );

  return (
    <div className={styles.shell}>
      {/* Desktop sidebar */}
      <aside className={styles.sidebar}>
        <Link href="/" className={styles.brand}>
          <span className={styles.brandLogo}>
            <Image src="/logo.webp" alt="Yatra Expertz" width={40} height={40} />
          </span>
          <span className={styles.brandText}>
            <strong>Yatra Expertz</strong>
            <small>Traveller Portal</small>
          </span>
        </Link>

        <div className={styles.sidebarProfile}>
          <span className={styles.sidebarAvatar}>{avatar}</span>
          <div className={styles.sidebarProfileText}>
            <strong>{profile.name || "Traveller"}</strong>
            <small>Traveller Account</small>
          </div>
        </div>

        <nav className={styles.nav} aria-label="Traveller dashboard">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/traveller/dashboard"
                ? pathname === item.href
                : pathname?.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`${styles.navItem} ${active ? styles.navItemActive : ""}`}
                aria-current={active ? "page" : undefined}
              >
                <Icon size={19} aria-hidden="true" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className={styles.sidebarFooter}>
          <Link href="/" className={styles.navItem}>
            <Globe size={19} aria-hidden="true" />
            <span>Back to Website</span>
          </Link>
          <button type="button" className={`${styles.navItem} ${styles.navLogout}`} onClick={handleLogout}>
            <LogOut size={19} aria-hidden="true" />
            <span>Logout</span>
          </button>
        </div>
      </aside>

      {/* Mobile navigation drawer (below 1024px) */}
      {mobileMenuOpen && (
        <div className={styles.drawerOverlay} onClick={() => setMobileMenuOpen(false)}>
          <aside
            className={styles.drawer}
            role="dialog"
            aria-modal="true"
            aria-label="Traveller navigation"
            onClick={(e) => e.stopPropagation()}
          >
            <div className={styles.drawerHead}>
              <Link href="/" className={styles.brand} onClick={() => setMobileMenuOpen(false)}>
                <span className={styles.brandLogo}>
                  <Image src="/logo.webp" alt="Yatra Expertz" width={40} height={40} />
                </span>
                <span className={styles.brandText}>
                  <strong>Yatra Expertz</strong>
                  <small>Traveller Portal</small>
                </span>
              </Link>
              <button
                type="button"
                className={styles.drawerClose}
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
              >
                <X size={22} aria-hidden="true" />
              </button>
            </div>

            <div className={styles.sidebarProfile}>
              <span className={styles.sidebarAvatar}>{avatar}</span>
              <div className={styles.sidebarProfileText}>
                <strong>{profile.name || "Traveller"}</strong>
                <small>Traveller Account</small>
              </div>
            </div>

            <nav className={styles.nav} aria-label="Traveller dashboard">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active =
                  item.href === "/traveller/dashboard"
                    ? pathname === item.href
                    : pathname?.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className={`${styles.navItem} ${active ? styles.navItemActive : ""}`}
                    aria-current={active ? "page" : undefined}
                  >
                    <Icon size={19} aria-hidden="true" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>

            <div className={styles.sidebarFooter}>
              <Link href="/" className={styles.navItem} onClick={() => setMobileMenuOpen(false)}>
                <Globe size={19} aria-hidden="true" />
                <span>Back to Website</span>
              </Link>
              <button type="button" className={`${styles.navItem} ${styles.navLogout}`} onClick={handleLogout}>
                <LogOut size={19} aria-hidden="true" />
                <span>Logout</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      <div className={styles.mainCol}>
        {/* Top header */}
        <header className={styles.topbar}>
          <button
            type="button"
            className={styles.hamburger}
            onClick={() => setMobileMenuOpen(true)}
            aria-label="Open navigation menu"
            aria-expanded={mobileMenuOpen}
          >
            <Menu size={22} aria-hidden="true" />
          </button>
          <div className={styles.topbarTitles} />
          <button type="button" className={styles.bell} aria-label="Notifications">
            <Bell size={20} />
          </button>
          <Link href="/traveller/profile" className={styles.topbarAvatar} aria-label="My profile">
            {avatar}
          </Link>
        </header>

        <main className={styles.content}>{children}</main>
      </div>
    </div>
  );
}
