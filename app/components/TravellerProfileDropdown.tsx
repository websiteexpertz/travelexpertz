"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { UserRound, CalendarDays, Heart, ChevronRight, LogOut } from "lucide-react";
import styles from "./TravellerProfileDropdown.module.css";

interface TravellerProfileDropdownProps {
  profileImage?: string;
  travellerName?: string;
  isMobile?: boolean;
}

export default function TravellerProfileDropdown({
  profileImage,
  travellerName = "Traveller",
  isMobile = false,
}: TravellerProfileDropdownProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [imageError, setImageError] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const initials = (() => {
    if (!travellerName || !travellerName.trim()) return "YE";
    const parts = travellerName.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  })();

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    }
    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isOpen]);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setIsOpen(false);
    }
    if (isOpen) {
      window.addEventListener("keydown", handleKeyDown);
    }
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen]);

  const menuItems = [
    { id: "my-profile", label: "My Profile", href: "/traveller/profile", icon: UserRound },
    { id: "my-bookings", label: "My Bookings", href: "/traveller/bookings", icon: CalendarDays },
    { id: "wishlist", label: "Wishlist", href: "/traveller/wishlist", icon: Heart },
  ];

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
    setIsOpen(false);
    window.location.href = "/";
  };

  const hasValidPhoto = Boolean(profileImage && profileImage.trim() && !imageError);

  return (
    <div className={styles.dropdownWrapper} ref={containerRef}>
      <button
        type="button"
        className={`${styles.avatarButton} ${isMobile ? styles.mobileButton : ""}`}
        style={{
          width: isMobile ? "38px" : "44px",
          height: isMobile ? "38px" : "44px",
          borderRadius: "50%",
          border: "2px solid #FFFFFF",
          padding: 0,
          margin: 0,
          overflow: "hidden",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: "#0F172A",
          flexShrink: 0,
        }}
        onClick={() => setIsOpen((prev) => !prev)}
        aria-label="Open traveller account menu"
        aria-expanded={isOpen}
        aria-haspopup="menu"
        aria-controls="traveller-profile-dropdown-menu"
      >
        {hasValidPhoto ? (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img
            src={profileImage}
            alt={travellerName || "Traveller Profile"}
            className={styles.avatarImage}
            onError={() => setImageError(true)}
          />
        ) : (
          <span className={styles.avatarInitials} aria-hidden="true">
            {initials}
          </span>
        )}
      </button>

      {isOpen && (
        <div
          id="traveller-profile-dropdown-menu"
          role="menu"
          aria-label="Traveller quick navigation"
          className={styles.dropdownMenu}
        >
          {menuItems.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.id}
                href={item.href}
                role="menuitem"
                className={styles.menuItem}
                onClick={() => setIsOpen(false)}
              >
                <div className={styles.menuItemLeft}>
                  <Icon className={styles.leftIcon} aria-hidden="true" />
                  <span className={styles.itemLabel}>{item.label}</span>
                </div>
                <ChevronRight className={styles.chevronIcon} aria-hidden="true" />
              </Link>
            );
          })}

          <div className={styles.menuDivider} role="separator" />

          <button
            type="button"
            role="menuitem"
            className={`${styles.menuItem} ${styles.logoutItem}`}
            onClick={handleLogout}
          >
            <div className={styles.menuItemLeft}>
              <LogOut className={styles.logoutIcon} aria-hidden="true" />
              <span className={styles.itemLabel}>Logout</span>
            </div>
          </button>
        </div>
      )}
    </div>
  );
}
