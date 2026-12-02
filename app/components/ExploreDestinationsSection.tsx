"use client";

import { useEffect, useState } from "react";
import { MapPin } from "lucide-react";
import MarqueeSlider from "./MarqueeSlider";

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
  galleryImages: string[];
  shortDescription: string;
  detailedDescription: string;
  address: string;
  googleMapsUrl: string;
  categoryDetails: Record<string, string>;
}

const PUBLIC_TABS: Array<{ id: ExploreCategory; label: string; emoji: string }> = [
  { id: "things_to_do", label: "Things to Do", emoji: "🎯" },
  {
    id: "cafes_restaurants",
    label: "Famous Cafés & Restaurants",
    emoji: "☕",
  },
  { id: "attractions", label: "Famous Attractions", emoji: "✨" },
  { id: "shopping", label: "Shopping", emoji: "🛍️" },
];

interface ExploreDestinationsSectionProps {
  location: string;
  variant?: "hero" | "standalone";
}

export default function ExploreDestinationsSection({
  location,
  variant = "hero",
}: ExploreDestinationsSectionProps) {
  const [activeTab, setActiveTab] = useState<ExploreCategory>("things_to_do");
  const [entries, setEntries] = useState<PublicExperienceItem[]>([]);
  const [resolvedLabel, setResolvedLabel] = useState<string>("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    const loc = (location || "").trim();
    if (!loc) {
      setEntries([]);
      setResolvedLabel("");
      return;
    }

    let cancelled = false;
    const fetchExplore = async () => {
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

    fetchExplore();
    return () => {
      cancelled = true;
    };
  }, [location]);

  if (!location || !location.trim()) {
    return null;
  }

  const visibleEntries = entries.filter((e) => e.category === activeTab);
  const activeTabMeta =
    PUBLIC_TABS.find((t) => t.id === activeTab) || PUBLIC_TABS[0];

  const renderHeroCard = (item: PublicExperienceItem) => {
    const locText =
      item.address ||
      (item.destinationLevel === "city" && item.cityName
        ? `${item.cityName}, ${item.stateName}`
        : `${item.stateName}, ${item.countryName}`);
    return (
      <article key={item._id} className="explore-hero-card">
        <div className="explore-hero-card-media">
          {item.coverImage ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={item.coverImage}
              alt={item.title}
              className="explore-hero-card-img"
            />
          ) : (
            <div className="explore-hero-card-placeholder">No Image</div>
          )}
        </div>

        <div className="explore-hero-card-body">
          <h3 className="explore-hero-card-title">{item.title}</h3>
          <p className="explore-hero-card-loc">
            <MapPin className="w-3 h-3 shrink-0 text-[#0066CC]" />
            <span className="truncate">{locText}</span>
          </p>
          <p className="explore-hero-card-desc">{item.shortDescription}</p>
        </div>
      </article>
    );
  };

  if (variant === "hero") {
    return (
      <div className="explore-hero-overlay">
        <h2 className="explore-hero-heading">Explore Destinations</h2>

        {/* Category Tabs */}
        <div
          className="explore-hero-tabs"
          role="tablist"
          aria-label="Explore destination categories"
        >
          {PUBLIC_TABS.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveTab(tab.id)}
                className={`explore-hero-tab ${isActive ? "explore-hero-tab--active" : ""}`}
              >
                <span>{tab.emoji}</span>
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Bounded Compact Cards Row / Auto-Scrolling Marquee (> 3 cards) */}
        {loading ? (
          <div className="explore-hero-status">
            Loading {activeTabMeta.label.toLowerCase()}...
          </div>
        ) : error ? (
          <div className="explore-hero-status explore-hero-status--error">
            Unable to load destination recommendations right now.
          </div>
        ) : visibleEntries.length === 0 ? (
          <div className="explore-hero-status">
            No {activeTabMeta.label.toLowerCase()} available for{" "}
            {resolvedLabel || location}.
          </div>
        ) : visibleEntries.length > 3 ? (
          <MarqueeSlider
            key={activeTab}
            className="explore-hero-marquee"
            trackClassName="explore-hero-marquee-track"
            ariaLabel={`Explore ${activeTabMeta.label}`}
            secondsPerCard={17}
          >
            {visibleEntries.map(renderHeroCard)}
          </MarqueeSlider>
        ) : (
          <div className="explore-hero-track">
            {visibleEntries.map(renderHeroCard)}
          </div>
        )}

        <style jsx global>{`
          .explore-hero-overlay {
            display: flex;
            flex-direction: column;
            gap: 10px;
            min-width: 0;
            width: 100%;
          }

          .explore-hero-heading {
            margin: 0;
            color: #ffffff;
            font-size: 24px;
            font-weight: 700;
            line-height: 1.25;
            text-shadow: 0 2px 8px rgba(2, 6, 23, 0.55);
          }

          .explore-hero-tabs {
            display: flex;
            align-items: center;
            flex-wrap: nowrap;
            gap: 10px;
            min-width: 0;
            overflow-x: auto;
            scrollbar-width: none;
            padding-bottom: 2px;
          }

          .explore-hero-tabs::-webkit-scrollbar {
            display: none;
          }

          .explore-hero-tab {
            display: inline-flex;
            align-items: center;
            gap: 6px;
            height: 36px;
            padding: 0 14px;
            border-radius: 8px;
            border: 1px solid rgba(255, 255, 255, 0.25);
            background: rgba(15, 23, 42, 0.62);
            backdrop-filter: blur(8px);
            -webkit-backdrop-filter: blur(8px);
            color: #ffffff;
            font-size: 13px;
            font-weight: 600;
            white-space: nowrap;
            flex-shrink: 0;
            cursor: pointer;
            transition: background-color 0.2s ease, border-color 0.2s ease;
          }

          .explore-hero-tab:hover {
            background: rgba(30, 41, 59, 0.8);
          }

          .explore-hero-tab--active {
            background: #6879d8;
            border-color: rgba(199, 210, 254, 0.85);
          }

          .explore-hero-tab--active:hover {
            background: #5b6bc8;
          }

          .explore-hero-status {
            display: inline-flex;
            align-items: center;
            max-width: 520px;
            padding: 10px 14px;
            border-radius: 10px;
            background: rgba(15, 23, 42, 0.66);
            backdrop-filter: blur(8px);
            color: #f8fafc;
            font-size: 13px;
            font-weight: 500;
          }

          .explore-hero-status--error {
            color: #fecaca;
          }

          .explore-hero-marquee {
            width: 100%;
            overflow: hidden;
            padding: 2px 0 4px;
          }

          .explore-hero-marquee-track {
            display: flex;
            align-items: stretch;
            width: max-content;
            gap: 14px;
          }

          .explore-hero-track {
            display: flex;
            align-items: stretch;
            flex-wrap: nowrap;
            gap: 14px;
            min-width: 0;
            overflow-x: auto;
            overflow-y: hidden;
            scrollbar-width: none;
            padding: 2px 0 4px;
          }

          .explore-hero-track::-webkit-scrollbar {
            display: none;
          }

          .explore-hero-card {
            display: flex;
            flex-direction: column;
            flex: 0 0 230px;
            width: 230px;
            max-height: 172px;
            background: #ffffff;
            border-radius: 10px;
            overflow: hidden;
            box-sizing: border-box;
            box-shadow: 0 8px 20px rgba(2, 6, 23, 0.28);
            user-select: none;
          }

          .explore-hero-card-media {
            width: 100%;
            height: 88px;
            flex-shrink: 0;
            background: #e2e8f0;
            overflow: hidden;
          }

          .explore-hero-card-img {
            display: block;
            width: 100%;
            height: 100%;
            object-fit: cover;
          }

          .explore-hero-card-placeholder {
            width: 100%;
            height: 100%;
            display: flex;
            align-items: center;
            justify-content: center;
            font-size: 11px;
            color: #64748b;
          }

          .explore-hero-card-body {
            padding: 8px 10px;
            display: flex;
            flex-direction: column;
            gap: 3px;
            min-width: 0;
            flex: 1;
          }

          .explore-hero-card-title {
            margin: 0;
            font-size: 13px;
            font-weight: 700;
            line-height: 1.25;
            color: #0f172a;
            display: -webkit-box;
            -webkit-line-clamp: 1;
            -webkit-box-orient: vertical;
            overflow: hidden;
          }

          .explore-hero-card-loc {
            margin: 0;
            display: flex;
            align-items: center;
            gap: 4px;
            font-size: 11px;
            line-height: 1.3;
            color: #64748b;
          }

          .explore-hero-card-desc {
            margin: 0;
            font-size: 11px;
            line-height: 1.3;
            color: #475569;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
          }

          @media (max-width: 1024px) {
            .explore-hero-heading {
              font-size: 21px;
            }
            .explore-hero-card {
              flex: 0 0 212px;
              width: 212px;
              max-height: 160px;
            }
            .explore-hero-card-media {
              height: 80px;
            }
          }

          @media (max-width: 767px) {
            .explore-hero-overlay {
              gap: 8px;
            }
            .explore-hero-heading {
              font-size: 18px;
            }
            .explore-hero-tab {
              height: 32px;
              padding: 0 10px;
              font-size: 12px;
            }
            .explore-hero-card {
              flex: 0 0 225px;
              width: 225px;
              height: 76px;
              max-height: 76px;
              flex-direction: row;
            }
            .explore-hero-card-media {
              width: 72px;
              height: 100%;
            }
            .explore-hero-card-body {
              padding: 7px 9px;
              justify-content: center;
            }
            .explore-hero-card-desc {
              display: none;
            }
          }
        `}</style>
      </div>
    );
  }

  // Standalone fallback layout
  return (
    <div
      style={{
        background: "linear-gradient(135deg, #e0f2fe 0%, #cffafe 100%)",
        borderRadius: "16px",
        padding: "2rem",
        marginBottom: "2.5rem",
        color: "#0f172a",
      }}
    >
      <h2
        style={{
          fontSize: "1.5rem",
          fontWeight: 700,
          marginBottom: "1.25rem",
          color: "#0f172a",
        }}
      >
        Explore Destinations
      </h2>
      <div className="flex gap-3 mb-6 flex-wrap">
        {PUBLIC_TABS.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              style={{
                padding: "0.6rem 1.2rem",
                background: isActive ? "#667eea" : "rgba(102, 126, 234, 0.15)",
                border: "1px solid #667eea",
                borderRadius: "8px",
                color: isActive ? "#ffffff" : "#1f2937",
                fontWeight: 600,
                fontSize: "0.9rem",
                cursor: "pointer",
              }}
            >
              {tab.emoji} {tab.label}
            </button>
          );
        })}
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {visibleEntries.map((item) => (
          <div
            key={item._id}
            className="bg-white rounded-xl overflow-hidden border border-slate-200/80 shadow-xs p-4"
          >
            <h3 className="text-base font-bold text-[#0f172a] m-0">
              {item.title}
            </h3>
          </div>
        ))}
      </div>
    </div>
  );
}
