"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Header from "../components/Header";
import Footer from "../components/Footer";

interface Offer {
  id: string;
  type: "percentage" | "stay_bonus" | "early_booking" | "custom";
  title: string;
  description: string;
  discountPercentage?: number;
  stayDays?: number;
  bonusDescription?: string;
  advanceBookingDays?: number;
  validFrom: string;
  validUntil: string;
  active: boolean;
}

interface PublicOwnerDeal {
  _id: string;
  dealId: string;
  propertyId: string;
  propertyType: "hotel" | "homestay";
  propertyName: string;
  location: string;
  city?: string;
  state?: string;
  image: string;
  title: string;
  offerHeadline?: string;
  description?: string;
  additionalTerms?: string;
  discountType: "percentage" | "fixed" | "free_night";
  discountValue: number;
  freeNightConfig?: {
    paidNights: number;
    freeNights: number;
    applicationMode: "once" | "repeat";
    minimumEligibleStay: number;
  } | null;
  badgeText: string;
  originalPrice: number;
  discountedPrice: number;
  savingsAmount: number;
  nightlyRoomRate?: number;
  bookingStartDate: string;
  bookingEndDate: string;
  stayStartDate: string;
  stayEndDate: string;
  minimumNights?: number | null;
  applicableDays?: string;
}

interface UnifiedDealCard {
  id: string;
  targetId: string;
  category: "hotel" | "homestay" | "package";
  discountType: "percentage" | "fixed" | "free_night";
  title: string;
  offerHeadline?: string;
  propertyName: string;
  location: string;
  image: string;
  badgeText: string | null;
  originalPrice: number;
  discountedPrice: number;
  savingsAmount: number;
  minimumStayNights?: number | null;
  validUntil: string;
  conditionsText: string;
  description?: string;
}

const inrFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

const formatInr = (value: number) =>
  inrFormatter.format(Math.max(0, Math.round(value)));

