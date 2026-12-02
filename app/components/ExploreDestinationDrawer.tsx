"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowLeft, Compass, MapPin, X } from "lucide-react";
import styles from "./ExploreDestinationDrawer.module.css";

type ExploreCategory =
  | "things_to_do"
  | "cafes_restaurants"
  | "attractions"
  | "shopping";

interface PublicExperienceItem {
  _id: string;
  destinationLevel: "state" | "city";
  countryName: string;
  stateName: string;
  cityName: string | null;
  category: ExploreCategory;
  title: string;
  coverImage: string;
  shortDescription: string;
  address: string;
}

const DRAWER_CATEGORIES: Array<{
  id: ExploreCategory;
  label: string;
  emoji: string;
}> = [
  { id: "things_to_do", label: "Things to Do", emoji: "🎯" },
  {
    id: "cafes_restaurants",
    label: "Famous Cafés & Restaurants",
    emoji: "☕",
  },
  { id: "attractions", label: "Famous Attractions", emoji: "✨" },
  { id: "shopping", label: "Shopping", emoji: "🛍️" },
];

export function formatExploreDestinationName(location: string): string {
  const trimmed = (location || "").trim();
  if (!trimmed) return "";
  const primary = trimmed.split(",")[0]?.trim() || trimmed;
  return primary.charAt(0).toUpperCase() + primary.slice(1);
}

interface ExploreDestinationDrawerProps {
  open: boolean;
  location: string;
  onClose: () => void;
  returnFocusRef?: React.RefObject<HTMLButtonElement | null>;
}

