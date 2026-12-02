"use client";

import { useState, useEffect } from "react";
import Image from "next/image";
import Link from "next/link";
import { UserRound, LayoutDashboard, Building2, ChevronRight } from "lucide-react";
import OwnerProfileDropdown from "./OwnerProfileDropdown";
import TravellerProfileDropdown from "./TravellerProfileDropdown";
import { headerNavItems, type HeaderNavigationKey } from "./header-navigation";

type HeaderLoggedInProps = {
  currentPage?: HeaderNavigationKey
    | "luxury"
    | "verified"
    | "profile"
    | "bookings"
    | "wishlist"
    | "transactions";
  userName?: string;
  isHeroPage?: boolean;
  solidHeader?: boolean;
  isOwner?: boolean;
  ownerProfile?: { profileImage?: string; ownerName?: string } | null;
  travellerProfile?: { profileImage?: string; travellerName?: string } | null;
};

export default function HeaderLoggedIn({
  currentPage,
  userName = "User",
  isHeroPage = false,
  solidHeader = false,
  isOwner = false,
  ownerProfile = null,
  travellerProfile = null,
}: HeaderLoggedInProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 50);
    };
    window.addEventListener("scroll", handleScroll, { passive: true });
    handleScroll();
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const handleLogout = () => {
    localStorage.removeItem("user");
    localStorage.removeItem("ownerToken");
    localStorage.removeItem("token");
    localStorage.removeItem("owner");
    window.location.href = "/";
  };

  return (
    <>
      <header
        className={`${isHeroPage && !scrolled && !solidHeader ? "header-hero" : scrolled || solidHeader || !isHeroPage ? "header-scrolled" : ""}`}
        style={{
          position: "fixed",
          top: 0,
          left: 0,
          right: 0,
          width: "100%",
          zIndex: 1000,
          backgroundColor: "transparent",
          boxShadow: "none",
          transition:
            "background-color 0.4s cubic-bezier(0.4, 0, 0.2, 1), box-shadow 0.4s cubic-bezier(0.4, 0, 0.2, 1)",
        }}
      >
        <div
          className="w-full px-4 lg:px-8"
          style={{
            position: "relative",
            overflow: "visible",
          }}
        >
          <div className="flex items-center travel-header-row" style={{ height: "76px", width: "100%" }}>
            <Link
              href="/"
              aria-label="YatraExpertz Home"
              className="relative flex items-center justify-center shrink-0 overflow-hidden header-logo-link transition-transform hover:scale-105"
              style={{
                height: "40px",
                width: "58px",
                maxHeight: "40px",
                maxWidth: "58px",
              }}
            >
              <Image
                src="/logo.webp"
                alt="YatraExpertz — Har Yatra Banaye Yadgaar"
                fill
                sizes="(max-width: 768px) 56px, 58px"
                className="object-contain"
                style={{ objectFit: "contain" }}
                priority
              />
            </Link>

            {/* Desktop Navigation */}
            <nav
              aria-label="Primary"
              className="hidden lg:flex travel-header-nav"
            >
              {headerNavItems.map((item) => {
                const isActive = currentPage === item.key;
                const resolvedHref =
                  item.key === "list-property" && isOwner
                    ? "/owner/properties/add"
                    : item.href;

                return (
                  <Link
                    key={item.key}
                    href={resolvedHref}
                    aria-current={isActive ? "page" : undefined}
                    className="nav-link"
                    style={{
                      fontSize: "0.95rem",
                      fontWeight: "600",
                      padding: "0.7rem 0.35rem",
                      color: isActive
                        ? "#0B6DFF"
                        : isHeroPage && !scrolled
                          ? "white"
                          : scrolled || !isHeroPage
                            ? "#1E293B"
                            : "white",
                      transition: "all 0.3s cubic-bezier(0.4, 0, 0.2, 1)",
                      cursor: "pointer",
                      position: "relative",
                      paddingBottom: "0.35rem",
                      borderBottom: isActive
                        ? "2px solid #0B6DFF"
                        : "2px solid transparent",
                    }}
                    onMouseEnter={(e) => {
                      if (!isActive) {
                        e.currentTarget.style.color = "#0B6DFF";
                        e.currentTarget.style.opacity = "0.8";
                      }
                    }}
                    onMouseLeave={(e) => {
                      if (!isActive) {
                        e.currentTarget.style.color =
                          isHeroPage && !scrolled
                            ? "white"
                            : scrolled || !isHeroPage
                              ? "#1E293B"
                              : "white";
                        e.currentTarget.style.opacity = "1";
                      }
                    }}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>

            {/* Desktop User Actions — single circular profile photo for both roles */}
            <div
              className="desktop-user-actions"
              style={{
                display: "none",
                alignItems: "center",
                justifyContent: "flex-end",
                gap: "0.75rem",
                position: "relative",
                overflow: "visible",
              }}
            >
              {isOwner && ownerProfile ? (
                <OwnerProfileDropdown
                  profileImage={ownerProfile.profileImage}
                  ownerName={ownerProfile.ownerName}
                />
              ) : (
                <TravellerProfileDropdown
                  profileImage={travellerProfile?.profileImage}
                  travellerName={travellerProfile?.travellerName || userName}
                />
              )}
            </div>

            {/* Mobile Hamburger Menu Button */}
            <button
              className="header-mobile-menu-toggle lg:hidden ml-auto p-2 flex items-center justify-center"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              aria-label="Toggle menu"
              style={{
                width: "44px",
                height: "44px",
                color: scrolled ? "var(--primary)" : "white",
                backgroundColor: mobileMenuOpen
                  ? scrolled
                    ? "#f0f9ff"
                    : "rgba(255, 255, 255, 0.2)"
                  : "transparent",
                border: "none",
                borderRadius: "12px",
                cursor: "pointer",
                transition: "all 0.3s cubic-bezier(0.4, 0, 0.2, 1)",
                position: "relative",
              }}
            >
              {/* Animated Hamburger Icon */}
              <div
                style={{
                  width: "22px",
                  height: "16px",
                  position: "relative",
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "space-between",
                }}
              >
                <span
                  style={{
                    display: "block",
                    width: "100%",
                    height: "2.5px",
                    backgroundColor: "var(--primary)",
                    borderRadius: "2px",
                    transition: "all 0.3s cubic-bezier(0.4, 0, 0.2, 1)",
                    transform: mobileMenuOpen
                      ? "rotate(45deg) translate(5px, 5px)"
                      : "rotate(0) translate(0, 0)",
                  }}
                />
                <span
                  style={{
                    display: "block",
                    width: "100%",
                    height: "2.5px",
                    backgroundColor: "var(--primary)",
                    borderRadius: "2px",
                    transition: "all 0.3s cubic-bezier(0.4, 0, 0.2, 1)",
                    opacity: mobileMenuOpen ? 0 : 1,
                    transform: mobileMenuOpen
                      ? "translateX(-10px)"
                      : "translateX(0)",
                  }}
                />
                <span
                  style={{
                    display: "block",
                    width: "100%",
                    height: "2.5px",
                    backgroundColor: "var(--primary)",
                    borderRadius: "2px",
                    transition: "all 0.3s cubic-bezier(0.4, 0, 0.2, 1)",
                    transform: mobileMenuOpen
                      ? "rotate(-45deg) translate(5px, -5px)"
                      : "rotate(0) translate(0, 0)",
                  }}
                />
              </div>
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Menu Overlay */}
      <div
        className="lg:hidden"
        style={{
          position: "fixed",
          inset: 0,
          top: "76px",
          backgroundColor: "rgba(0, 0, 0, 0.4)",
          backdropFilter: "blur(4px)",
          zIndex: 9997,
          opacity: mobileMenuOpen ? 1 : 0,
          visibility: mobileMenuOpen ? "visible" : "hidden",
          transition: "all 0.3s cubic-bezier(0.4, 0, 0.2, 1)",
        }}
        onClick={() => setMobileMenuOpen(false)}
      />

      {/* Mobile Menu */}
      <div
        className="lg:hidden"
        style={{
          position: "fixed",
          top: "76px",
          right: 0,
          width: "min(320px, 85vw)",
          height: "calc(100vh - 76px)",
          backgroundColor: "white",
          boxShadow: "-8px 0 30px rgba(0, 0, 0, 0.15)",
          zIndex: 9998,
          overflowY: "auto",
          transform: mobileMenuOpen ? "translateX(0)" : "translateX(100%)",
          transition: "transform 0.3s cubic-bezier(0.4, 0, 0.2, 1)",
        }}
      >
        <nav
          className="flex flex-col"
          style={{
            padding: "1.5rem 0",
          }}
        >
          {/* Menu Header */}
          <div
            style={{
              padding: "0 1.5rem 1rem",
              borderBottom: "1px solid #f1f5f9",
              marginBottom: "0.5rem",
            }}
          >
            <p
              style={{
                fontSize: "0.75rem",
                fontWeight: 600,
                color: "#94a3b8",
                textTransform: "uppercase",
                letterSpacing: "0.05em",
              }}
            >
              Navigation
            </p>
          </div>

          {headerNavItems.map((item, index) => {
            const isActive = currentPage === item.key;
            const resolvedHref =
              item.key === "list-property" && isOwner
                ? "/owner/properties/add"
                : item.href;
            return (
              <Link
                key={item.key}
                href={resolvedHref}
                onClick={() => setMobileMenuOpen(false)}
                aria-current={isActive ? "page" : undefined}
                style={{
                  padding: "1rem 1.5rem",
                  fontSize: "1rem",
                  fontWeight: isActive ? "600" : "500",
                  color: isActive ? "var(--primary)" : "#374151",
                  textDecoration: "none",
                  display: "flex",
                  alignItems: "center",
                  gap: "0.75rem",
                  borderLeft: isActive
                    ? "3px solid var(--primary)"
                    : "3px solid transparent",
                  backgroundColor: isActive ? "#f0f9ff" : "transparent",
                  transition: "all 0.2s cubic-bezier(0.4, 0, 0.2, 1)",
                  animation: `slideInRight 0.3s ease forwards`,
                  animationDelay: `${index * 0.05}s`,
                  opacity: 0,
                }}
                onMouseEnter={(e) => {
                  if (!isActive) {
                    e.currentTarget.style.backgroundColor = "#f8fafc";
                    e.currentTarget.style.paddingLeft = "1.75rem";
                  }
                }}
                onMouseLeave={(e) => {
                  if (!isActive) {
                    e.currentTarget.style.backgroundColor = "transparent";
                    e.currentTarget.style.paddingLeft = "1.5rem";
                  }
                }}
              >
                {item.label}
                {isActive && (
                  <span
                    style={{
                      marginLeft: "auto",
                      width: "6px",
                      height: "6px",
                      borderRadius: "50%",
                      backgroundColor: "var(--primary)",
                    }}
                  />
                )}
              </Link>
            );
          })}

          {/* Mobile User Menu */}
          {isOwner && ownerProfile ? (
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                borderTop: "1px solid #f1f5f9",
                marginTop: "1rem",
                paddingTop: "1rem",
                animation: "slideInRight 0.3s ease forwards",
                animationDelay: "0.35s",
                opacity: 0,
              }}
            >
              <div
                style={{
                  padding: "0.75rem 1.5rem",
                  display: "flex",
                  alignItems: "center",
                  gap: "0.75rem",
                }}
              >
                {ownerProfile.profileImage ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={ownerProfile.profileImage}
                    alt={ownerProfile.ownerName || "Owner"}
                    style={{
                      width: "40px",
                      height: "40px",
                      borderRadius: "50%",
                      objectFit: "cover",
                      border: "2px solid #0066CC",
                    }}
                  />
                ) : (
                  <div
                    style={{
                      width: "40px",
                      height: "40px",
                      borderRadius: "50%",
                      background: "linear-gradient(135deg, #0066CC 0%, #004C99 100%)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      color: "white",
                      fontWeight: 700,
                      fontSize: "0.95rem",
                    }}
                  >
                    {(() => {
                      const name = ownerProfile.ownerName || userName || "Owner";
                      const parts = name.trim().split(/\s+/).filter(Boolean);
                      if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
                      return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
                    })()}
                  </div>
                )}
                <div>
                  <p
                    style={{
                      fontWeight: 600,
                      fontSize: "0.95rem",
                      color: "#1f2937",
                      marginBottom: "0.125rem",
                    }}
                  >
                    {ownerProfile.ownerName || userName}
                  </p>
                  <p
                    style={{
                      fontSize: "0.75rem",
                      color: "#0066CC",
                      fontWeight: 500,
                    }}
                  >
                    Property Owner
                  </p>
                </div>
              </div>

              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  padding: "0.5rem 0",
                }}
              >
                {[
                  { href: "/owner/profile", label: "My Profile", icon: UserRound },
                  { href: "/owner/dashboard", label: "Dashboard", icon: LayoutDashboard },
                  { href: "/owner/properties/add", label: "List Property", icon: Building2 },
                ].map((item, index) => {
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMobileMenuOpen(false)}
                      style={{
                        padding: "0.875rem 1.5rem",
                        fontSize: "0.9rem",
                        fontWeight: "500",
                        color: "#1e293b",
                        textDecoration: "none",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        transition: "all 0.2s cubic-bezier(0.4, 0, 0.2, 1)",
                        animation: `slideInRight 0.3s ease forwards`,
                        animationDelay: `${0.4 + index * 0.05}s`,
                        opacity: 0,
                      }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.backgroundColor = "#EFF6FF";
                        e.currentTarget.style.paddingLeft = "1.75rem";
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.backgroundColor = "transparent";
                        e.currentTarget.style.paddingLeft = "1.5rem";
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
                        <Icon size={18} color="#0066CC" />
                        <span>{item.label}</span>
                      </div>
                      <ChevronRight size={16} color="#94A3B8" />
                    </Link>
                  );
                })}

                <button
                  onClick={() => {
                    handleLogout();
                    setMobileMenuOpen(false);
                  }}
                  style={{
                    padding: "0.875rem 1.5rem",
                    marginTop: "0.5rem",
                    fontSize: "0.9rem",
                    fontWeight: "500",
                    color: "#dc2626",
                    backgroundColor: "transparent",
                    border: "none",
                    borderTop: "1px solid #fee2e2",
                    cursor: "pointer",
                    textAlign: "left",
                    display: "flex",
                    alignItems: "center",
                    gap: "0.75rem",
                    transition: "all 0.2s cubic-bezier(0.4, 0, 0.2, 1)",
                    animation: `slideInRight 0.3s ease forwards`,
                    animationDelay: "0.6s",
                    opacity: 0,
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.backgroundColor = "#fef2f2";
                    e.currentTarget.style.paddingLeft = "1.75rem";
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.backgroundColor = "transparent";
                    e.currentTarget.style.paddingLeft = "1.5rem";
                  }}
                >
                  <span
                    className="material-symbols-outlined"
                    style={{ fontSize: "1.25rem" }}
                  >
                    logout
                  </span>
                  Logout
                </button>
              </div>
            </div>
          ) : (
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                borderTop: "1px solid #f1f5f9",
                marginTop: "1rem",
                paddingTop: "1rem",
                animation: "slideInRight 0.3s ease forwards",
                animationDelay: "0.35s",
                opacity: 0,
              }}
            >
              <div
                style={{
                  padding: "0.75rem 1.5rem",
                  display: "flex",
                  alignItems: "center",
                  gap: "0.75rem",
                }}
              >
                {travellerProfile?.profileImage ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={travellerProfile.profileImage}
                    alt={travellerProfile.travellerName || userName}
                    style={{
                      width: "40px",
                      height: "40px",
                      borderRadius: "12px",
                      objectFit: "cover",
                      boxShadow: "0 4px 12px rgba(0, 102, 204, 0.3)",
                    }}
                  />
                ) : (
                  <div
                    style={{
                      width: "40px",
                      height: "40px",
                      borderRadius: "12px",
                      background:
                        "linear-gradient(135deg, var(--primary) 0%, #0052a3 100%)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      color: "white",
                      boxShadow: "0 4px 12px rgba(0, 102, 204, 0.3)",
                    }}
                  >
                    <span
                      className="material-symbols-outlined"
                      style={{ fontSize: "1.25rem" }}
                    >
                      person
                    </span>
                  </div>
                )}
                <div>
                  <p
                    style={{
                      fontWeight: 600,
                      fontSize: "0.95rem",
                      color: "#1f2937",
                      marginBottom: "0.125rem",
                    }}
                  >
                    {userName}
                  </p>
                  <p
                    style={{
                      fontSize: "0.75rem",
                      color: "#94a3b8",
                    }}
                  >
                    Manage your account
                  </p>
                </div>
              </div>

              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  padding: "0.5rem 0",
                }}
              >
                {[
                  {
                    href: "/traveller/dashboard",
                    label: "Dashboard",
                    icon: "space_dashboard",
                  },
                  {
                    href: "/traveller/profile",
                    label: "My Profile",
                    icon: "account_circle",
                  },
                  {
                    href: "/traveller/bookings",
                    label: "My Bookings",
                    icon: "calendar_month",
                  },
                  {
                    href: "/traveller/payments",
                    label: "Payment History",
                    icon: "receipt_long",
                  },
                  {
                    href: "/traveller/reviews",
                    label: "My Reviews",
                    icon: "star",
                  },
                  { href: "/traveller/wishlist", label: "Wishlist", icon: "favorite" },
                  {
                    href: "/traveller/support",
                    label: "Customer Support",
                    icon: "support_agent",
                  },
                  {
                    href: "/traveller/settings",
                    label: "Account & Security",
                    icon: "settings",
                  },
                  {
                    href: "/user/cab-bookings",
                    label: "Cab bookings",
                    icon: "directions_car",
                  },
                ].map((item, index) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileMenuOpen(false)}
                    style={{
                      padding: "0.875rem 1.5rem",
                      fontSize: "0.9rem",
                      fontWeight: "500",
                      color: "#4b5563",
                      textDecoration: "none",
                      display: "flex",
                      alignItems: "center",
                      gap: "0.75rem",
                      transition: "all 0.2s cubic-bezier(0.4, 0, 0.2, 1)",
                      animation: `slideInRight 0.3s ease forwards`,
                      animationDelay: `${0.4 + index * 0.05}s`,
                      opacity: 0,
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.backgroundColor = "#f8fafc";
                      e.currentTarget.style.paddingLeft = "1.75rem";
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.backgroundColor = "transparent";
                      e.currentTarget.style.paddingLeft = "1.5rem";
                    }}
                  >
                    <span
                      className="material-symbols-outlined"
                      style={{ fontSize: "1.25rem", color: "#94a3b8" }}
                    >
                      {item.icon}
                    </span>
                    {item.label}
                  </Link>
                ))}

                <button
                  onClick={() => {
                    handleLogout();
                    setMobileMenuOpen(false);
                  }}
                  style={{
                    padding: "0.875rem 1.5rem",
                    marginTop: "0.5rem",
                    fontSize: "0.9rem",
                    fontWeight: "500",
                    color: "#dc2626",
                    backgroundColor: "transparent",
                    border: "none",
                    borderTop: "1px solid #fee2e2",
                    cursor: "pointer",
                    textAlign: "left",
                    display: "flex",
                    alignItems: "center",
                    gap: "0.75rem",
                    transition: "all 0.2s cubic-bezier(0.4, 0, 0.2, 1)",
                    animation: `slideInRight 0.3s ease forwards`,
                    animationDelay: "0.6s",
                    opacity: 0,
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.backgroundColor = "#fef2f2";
                    e.currentTarget.style.paddingLeft = "1.75rem";
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.backgroundColor = "transparent";
                    e.currentTarget.style.paddingLeft = "1.5rem";
                  }}
                >
                  <span
                    className="material-symbols-outlined"
                    style={{ fontSize: "1.25rem" }}
                  >
                    logout
                  </span>
                  Logout
                </button>
              </div>
            </div>
          )}
        </nav>
      </div>

      {/* Animation Keyframes */}
      <style jsx global>{`
        @keyframes slideInRight {
          from {
            opacity: 0;
            transform: translateX(20px);
          }
          to {
            opacity: 1;
            transform: translateX(0);
          }
        }

        .header-logo-link {
          position: relative !important;
          display: flex !important;
          align-items: center !important;
          justify-content: center !important;
          height: 40px !important;
          width: 58px !important;
          max-height: 40px !important;
          max-width: 58px !important;
          overflow: hidden !important;
          flex-shrink: 0 !important;
        }

        .header-logo-link img {
          position: absolute !important;
          inset: 0 !important;
          width: 100% !important;
          height: 100% !important;
          max-width: 100% !important;
          max-height: 100% !important;
          object-fit: contain !important;
          object-position: center !important;
        }

        @media (min-width: 1024px) {
          .header-logo-link {
            height: 44px !important;
            width: 64px !important;
            max-height: 44px !important;
            max-width: 64px !important;
          }

          header > div {
            width: 100%;
            max-width: none !important;
            padding-left: 32px !important;
            padding-right: 32px !important;
            overflow: visible !important;
          }

          .travel-header-row {
            position: relative;
            display: grid !important;
            grid-template-columns: auto minmax(0, 1fr) auto !important;
            align-items: center !important;
            column-gap: 24px !important;
            height: 76px !important;
            width: 100% !important;
            overflow: visible !important;
          }

          .travel-header-row > a {
            flex-shrink: 0;
            display: inline-flex;
            align-items: center;
          }

          .travel-header-row .travel-header-nav {
            position: static !important;
            transform: none !important;
            width: 100% !important;
            min-width: 0 !important;
            max-width: none !important;
            display: flex !important;
            align-items: center !important;
            flex-wrap: nowrap !important;
            justify-content: space-between !important;
            overflow-x: auto !important;
            overflow-y: hidden !important;
            scrollbar-width: none !important;
            margin: 0 !important;
          }

          .header-mobile-menu-toggle {
            display: none !important;
          }

          .desktop-user-actions {
            display: flex !important;
            flex: 0 0 auto !important;
            align-items: center !important;
            justify-content: flex-end !important;
            margin-left: 0 !important;
            position: relative !important;
            overflow: visible !important;
          }

          .travel-header-nav {
            position: static !important;
            transform: none !important;
            flex: 1 1 auto;
            min-width: 0;
            margin: 0 !important;
            gap: clamp(10px, 1vw, 18px) !important;
            overflow-x: auto;
            overflow-y: hidden;
            scrollbar-width: none;
            white-space: nowrap;
          }

          .travel-header-nav::-webkit-scrollbar {
            display: none;
          }

          .travel-header-nav .nav-link {
            flex: 0 0 auto;
            font-size: 0.95rem !important;
            font-weight: 600 !important;
            padding: 0.7rem 0.35rem !important;
            white-space: nowrap;
          }
        }

        @media (min-width: 1380px) {
          .travel-header-nav {
            gap: clamp(0.95rem, 1.4vw, 1.75rem) !important;
          }
          .travel-header-nav .nav-link {
            font-size: 0.95rem !important;
            font-weight: 600 !important;
            padding-left: 0.25rem !important;
            padding-right: 0.25rem !important;
          }
        }

        @media (min-width: 1200px) and (max-width: 1379px) {
          .travel-header-nav {
            gap: 0.45rem;
          }
          .travel-header-nav .nav-link {
            font-size: 0.88rem !important;
            font-weight: 600 !important;
            padding-left: 0.22rem !important;
            padding-right: 0.22rem !important;
          }
        }

        @media (min-width: 1024px) and (max-width: 1199px) {
          .travel-header-nav {
            gap: 0.28rem;
          }
          .travel-header-nav .nav-link {
            font-size: 0.78rem !important;
            font-weight: 600 !important;
            padding-left: 0.16rem !important;
            padding-right: 0.16rem !important;
          }
        }

        @media (max-width: 1023px) {
          .header-logo-link {
            height: 38px !important;
            width: 56px !important;
            max-height: 38px !important;
            max-width: 56px !important;
          }

          .desktop-user-actions {
            display: none !important;
          }

          .header-mobile-menu-toggle {
            display: flex !important;
          }
        }
      `}</style>
    </>
  );
}