function formatValidDate(dateStr: string) {
  if (!dateStr) return "";
  const [y, m, d] = dateStr.split("-").map(Number);
  if (!y || !m || !d) return dateStr;
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

export default function DealsPage() {
  const router = useRouter();
  const [cards, setCards] = useState<UnifiedDealCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");
  const [filter, setFilter] = useState<"all" | "hotel" | "homestay" | "package" | "free_night">("all");
  const [locationFilter, setLocationFilter] = useState("all");

  useEffect(() => {
    fetchDeals();
  }, []);

  const fetchDeals = async () => {
    setLoading(true);
    setErrorMsg("");
    try {
      const [ownerDealsRes, hotelsRes, homestaysRes, packagesRes] = await Promise.all([
        fetch("/api/deals", { cache: "no-store" }),
        fetch("/api/hotels", { cache: "no-store" }),
        fetch("/api/homestays", { cache: "no-store" }),
        fetch("/api/packages", { cache: "no-store" }),
      ]);

      const unified: UnifiedDealCard[] = [];

      // 1. Live Owner-Created Eligible Deals from MongoDB `deals` collection
      if (ownerDealsRes.ok) {
        const data = await ownerDealsRes.json();
        const ownerDeals: PublicOwnerDeal[] = Array.isArray(data?.deals) ? data.deals : [];
        for (const d of ownerDeals) {
          const condParts: string[] = [];
          if (d.minimumNights && d.minimumNights > 1) {
            condParts.push(`Min ${d.minimumNights} nights`);
          }
          if (d.applicableDays === "weekdays") condParts.push("Weekdays only");
          else if (d.applicableDays === "weekends") condParts.push("Weekends only");

          unified.push({
            id: `deal-${d.dealId}`,
            targetId: d.propertyId,
            category: d.propertyType === "homestay" ? "homestay" : "hotel",
            discountType: d.discountType,
            title: d.title,
            offerHeadline: d.offerHeadline || d.title,
            propertyName: d.propertyName,
            location: d.location,
            image: d.image,
            badgeText: d.badgeText,
            originalPrice: d.originalPrice,
            discountedPrice: d.discountedPrice,
            savingsAmount: d.savingsAmount,
            minimumStayNights: d.freeNightConfig?.minimumEligibleStay ?? d.minimumNights ?? null,
            validUntil: d.bookingEndDate,
            conditionsText: condParts.join(" · "),
            description: d.description,
          });
        }
      }

      // 2. Legacy embedded offers on hotels, homestays, packages (backward compatibility)
      const pushLegacy = (items: any[], category: "hotel" | "homestay" | "package") => {
        for (const item of items) {
          const activeOffers: Offer[] = Array.isArray(item.offers)
            ? item.offers.filter((o: Offer) => o.active)
            : [];
          if (activeOffers.length === 0 && item.isDeal !== true) continue;

          const best =
            activeOffers.find((o) => o.discountPercentage && o.discountPercentage > 0) ||
            activeOffers[0] ||
            null;
          const basePrice = Number(item.price || 0);
          const pct = best?.discountPercentage ? Number(best.discountPercentage) : 0;
          const discounted = pct > 0 ? Math.round(basePrice - (basePrice * pct) / 100) : basePrice;

          unified.push({
            id: `legacy-${category}-${item._id}`,
            targetId: String(item._id),
            category,
            discountType: "percentage",
            title: best?.title || item.dealDescription || "Special Deal",
            propertyName: item.name || item.title || "Property",
            location: item.location || item.destination || item.city || "",
            image: item.image || item.images?.[0] || "",
            badgeText: pct > 0 ? `${pct}% OFF` : null,
            originalPrice: basePrice,
            discountedPrice: discounted,
            savingsAmount: Math.max(0, basePrice - discounted),
            validUntil: best?.validUntil || "",
            conditionsText: "",
            description: best?.description || "",
          });
        }
      };

      if (hotelsRes.ok) {
        const hotels = await hotelsRes.json();
        if (Array.isArray(hotels)) pushLegacy(hotels, "hotel");
      }
      if (homestaysRes.ok) {
        const homestays = await homestaysRes.json();
        if (Array.isArray(homestays)) pushLegacy(homestays, "homestay");
      }
      if (packagesRes.ok) {
        const packages = await packagesRes.json();
        if (Array.isArray(packages)) pushLegacy(packages, "package");
      }

      setCards(unified);
    } catch (error) {
      console.error("Failed to fetch deals:", error);
      setErrorMsg("Unable to load deals right now. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const availableLocations = useMemo(() => {
    const locs = new Set<string>();
    cards.forEach((c) => {
      if (c.location) locs.add(c.location);
    });
    return Array.from(locs).sort();
  }, [cards]);

  const filteredCards = useMemo(() => {
    return cards.filter((c) => {
      if (filter === "free_night" && c.discountType !== "free_night") return false;
      if (filter !== "all" && filter !== "free_night" && c.category !== filter) return false;
      if (locationFilter !== "all" && c.location !== locationFilter) return false;
      return true;
    });
  }, [cards, filter, locationFilter]);

  const handleItemClick = (card: UnifiedDealCard) => {
    if (card.category === "hotel") {
      router.push(`/hotels/${card.targetId}`);
    } else if (card.category === "homestay") {
      router.push(`/homestays/${card.targetId}`);
    } else {
      router.push(`/packages/${card.targetId}`);
    }
  };

  return (
    <div className="relative flex min-h-screen w-full flex-col overflow-x-hidden bg-gray-50">
      <Header currentPage="deals" />

      <main style={{ padding: 0, flex: 1 }}>
        <div
          style={{
            backgroundImage:
              "linear-gradient(90deg, rgba(0,0,0,.35), rgba(0,0,0,.15)), url('/New-images/Deals.jpg')",
            backgroundSize: "cover",
            backgroundPosition: "center 85%",
            minHeight: "46vh",
            boxSizing: "border-box",
            padding: "4rem 1rem",
            display: "flex",
            flexDirection: "column",
            justifyContent: "center",
            alignItems: "center",
            textAlign: "center",
            color: "#ffffff",
          }}
        >
          <h1
            style={{
              fontSize: "clamp(1.75rem, 3.5vw, 2.5rem)",
              fontWeight: 800,
              marginBottom: ".5rem",
              color: "#ffffff",
            }}
          >
            Exclusive Travel Deals
          </h1>
          <p style={{ fontSize: "1.1rem", margin: 0 }}>
            Discover beautiful stays at exceptional prices.
          </p>
        </div>

        <div style={{ padding: "2.5rem 1rem" }}>
          <div style={{ maxWidth: "1160px", margin: "0 auto" }}>
            {/* Filter Tabs & Location Selector */}
            <div
              style={{
                display: "flex",
                gap: "0.75rem",
                marginBottom: "2rem",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
              }}
            >
              <div style={{ display: "flex", gap: "0.65rem", flexWrap: "wrap" }}>
                {(["all", "hotel", "homestay", "package", "free_night"] as const).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setFilter(cat)}
                    style={{
                      padding: "0.6rem 1.4rem",
                      background: filter === cat ? "#0066cc" : "white",
                      color: filter === cat ? "white" : "#1f2937",
                      border: filter === cat ? "1px solid #0066cc" : "1px solid #e2e8f0",
                      borderRadius: "9999px",
                      cursor: "pointer",
                      fontSize: "0.9rem",
                      fontWeight: 600,
                      textTransform: "capitalize",
                    }}
                  >
                    {cat === "all"
                      ? "All Deals"
                      : cat === "free_night"
                        ? "Free Night Offers"
                        : `${cat}s`}
                  </button>
                ))}
              </div>

              {availableLocations.length > 0 && (
                <select
                  value={locationFilter}
                  onChange={(e) => setLocationFilter(e.target.value)}
                  style={{
                    padding: "0.6rem 1rem",
                    borderRadius: "10px",
                    border: "1px solid #cbd5e1",
                    background: "white",
                    fontSize: "0.9rem",
                    fontWeight: 500,
                    color: "#0f172a",
                  }}
                >
                  <option value="all">All Locations</option>
                  {availableLocations.map((loc) => (
                    <option key={loc} value={loc}>
                      {loc}
                    </option>
                  ))}
                </select>
              )}
            </div>

            {errorMsg && (
              <div
                style={{
                  textAlign: "center",
                  padding: "2rem",
                  background: "#fef2f2",
                  border: "1px solid #fecaca",
                  borderRadius: "12px",
                  color: "#dc2626",
                  marginBottom: "1.5rem",
                }}
              >
                <p style={{ marginBottom: "0.75rem", fontWeight: 600 }}>{errorMsg}</p>
                <button
                  type="button"
                  onClick={fetchDeals}
                  style={{
                    padding: "0.5rem 1.25rem",
                    background: "#dc2626",
                    color: "white",
                    border: "none",
                    borderRadius: "8px",
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  Retry
                </button>
              </div>
            )}

            {loading && (
              <div style={{ textAlign: "center", padding: "4rem", color: "#6b7280" }}>
                <p>Loading amazing deals...</p>
              </div>
            )}

            {!loading && !errorMsg && filteredCards.length === 0 && (
              <div
                style={{
                  textAlign: "center",
                  padding: "4rem 1.5rem",
                  background: "white",
                  borderRadius: "16px",
                  border: "1px solid #e2e8f0",
                }}
              >
                <h3 style={{ fontSize: "1.35rem", marginBottom: "0.5rem", color: "#0f172a" }}>
                  No Deals Available
                </h3>
                <p style={{ color: "#64748b", margin: 0 }}>
                  Check back soon for exciting offers and discounts on stays across India.
                </p>
              </div>
            )}

            {!loading && filteredCards.length > 0 && (
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 300px), 1fr))",
                  gap: "1.5rem",
                }}
              >
                {filteredCards.map((card) => (
                  <div
                    key={card.id}
                    onClick={() => handleItemClick(card)}
                    style={{
                      background: "white",
                      borderRadius: "16px",
                      overflow: "hidden",
                      border: "1px solid #e2e8f0",
                      boxShadow: "0 4px 16px rgba(15, 23, 42, 0.06)",
                      cursor: "pointer",
                      display: "flex",
                      flexDirection: "column",
                    }}
                  >
                    <div style={{ position: "relative", height: "190px", background: "#f1f5f9" }}>
                      {card.image ? (
                        <img
                          src={card.image}
                          alt={card.propertyName}
                          style={{ width: "100%", height: "100%", objectFit: "cover" }}
                        />
                      ) : (
                        <div
                          style={{
                            width: "100%",
                            height: "100%",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            color: "#64748b",
                            fontSize: "0.9rem",
                          }}
                        >
                          Property Photo
                        </div>
                      )}

                      {card.badgeText && (
                        <div
                          style={{
                            position: "absolute",
                            top: "12px",
                            left: "12px",
                            background: "#dc2626",
                            color: "white",
                            padding: "0.35rem 0.75rem",
                            borderRadius: "8px",
                            fontWeight: 700,
                            fontSize: "0.85rem",
                          }}
                        >
                          {card.badgeText}
                        </div>
                      )}

                      <div
                        style={{
                          position: "absolute",
                          top: "12px",
                          right: "12px",
                          background: "rgba(15, 23, 42, 0.78)",
                          color: "white",
                          padding: "0.25rem 0.65rem",
                          borderRadius: "6px",
                          fontSize: "0.75rem",
                          fontWeight: 600,
                          textTransform: "capitalize",
                        }}
                      >
                        {card.category}
                      </div>
                    </div>

                    <div
                      style={{
                        padding: "1.25rem",
                        display: "flex",
                        flexDirection: "column",
                        flex: 1,
                        justifyContent: "space-between",
                        gap: "0.75rem",
                      }}
                    >
                      <div>
                        <p
                          style={{
                            fontSize: "0.85rem",
                            fontWeight: 700,
                            color: "#0066cc",
                            margin: "0 0 0.25rem 0",
                          }}
                        >
                          {card.offerHeadline || card.title}
                        </p>
                        <h3
                          style={{
                            fontSize: "1.125rem",
                            fontWeight: 700,
                            color: "#0f172a",
                            margin: "0 0 0.25rem 0",
                          }}
                        >
                          {card.propertyName}
                        </h3>
                        {card.location && (
                          <p style={{ fontSize: "0.85rem", color: "#475569", margin: 0 }}>
                            {card.location}
                          </p>
                        )}
                        {card.conditionsText && (
                          <p
                            style={{
                              fontSize: "0.75rem",
                              color: "#475569",
                              marginTop: "0.45rem",
                              background: "#f8fafc",
                              padding: "0.25rem 0.5rem",
                              borderRadius: "6px",
                              display: "inline-block",
                            }}
                          >
                            {card.conditionsText}
                          </p>
                        )}
                      </div>

                      <div style={{ borderTop: "1px solid #f1f5f9", paddingTop: "0.75rem" }}>
                        {card.discountType === "free_night" && card.minimumStayNights ? (
                          <div style={{ marginBottom: "0.5rem" }}>
                            <div style={{ fontSize: "0.8rem", fontWeight: 600, color: "#0f172a", marginBottom: "2px" }}>
                              {card.minimumStayNights}-Night Stay
                            </div>
                            <div
                              style={{
                                fontSize: "0.8rem",
                                color: "#64748b",
                                textDecoration: "line-through",
                              }}
                            >
                              Original Price: {formatInr(card.originalPrice)}
                            </div>
                            <div
                              style={{
                                fontSize: "1.35rem",
                                fontWeight: 800,
                                color: "#15803d",
                              }}
                            >
                              Deal Price: {formatInr(card.discountedPrice)}
                            </div>
                            <div style={{ fontSize: "0.8rem", fontWeight: 600, color: "#15803d" }}>
                              Save {formatInr(card.savingsAmount)} · Before applicable taxes
                            </div>
                          </div>
                        ) : card.savingsAmount > 0 ? (
                          <div style={{ marginBottom: "0.5rem" }}>
                            <div
                              style={{
                                fontSize: "0.8rem",
                                color: "#64748b",
                                textDecoration: "line-through",
                              }}
                            >
                              Original Price: {formatInr(card.originalPrice)}
                            </div>
                            <div
                              style={{
                                fontSize: "1.35rem",
                                fontWeight: 800,
                                color: "#15803d",
                              }}
                            >
                              {formatInr(card.discountedPrice)}{" "}
                              <span style={{ fontSize: "0.8rem", fontWeight: 500, color: "#475569" }}>
                                / night
                              </span>
                            </div>
                            <div style={{ fontSize: "0.8rem", fontWeight: 600, color: "#15803d" }}>
                              Save {formatInr(card.savingsAmount)} per night
                            </div>
                          </div>
                        ) : (
                          <div
                            style={{
                              fontSize: "1.35rem",
                              fontWeight: 800,
                              color: "#0f172a",
                              marginBottom: "0.5rem",
                            }}
                          >
                            {formatInr(card.originalPrice)}{" "}
                            <span style={{ fontSize: "0.8rem", fontWeight: 500, color: "#475569" }}>
                              / night
                            </span>
                          </div>
                        )}

                        {card.validUntil && (
                          <p style={{ fontSize: "0.78rem", color: "#64748b", margin: "0 0 0.75rem 0" }}>
                            Valid until {formatValidDate(card.validUntil)}
                          </p>
                        )}

                        <button
                          type="button"
                          style={{
                            width: "100%",
                            padding: "0.65rem 1rem",
                            background: "#0066cc",
                            color: "white",
                            border: "none",
                            borderRadius: "10px",
                            fontSize: "0.9rem",
                            fontWeight: 700,
                            cursor: "pointer",
                          }}
                        >
                          View Deal →
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
