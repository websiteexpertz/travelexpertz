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

      <div className={styles.mainCol}>
        {/* Top header */}
        <header className={styles.topbar}>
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
