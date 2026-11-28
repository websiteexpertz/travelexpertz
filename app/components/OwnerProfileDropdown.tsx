"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { UserRound, LayoutDashboard, Building2, ChevronRight, LogOut } from "lucide-react";
import styles from "./OwnerProfileDropdown.module.css";

interface OwnerProfileDropdownProps {
  profileImage?: string;
  ownerName?: string;
  isMobile?: boolean;
}

export default function OwnerProfileDropdown({
  profileImage,
  ownerName = "Property Owner",
  isMobile = false,
}: OwnerProfileDropdownProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [imageError, setImageError] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  // Derive authoritative initials from owner name
  const initials = (() => {
    if (!ownerName || !ownerName.trim()) return "YE";
    const parts = ownerName.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 1) {
      return parts[0].slice(0, 2).toUpperCase();
    }
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  })();

  // Close on outside click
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
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isOpen]);

  // Close on Escape key
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setIsOpen(false);
      }
    }

    if (isOpen) {
      window.addEventListener("keydown", handleKeyDown);
    }
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  // Dropdown menu items matching exact specifications
  const menuItems = [
    {
      id: "my-profile",
      label: "My Profile",
      href: "/owner/profile",
      icon: UserRound,
    },
    {
      id: "dashboard",
      label: "Dashboard",
      href: "/owner/dashboard",
      icon: LayoutDashboard,
    },
    {
      id: "list-property",
      label: "List Property",
      href: "/owner/properties/add",
      icon: Building2,
    },
  ];

  const handleLogout = async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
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
      {/* 44px Circular Profile Photograph Button */}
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
        aria-label="Open owner account menu"
        aria-expanded={isOpen}
        aria-haspopup="menu"
        aria-controls="owner-profile-dropdown-menu"
      >
        {hasValidPhoto ? (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img
            src={profileImage}
            alt={ownerName || "Owner Profile"}
            className={styles.avatarImage}
            onError={() => setImageError(true)}
          />
        ) : (
          <span className={styles.avatarInitials} aria-hidden="true">
            {initials}
          </span>
        )}
      </button>

      {/* 3-Option Dropdown Menu */}
      {isOpen && (
        <div
          id="owner-profile-dropdown-menu"
          role="menu"
          aria-label="Owner quick navigation"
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
