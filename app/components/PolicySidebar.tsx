"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { FileText, CalendarX, Wallet, type LucideIcon } from "lucide-react";
import styles from "./PolicyLayout.module.css";

export type PolicyNavItem = {
  label: string;
  href: string;
  icon: LucideIcon;
};

// Central manifest so the sidebar and any future consumer stay in sync.
export const policyPages: PolicyNavItem[] = [
  { label: "Terms & Conditions", href: "/terms-and-conditions", icon: FileText },
  { label: "Cancellation Policy", href: "/cancellation-policy", icon: CalendarX },
  { label: "Refund Policy", href: "/refund-policy", icon: Wallet },
];

export default function PolicySidebar() {
  const pathname = usePathname();

  return (
    <aside className={styles.sidebar} aria-label="Our Policies">
      <div className={styles.sidebarCard}>
        <h2 className={styles.sidebarTitle}>Our Policies</h2>
        <nav className={styles.sidebarNav}>
          {policyPages.map((item) => {
            const Icon = item.icon;
            const isActive = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`${styles.sidebarLink} ${
                  isActive ? styles.sidebarLinkActive : ""
                }`}
                aria-current={isActive ? "page" : undefined}
              >
                <Icon className={styles.sidebarIcon} aria-hidden="true" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>
    </aside>
  );
}
