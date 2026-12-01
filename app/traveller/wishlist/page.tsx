"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import styles from "../dashboard.module.css";
import { AuthGate, ErrorState, PageLoader, formatMoney } from "../components";

interface WishlistItem {
  id: string;
  propertyId: string;
  type: string;
  name: string;
  location: string;
  price?: number;
  rating?: number;
  image?: string;
}

function TravellerWishlistPage() {
  const [items, setItems] = useState<WishlistItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/user/wishlist", { cache: "no-store" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to load wishlist");
      const raw = data.items || data.wishlist || data || [];
      const list = Array.isArray(raw) ? raw : [];
      setItems(
        list.map((w: any, i: number) => {
          const prop = w.property || w.item || w;
          const imgs = prop.images;
          const img = Array.isArray(imgs) ? imgs[0] : imgs?.[0]?.url || prop.image || prop.coverImage || "";
          return {
            id: String(w._id || prop._id || i),
            propertyId: String(w.propertyId || prop._id || ""),
            type: w.type || w.propertyType || prop.type || "hotel",
            name: prop.name || prop.title || "Saved place",
            location: [prop.city, prop.state].filter(Boolean).join(", ") || prop.location || "",
            price: prop.pricePerNight || prop.startingPrice || prop.price,
            rating: prop.rating || prop.averageRating,
            image: typeof img === "string" ? img : img?.url || "",
          };
        })
      );
    } catch (e: any) {
      setError(e?.message || "Failed to load wishlist");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const remove = async (item: WishlistItem) => {
    try {
      const res = await fetch("/api/user/wishlist", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ propertyId: item.propertyId, type: item.type }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.error || "Failed to remove");
      }
      setItems((prev) => prev.filter((i) => i.id !== item.id));
      setMessage("Removed from wishlist.");
    } catch (e: any) {
      setError(e?.message || "Failed to remove item");
    }
  };

  const propertyHref = (item: WishlistItem) =>
    item.type === "homestay" ? `/homestays/${item.propertyId}` : `/hotels/${item.propertyId}`;

  return (
    <AuthGate>
      <div>
        <div className={styles.pageHeader}>
          <h2>My Wishlist</h2>
          <p>Places you&apos;ve saved for future trips.</p>
        </div>

        {error && <p className={styles.errorText} style={{ marginBottom: 12 }}>{error}</p>}
        {message && <p className={styles.successText} style={{ marginBottom: 12 }}>{message}</p>}

        {loading ? (
          <PageLoader label="Loading wishlist…" />
        ) : error ? (
          <ErrorState message={error} onRetry={load} />
        ) : items.length === 0 ? (
          <div className={styles.card}>
            <div className={styles.stateBox}>
              <h4>Your wishlist is empty</h4>
              <p>Tap the heart icon on any property to save it here for later.</p>
              <Link href="/homestays" className={styles.primaryButton}>Explore Stays</Link>
            </div>
          </div>
        ) : (
          <div className={styles.wishGrid}>
            {items.map((item) => (
              <div key={item.id} className={styles.wishCard}>
                <div className={styles.wishImage}>
                  {item.image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={item.image} alt={item.name} />
                  ) : (
                    <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M3 21h18"/><path d="M5 21V7l7-4 7 4v14"/></svg>
                  )}
                  <button type="button" className={styles.wishRemove} onClick={() => remove(item)} aria-label="Remove from wishlist" title="Remove">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                  </button>
                </div>
                <div className={styles.wishBody}>
                  <h4>{item.name}</h4>
                  <p>{item.location || (item.type === "homestay" ? "Homestay" : "Hotel")}</p>
                  {item.rating ? <p>★ {Number(item.rating).toFixed(1)}</p> : null}
                  {item.price ? <p className={styles.price}>{formatMoney(item.price)} <span style={{ fontWeight: 400, color: "#64748b", fontSize: 12 }}>/ night</span></p> : null}
                  <Link href={propertyHref(item)}>View Details →</Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </AuthGate>
  );
}

export default TravellerWishlistPage;
