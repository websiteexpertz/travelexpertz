import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import Header from "./Header";
import PolicySidebar from "./PolicySidebar";
import styles from "./PolicyLayout.module.css";

type PolicyLayoutProps = {
  /** Dynamic page heading, e.g. "Cancellation Policy". */
  title: string;
  /** Lucide icon rendered inside the banner. */
  icon: LucideIcon;
  /** Optional override for the banner subtitle. */
  subtitle?: string;
  children: React.ReactNode;
};

const DEFAULT_SUBTITLE = "Yatra Expertz — Har Yatra Banaye Yadgaar";

/**
 * Shared shell for all dedicated policy pages. Renders the public Header, a
 * policy hero banner, breadcrumb navigation and a two-column body
 * (sticky "Our Policies" sidebar + policy document card).
 */
export default function PolicyLayout({
  title,
  icon: Icon,
  subtitle = DEFAULT_SUBTITLE,
  children,
}: PolicyLayoutProps) {
  return (
    <div className={styles.page}>
      <Header solidHeader={true} />

      {/* Banner sits directly below the shared sticky header. */}
      <section className={styles.banner}>
        <div className={styles.bannerInner}>
          <span className={styles.bannerIcon} aria-hidden="true">
            <Icon size={26} />
          </span>
          <h1 className={styles.bannerTitle}>{title}</h1>
          <p className={styles.bannerSubtitle}>{subtitle}</p>
        </div>
      </section>

      <nav className={styles.breadcrumbBar} aria-label="Breadcrumb">
        <div className={styles.breadcrumb}>
          <Link href="/" className={styles.breadcrumbLink}>
            Home
          </Link>
          <span className={styles.breadcrumbSep} aria-hidden="true">
            /
          </span>
          <span>Policies</span>
          <span className={styles.breadcrumbSep} aria-hidden="true">
            /
          </span>
          <span className={styles.breadcrumbCurrent} aria-current="page">
            {title}
          </span>
        </div>
      </nav>

      <div className={styles.container}>
        <PolicySidebar />
        {children}
      </div>
    </div>
  );
}
