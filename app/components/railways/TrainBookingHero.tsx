"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import StationAutocomplete from "./StationAutocomplete";
import type { RailwayStation } from "@/lib/railways/railway-types";
import {
  BOOKING_QUOTAS,
  TRAVEL_CLASSES,
} from "@/lib/railways/railway-stations";
import { buildIrctcTrainSearchUrl, RAILWAY_LINKS } from "@/lib/railways/railway-links";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

function todayIST(): Date {
  // Asia/Kolkata calendar date without hardcoding "today".
  const now = new Date();
  const ist = new Date(now.toLocaleString("en-US", { timeZone: "Asia/Kolkata" }));
  return new Date(ist.getFullYear(), ist.getMonth(), ist.getDate());
}

function toISODate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function prettyDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  return `${dt.getDate()} ${MONTHS[dt.getMonth()]} · ${WEEKDAYS[dt.getDay()]}`;
}

function JourneyDatePicker({
  value,
  onChange,
}: {
  value: string;
  onChange: (iso: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [view, setView] = useState(() => {
    const t = todayIST();
    return { y: t.getFullYear(), m: t.getMonth() };
  });
  const today = todayIST();

  const openPicker = () => {
    if (value) {
      const [y, m] = value.split("-").map(Number);
      setView({ y: y || today.getFullYear(), m: (m || 1) - 1 });
    } else {
      setView({ y: today.getFullYear(), m: today.getMonth() });
    }
    setOpen((o) => !o);
  };

  const daysInMonth = new Date(view.y, view.m + 1, 0).getDate();
  const firstDow = new Date(view.y, view.m, 1).getDay();
  const cells: (number | null)[] = [
    ...Array(firstDow).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];

  const setQuick = (offset: number) => {
    const d = new Date(today);
    d.setDate(d.getDate() + offset);
    onChange(toISODate(d));
  };

  return (
    <div className="rw-field">
      <span className="rw-label">Journey Date</span>
      <div className="rw-date-wrap">
        <button type="button" className="rw-input rw-date-trigger" onClick={openPicker} style={{ textAlign: "left", cursor: "pointer" }}>
          {value ? prettyDate(value) : "Select Date"}
        </button>
        {open && (
          <div className="rw-calendar" role="dialog" aria-label="Choose journey date">
            <div className="rw-cal-head">
              <button
                type="button"
                className="rw-cal-nav"
                aria-label="Previous month"
                onClick={() =>
                  setView((v) => {
                    const m = v.m === 0 ? 11 : v.m - 1;
                    const y = v.m === 0 ? v.y - 1 : v.y;
                    return { y, m };
                  })
                }
              >
                ‹
              </button>
              <span className="rw-cal-title">
                {MONTHS[view.m]} {view.y}
              </span>
              <button
                type="button"
                className="rw-cal-nav"
                aria-label="Next month"
                onClick={() =>
                  setView((v) => {
                    const m = v.m === 11 ? 0 : v.m + 1;
                    const y = v.m === 11 ? v.y + 1 : v.y;
                    return { y, m };
                  })
                }
              >
                ›
              </button>
            </div>
            <div className="rw-cal-grid">
              {WEEKDAYS.map((d) => (
                <span key={d} className="rw-cal-dow">{d}</span>
              ))}
              {cells.map((day, i) => {
                if (day === null) return <span key={`x${i}`} />;
                const iso = toISODate(new Date(view.y, view.m, day));
                const disabled = iso < toISODate(today);
                return (
                  <button
                    key={day}
                    type="button"
                    className={`rw-cal-day ${value === iso ? "selected" : ""}`}
                    disabled={disabled}
                    onClick={() => {
                      onChange(iso);
                      setOpen(false);
                    }}
                  >
                    {day}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
      <div className="rw-quick-dates">
        {[
          ["Today", 0],
          ["Tomorrow", 1],
          ["Day After", 2],
        ].map(([label, offset]) => {
          const iso = toISODate(new Date(today.getTime() ? new Date(today.getFullYear(), today.getMonth(), today.getDate() + Number(offset)) : today));
          return (
            <button
              key={label as string}
              type="button"
              className={`rw-quick-date ${value === iso ? "active" : ""}`}
              onClick={() => setQuick(Number(offset))}
            >
              {label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

type Tab = "book" | "pnr" | "live";

export default function TrainBookingHero({
  activeTab,
  onTabChange,
  routeSeed,
}: {
  activeTab: Tab;
  onTabChange: (t: Tab) => void;
  routeSeed?: { from: RailwayStation; to: RailwayStation } | null;
}) {
  const router = useRouter();
  const [from, setFrom] = useState<RailwayStation | null>(null);
  const [to, setTo] = useState<RailwayStation | null>(null);
  const [date, setDate] = useState("");
  const [travelClass, setTravelClass] = useState("ALL");
  const [quota, setQuota] = useState("GN");
  const [copied, setCopied] = useState(false);
  const [swapSpin, setSwapSpin] = useState(false);
  const [searching, setSearching] = useState(false);

  // Apply a route selected from the Popular Routes / Destinations sections.
  useEffect(() => {
    if (routeSeed) {
      setFrom(routeSeed.from);
      setTo(routeSeed.to);
      onTabChange("book");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeSeed]);

  const swap = () => {
    setSwapSpin(true);
    setTimeout(() => setSwapSpin(false), 300);
    const f = from;
    setFrom(to);
    setTo(f);
  };

  const journeyText = useMemo(() => {
    const parts = [
      from ? `${from.name} (${from.code})` : null,
      to ? `${to.name} (${to.code})` : null,
      date ? prettyDate(date) : null,
      travelClass !== "ALL" ? `Class ${travelClass}` : "All Classes",
      `Quota ${BOOKING_QUOTAS.find((q) => q.code === quota)?.name || quota}`,
    ].filter(Boolean);
    return parts.join(" | ");
  }, [from, to, date, travelClass, quota]);

  const copyDetails = async () => {
    try {
      await navigator.clipboard.writeText(journeyText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* clipboard unavailable */
    }
  };

  const canSearch = Boolean(from && to && from.code !== to.code);

  /** Navigate to the internal search results page. */
  const searchTrains = () => {
    if (!from || !to) return;
    setSearching(true);
    // Build a date string in YYYYMMDD for the URL.
    const dateStr = date
      ? date.replace(/-/g, "")
      : (() => {
          const t = todayIST();
          const y = t.getFullYear();
          const m = String(t.getMonth() + 1).padStart(2, "0");
          const d = String(t.getDate()).padStart(2, "0");
          return `${y}${m}${d}`;
        })();
    const params = new URLSearchParams({
      srcStn: from.code,
      srcCity: from.city || from.name,
      destStn: to.code,
      destCity: to.city || to.name,
      date: dateStr,
      classCode: travelClass === "ALL" ? "" : travelClass,
      quota,
    });
    router.push(`/railways/listing?${params.toString()}`);
  };

  return (
    <section className="rw-hero">
      <div className="rw-hero-inner">
        <h1 className="rw-hero-title">Train Ticket Booking</h1>
        <p className="rw-hero-sub">
          Plan your journey, check live status and continue to official IRCTC for booking
        </p>

        <div className="rw-booking-card">
          <div className="rw-tabs" role="tablist">
            {(
              [
                ["book", "🎫", "Book Train Tickets"],
                ["pnr", "🧾", "PNR Status"],
                ["live", "📡", "Live Train Status"],
              ] as [Tab, string, string][]
            ).map(([key, icon, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={activeTab === key}
                className={`rw-tab ${activeTab === key ? "active" : ""}`}
                onClick={() => onTabChange(key)}
              >
                <span aria-hidden="true">{icon}</span> {label}
              </button>
            ))}
          </div>

          <div className="rw-tab-body">
            {activeTab === "book" && (
              <>
                <div className="rw-form-grid">
                  <StationAutocomplete
                    id="rw-from"
                    label="From"
                    placeholder="From station"
                    value={from}
                    excludeCode={to?.code}
                    onSelect={setFrom}
                  />
                  <button
                    type="button"
                    className="rw-swap"
                    aria-label="Swap stations"
                    onClick={swap}
                    style={swapSpin ? { transform: "rotate(180deg)" } : undefined}
                  >
                    ⇅
                  </button>
                  <StationAutocomplete
                    id="rw-to"
                    label="To"
                    placeholder="To station"
                    value={to}
                    excludeCode={from?.code}
                    onSelect={setTo}
                  />
                </div>

                <div className="rw-details-grid">
                  <JourneyDatePicker value={date} onChange={setDate} />
                  <div className="rw-field">
                    <span className="rw-label">Travel Class</span>
                    <select
                      className="rw-select"
                      value={travelClass}
                      onChange={(e) => setTravelClass(e.target.value)}
                    >
                      <option value="ALL">All Classes</option>
                      {TRAVEL_CLASSES.map((c) => (
                        <option key={c.code} value={c.code}>
                          {c.name} ({c.code})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="rw-field">
                    <span className="rw-label">Quota</span>
                    <select
                      className="rw-select"
                      value={quota}
                      onChange={(e) => setQuota(e.target.value)}
                    >
                      {BOOKING_QUOTAS.map((q) => (
                        <option key={q.code} value={q.code}>
                          {q.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {canSearch && (
                  <button
                    type="button"
                    className="rw-cta"
                    onClick={searchTrains}
                    disabled={searching}
                  >
                    {searching ? "SEARCHING…" : "SEARCH TRAINS"}
                  </button>
                )}
                {canSearch && (
                  <p className="rw-note">
                    <a
                      href={buildIrctcTrainSearchUrl({
                        fromCode: from?.code,
                        toCode: to?.code,
                        journeyDate: date,
                      })}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{ color: "#0066cc", fontWeight: 700 }}
                    >
                      Or search all trains directly on IRCTC ↗
                    </a>
                  </p>
                )}
                <p className="rw-note">
                  Reservations are completed on the official IRCTC website in a new tab.
                  Yatra Expertz does not process railway payments or issue tickets — you may
                  need to re-enter your journey details there.{" "}
                  <button type="button" className="rw-copy-btn" onClick={copyDetails}>
                    {copied ? "Copied!" : "Copy Journey Details"}
                  </button>
                </p>


              </>
            )}

            {activeTab === "pnr" && (
              <div className="rw-pnr-box">
                <h3 style={{ margin: "0 0 8px", fontSize: 20 }}>Check PNR Status</h3>
                <p style={{ color: "#64748b", fontSize: 14, margin: 0 }}>
                  Check the reservation status of your ticket on the official Indian
                  Railways enquiry portal.
                </p>
                <a
                  className="rw-pnr-redirect"
                  href={RAILWAY_LINKS.pnrEnquiry}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  CHECK PNR STATUS ↗
                </a>
                <p className="rw-note">
                  You will enter your 10-digit PNR on the official portal. Yatra Expertz
                  does not store PNR numbers.
                </p>
              </div>
            )}

            {activeTab === "live" && (
              <div className="rw-pnr-box">
                <h3 style={{ margin: "0 0 8px", fontSize: 20 }}>Live Train Status</h3>
                <p style={{ color: "#64748b", fontSize: 14, margin: 0 }}>
                  Search below to track a train by name or number and view its running
                  status, delay and journey progress.
                </p>
                <button
                  type="button"
                  className="rw-pnr-redirect"
                  style={{ border: "none", cursor: "pointer" }}
                  onClick={() => router.push("/railways/live-status")}
                >
                  OPEN LIVE TRACKING ↗
                </button>
              </div>
            )}
          </div>
        </div>

        <p className="rw-note" style={{ color: "rgba(255,255,255,0.65)", marginTop: 18 }}>
          Reservations completed on official IRCTC · Live status via authorised railway data
        </p>
      </div>
    </section>
  );
}
