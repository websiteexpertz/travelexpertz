import { Info } from "lucide-react";
import styles from "./PolicyLayout.module.css";

type PolicyContentProps = {
  children: React.ReactNode;
  /** Shown in the footer meta block when official documents are published. */
  effectiveFrom?: string;
  lastUpdated?: string;
};

/**
 * Styled white "document" card for policy content. Scoped typography supports
 * headings, ordered/unordered lists, tables, notes and internal links so full
 * official documents can be dropped in later without redesigning the page.
 */
export default function PolicyContent({
  children,
  effectiveFrom,
  lastUpdated,
}: PolicyContentProps) {
  return (
    <div className={styles.content}>
      <article className={styles.docCard}>
        {children}

        {(effectiveFrom || lastUpdated) && (
          <div className={styles.meta}>
            {effectiveFrom && <span>Effective from: {effectiveFrom}</span>}
            {lastUpdated && <span>Last updated: {lastUpdated}</span>}
          </div>
        )}
      </article>
    </div>
  );
}

/**
 * Highlighted callout for important notes / disclaimers inside a policy document.
 */
export function PolicyNote({ children }: { children: React.ReactNode }) {
  return <p className={styles.note}>{children}</p>;
}

/**
 * Honest placeholder shown until the official policy document is supplied.
 * It must not be presented as a finalized legal document.
 */
export function PolicyContentStatus({ title }: { title: string }) {
  return (
    <div className={styles.statusBox} role="note">
      <Info className={styles.statusIcon} aria-hidden="true" />
      <div>
        <h2 className={styles.statusTitle}>{title} pending publication</h2>
        <p className={styles.statusText}>
          The official {title.toLowerCase()} document is being finalized and will
          be published here shortly. No terms are displayed until the approved
          document is provided, so please do not rely on this page for legal
          acceptance in the meantime. For any queries, please contact Yatra
          Expertz customer support.
        </p>
      </div>
    </div>
  );
}