export default function ExploreDestinationDrawer({
  open,
  location,
  onClose,
  returnFocusRef,
}: ExploreDestinationDrawerProps) {
  const [mounted, setMounted] = useState(false);
  const [visible, setVisible] = useState(false);
  const [activeCategory, setActiveCategory] =
    useState<ExploreCategory>("things_to_do");
  const [entries, setEntries] = useState<PublicExperienceItem[]>([]);
  const [resolvedLabel, setResolvedLabel] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [retryToken, setRetryToken] = useState(0);

  const drawerRef = useRef<HTMLDivElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);

  const destinationName = formatExploreDestinationName(location);

  // Handle mount/unmount animation lifecycle
  useEffect(() => {
    if (open) {
      setMounted(true);
      setActiveCategory("things_to_do");
      const raf = requestAnimationFrame(() => {
        requestAnimationFrame(() => setVisible(true));
      });
      return () => cancelAnimationFrame(raf);
    }
    setVisible(false);
    const timer = setTimeout(() => setMounted(false), 280);
    return () => clearTimeout(timer);
  }, [open]);

  // Fetch published experiences for the current destination
  useEffect(() => {
    const loc = (location || "").trim();
    if (!loc || !open) return;

    let cancelled = false;
    const fetchExperiences = async () => {
      setLoading(true);
      setError(false);
      try {
        const res = await fetch(
          `/api/destination-experiences?location=${encodeURIComponent(loc)}`,
          { cache: "no-store" },
        );
        if (!res.ok) {
          if (!cancelled) setError(true);
          return;
        }
        const data = await res.json();
        if (!cancelled) {
          setEntries(Array.isArray(data.entries) ? data.entries : []);
          setResolvedLabel(data.resolved?.label || loc);
        }
      } catch {
        if (!cancelled) setError(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    fetchExperiences();
    return () => {
      cancelled = true;
    };
  }, [location, open, retryToken]);

  // Reset independent content scroll when switching categories
  const handleSelectCategory = useCallback((cat: ExploreCategory) => {
    setActiveCategory(cat);
    if (contentRef.current) {
      contentRef.current.scrollTop = 0;
    }
  }, []);

  // Body scroll lock without layout shift + focus management + Escape/Tab trap
  useEffect(() => {
    if (!open) return;

    const prevOverflow = document.body.style.overflow;
    const prevPaddingRight = document.body.style.paddingRight;
    const scrollbarWidth =
      window.innerWidth - document.documentElement.clientWidth;

    document.body.style.overflow = "hidden";
    if (scrollbarWidth > 0) {
      document.body.style.paddingRight = `${scrollbarWidth}px`;
    }

    const focusTimer = setTimeout(() => {
      closeBtnRef.current?.focus();
    }, 50);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key === "Tab" && drawerRef.current) {
        const focusable = drawerRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
        );
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    const triggerEl = returnFocusRef?.current;

    return () => {
      clearTimeout(focusTimer);
      window.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = prevOverflow;
      document.body.style.paddingRight = prevPaddingRight;
      triggerEl?.focus();
    };
  }, [open, onClose, returnFocusRef]);

  if (!mounted || typeof document === "undefined") {
    return null;
  }

  const activeCategoryMeta =
    DRAWER_CATEGORIES.find((c) => c.id === activeCategory) ||
    DRAWER_CATEGORIES[0];
  const visibleEntries = entries.filter((e) => e.category === activeCategory);

  return createPortal(
    <>
      <div
        aria-hidden="true"
        className={`${styles.backdrop} ${visible ? styles.backdropOpen : ""}`}
        onClick={onClose}
      />

      <aside
        ref={drawerRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="explore-drawer-title"
        className={`${styles.drawer} ${visible ? styles.drawerOpen : ""}`}
      >
        {/* Fixed Drawer Header */}
        <header className={styles.header}>
          <div className={styles.headerTop}>
            <div className={styles.headerTitleGroup}>
              <div className={styles.headerIconBox} aria-hidden="true">
                <Compass className="w-5 h-5" />
              </div>
              <div>
                <h2 id="explore-drawer-title" className={styles.headerTitle}>
                  Explore {destinationName || "Destination"}
                </h2>
                <p className={styles.headerSubtitle}>
                  Discover more beyond your stay
                </p>
              </div>
            </div>

            <button
              ref={closeBtnRef}
              type="button"
              onClick={onClose}
              aria-label="Close explore drawer"
              className={styles.closeBtn}
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {(resolvedLabel || location) && (
            <p className={styles.headerLocation}>
              <MapPin className="w-3.5 h-3.5 text-[#0066CC] shrink-0" aria-hidden="true" />
              <span>{resolvedLabel || location}</span>
            </p>
          )}
        </header>

        {/* Fixed 2x2 Category Selection */}
        <div
          className={styles.categories}
          role="tablist"
          aria-label="Explore destination categories"
        >
          {DRAWER_CATEGORIES.map((cat) => {
            const isActive = activeCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => handleSelectCategory(cat.id)}
                className={`${styles.categoryBtn} ${
                  isActive ? styles.categoryBtnActive : ""
                }`}
              >
                <span aria-hidden="true">{cat.emoji}</span>
                <span>{cat.label}</span>
              </button>
            );
          })}
        </div>

        {/* Independently Scrollable Content Area */}
        <div ref={contentRef} className={styles.content}>
          <h3 className={styles.sectionHeading}>{activeCategoryMeta.label}</h3>

          {loading ? (
            <div className={styles.cardGrid} aria-busy="true">
              {[0, 1].map((idx) => (
                <div key={idx} className={styles.skeletonCard}>
                  <div className={styles.skeletonMedia} />
                  <div className={styles.skeletonLines}>
                    <div className={styles.skeletonBar} style={{ width: "78%" }} />
                    <div className={styles.skeletonBar} style={{ width: "55%" }} />
                    <div className={styles.skeletonBar} style={{ width: "92%" }} />
                  </div>
                </div>
              ))}
            </div>
          ) : error ? (
            <div className={styles.stateBox}>
              <p className={styles.stateText}>
                Unable to load {activeCategoryMeta.label.toLowerCase()} right now.
              </p>
              <button
                type="button"
                onClick={() => setRetryToken((t) => t + 1)}
                className={styles.retryBtn}
              >
                Retry
              </button>
            </div>
          ) : visibleEntries.length === 0 ? (
            <div className={styles.stateBox}>
              <div className={styles.stateEmoji} aria-hidden="true">
                {activeCategoryMeta.emoji}
              </div>
              <p className={styles.stateText}>
                No {activeCategoryMeta.label.toLowerCase()} available for{" "}
                {destinationName || "this destination"} at the moment.
              </p>
            </div>
          ) : (
            <div className={styles.cardGrid}>
              {visibleEntries.map((item) => {
                const locText =
                  item.address ||
                  (item.destinationLevel === "city" && item.cityName
                    ? `${item.cityName}, ${item.stateName}`
                    : `${item.stateName}, ${item.countryName}`);
                return (
                  <article key={item._id} className={styles.card}>
                    <div className={styles.cardImageWrap}>
                      {item.coverImage ? (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={item.coverImage}
                          alt={item.title}
                          className={styles.cardImage}
                        />
                      ) : (
                        <div className={styles.cardImagePlaceholder}>
                          No Image
                        </div>
                      )}
                    </div>
                    <div className={styles.cardBody}>
                      <h4 className={styles.cardTitle}>{item.title}</h4>
                      <p className={styles.cardLocation}>
                        <MapPin
                          className="w-3.5 h-3.5 text-[#0066CC] shrink-0 mt-0.5"
                          aria-hidden="true"
                        />
                        <span>{locText}</span>
                      </p>
                      <p className={styles.cardDescription}>
                        {item.shortDescription}
                      </p>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>

        {/* Fixed Bottom Action Area */}
        <footer className={styles.footer}>
          <button
            type="button"
            onClick={onClose}
            className={styles.continueBtn}
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Continue Exploring Properties</span>
          </button>
        </footer>
      </aside>
    </>,
    document.body,
  );
}
