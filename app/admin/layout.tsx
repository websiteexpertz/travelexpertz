"use client";

import React, { useState, useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Menu, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import AdminSidebar, { resolveAdminRouteMeta } from "./components/AdminSidebar";
import styles from "./admin-design.module.css";

const SIDEBAR_COLLAPSED_KEY = "ye_admin_sidebar_collapsed";

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [adminUsername, setAdminUsername] = useState("");

  useEffect(() => {
    // Restore visual sidebar collapse preference only (no sensitive data)
    try {
      const saved = localStorage.getItem(SIDEBAR_COLLAPSED_KEY);
      if (saved === "true") setSidebarCollapsed(true);
    } catch {
      // Ignore storage access errors
    }

    const token = localStorage.getItem("adminToken");
    if (token) {
      try {
        const parts = token.split(".");
        if (parts.length === 3) {
          const payload = JSON.parse(atob(parts[1]));
          setAdminUsername(payload.username || "Administrator");
        }
      } catch (error) {
        console.error("Error parsing token:", error);
      }
    }
    setIsLoading(false);
  }, []);

  useEffect(() => {
    setMobileDrawerOpen(false);
  }, [pathname]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMobileDrawerOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const toggleSidebarCollapse = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SIDEBAR_COLLAPSED_KEY, String(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const handleLogout = async () => {
    if (confirm("Are you sure you want to logout?")) {
      localStorage.removeItem("adminToken");
      document.cookie = "adminToken=; max-age=0; path=/; SameSite=Strict";
      router.push("/admin/login");
    }
  };

  if (isLoading) {
    return (
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          height: "100vh",
          background: "#F5F7FB",
          fontSize: "0.9rem",
          color: "#475569",
        }}
      >
        Initializing Super Admin Portal...
      </div>
    );
  }

  // Skip login page - no sidebar or admin header needed
  if (pathname === "/admin/login") {
    return <>{children}</>;
  }

  const routeMeta = resolveAdminRouteMeta(pathname);
  const avatarInitial = (adminUsername || "A").charAt(0).toUpperCase();

  return (
    <div
      className={`admin-panel ${styles.adminShell} ${
        sidebarCollapsed ? styles.adminShellCollapsed : ""
      }`}
    >
      {/* Desktop Persistent Sidebar */}
      <div className={styles.desktopSidebarWrap} style={{ height: "100%", minHeight: 0 }}>
        <AdminSidebar
          collapsed={sidebarCollapsed}
          adminUsername={adminUsername || "Administrator"}
          onLogout={handleLogout}
          onRequestExpand={() => {
            setSidebarCollapsed(false);
            try {
              localStorage.setItem(SIDEBAR_COLLAPSED_KEY, "false");
            } catch {
              // Ignore
            }
          }}
        />
      </div>

      {/* Mobile Slide-Out Navigation Drawer */}
      {mobileDrawerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Admin navigation menu"
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 1000,
            display: "flex",
          }}
        >
          <div
            onClick={() => setMobileDrawerOpen(false)}
            style={{
              position: "fixed",
              inset: 0,
              background: "rgba(15, 23, 42, 0.6)",
            }}
          />
          <div
            style={{
              position: "relative",
              width: "260px",
              height: "100%",
              zIndex: 1001,
            }}
          >
            <AdminSidebar
              collapsed={false}
              isMobileDrawer
              adminUsername={adminUsername || "Administrator"}
              onLogout={handleLogout}
              onCloseMobile={() => setMobileDrawerOpen(false)}
            />
          </div>
        </div>
      )}

      {/* Right Main Workspace */}
      <div className={styles.adminWorkspace}>
        {/* Workspace Header */}
        <header className={`admin-header ${styles.adminHeader}`}>
          <div className={styles.headerLeft}>
            <button
              type="button"
              onClick={toggleSidebarCollapse}
              className={styles.collapseToggleBtn}
              aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
              title={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            >
              {sidebarCollapsed ? (
                <PanelLeftOpen className="w-4 h-4" />
              ) : (
                <PanelLeftClose className="w-4 h-4" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              className={styles.mobileMenuBtn}
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div style={{ minWidth: 0 }}>
              <h1 className={styles.headerTitle}>{routeMeta.title}</h1>
              <div className={styles.headerBreadcrumb}>{routeMeta.breadcrumb}</div>
            </div>
          </div>

          <div className={styles.headerRight}>
            <div style={{ textAlign: "right" }} className="hidden sm:block">
              <div style={{ fontSize: "13px", fontWeight: 600, color: "#0F172A" }}>
                {adminUsername || "Administrator"}
              </div>
              <div style={{ fontSize: "11px", color: "#64748B" }}>Super Admin</div>
            </div>
            <div className={styles.headerAvatar} title={adminUsername || "Administrator"}>
              {avatarInitial}
            </div>
          </div>
        </header>

        {/* Scrollable Page Content */}
        <main className={styles.adminMainContent}>{children}</main>
      </div>
    </div>
  );
}
