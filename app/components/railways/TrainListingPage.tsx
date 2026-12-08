"use client";

/**
 * TrainListingPage — /railways/listing
 *
 * Full search-results page. Reads journey params from URL, fetches trains
 * from the MongoDB railway database (via /api/railways/search) and renders
 * filters, sort, date carousel, real train cards, route / live-status
 * drawers, booking summary modal, and IRCTC redirection.
 *
 * Data rules:
 * - Trains: genuine scheduled timetable data from MongoDB dataset.
 * - Fares / availability: NOT displayed. Users are directed to IRCTC.
 * - Live status: Railway Engine API when RAILWAY_API_KEY is configured;
 *   official NTES link as fallback.
 * - No fabricated mock data in production.
 */

import { useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import type { TrainSearchResult } from "@/lib/railways/railway-db-types";
import { RAILWAY_LINKS } from "@/lib/railways/railway-links";
import StationAutocomplete from "./StationAutocomplete";
import type { RailwayStation } from "@/lib/railways/railway-types";
import {
  BOOKING_QUOTAS,
  TRAVEL_CLASSES,
  TRAIN_CATEGORIES,
} from "@/lib/railways/railway-stations";
import "./listing.css";
import "./railways.css";

// ─────────────────────────────────────────────────────────────
// Date utilities
// ─────────────────────────────────────────────────────────────
const MONTHS_SHORT = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const MONTHS_FULL  = ["January","February","March","April","May","June","July","August","September","October","November","December"];
const WEEKDAYS_SHORT = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];

function todayIST(): Date {
  const now = new Date();
  const ist = new Date(now.toLocaleString("en-US", { timeZone: "Asia/Kolkata" }));
  return new Date(ist.getFullYear(), ist.getMonth(), ist.getDate());
}

function dateFromYYYYMMDD(s: string): Date | null {
  if (!/^\d{8}$/.test(s)) return null;
  const y = parseInt(s.slice(0,4),10);
  const m = parseInt(s.slice(4,6),10)-1;
  const d = parseInt(s.slice(6,8),10);
  const dt = new Date(y,m,d);
  return isNaN(dt.getTime()) ? null : dt;
}

function dateToYYYYMMDD(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth()+1).padStart(2,"0");
  const day = String(d.getDate()).padStart(2,"0");
  return `${y}${m}${day}`;
}

function isoDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
}

function formatDate(d: Date): string {
  return `${d.getDate()} ${MONTHS_SHORT[d.getMonth()]}`;
}

function formatDateLong(d: Date): string {
  return `${d.getDate()} ${MONTHS_FULL[d.getMonth()]} ${d.getFullYear()}`;
}

// ─────────────────────────────────────────────────────────────
// Train categorisation — works with both DB results and curated data
// ─────────────────────────────────────────────────────────────
function getTrainTypeBadge(category: string, name: string): { label: string; cls: string } {
  const cat = (category || "").toLowerCase();
  const n   = (name || "").toLowerCase();
  if (cat.includes("vande") || n.includes("vande bharat")) return { label: "Vande Bharat", cls: "rl-badge-vande" };
  if (cat.includes("rajdhani") || n.includes("rajdhani")) return { label: "Rajdhani", cls: "rl-badge-rajdhani" };
  if (cat.includes("shatabdi") || n.includes("shatabdi")) return { label: "Shatabdi", cls: "rl-badge-shatabdi" };
  if (cat.includes("duronto") || n.includes("duronto")) return { label: "Duronto", cls: "rl-badge-duronto" };
  if (cat.includes("superfast") || n.includes("superfast")) return { label: "Superfast", cls: "rl-badge-superfast" };
  if (cat.includes("tejas") || n.includes("tejas")) return { label: "Tejas", cls: "rl-badge-shatabdi" };
  if (cat.includes("garib rath") || n.includes("garib rath")) return { label: "Garib Rath", cls: "rl-badge-express" };
  return { label: category || "Express", cls: "rl-badge-express" };
}

/** Deprecated name-only version — keep for backward compat */
function getTrainType(name: string): { label: string; cls: string } {
  return getTrainTypeBadge("", name);
}

// ─────────────────────────────────────────────────────────────
// URL helpers
// ─────────────────────────────────────────────────────────────
function buildListingUrl(params: {
  srcStn: string; srcCity: string;
  destStn: string; destCity: string;
  date: string; classCode: string; quota: string;
}): string {
  const sp = new URLSearchParams({
    srcStn: params.srcStn,
    srcCity: params.srcCity,
    destStn: params.destStn,
    destCity: params.destCity,
    date: params.date,
    classCode: params.classCode,
    quota: params.quota,
  });
  return `/railways/listing?${sp.toString()}`;
}

// ─────────────────────────────────────────────────────────────
// Adaptor: TrainSearchResult has richer data than KnownTrain.
// All card/drawer components accept TrainSearchResult.
// ─────────────────────────────────────────────────────────────

function runningDaysBoolArray(rd: { SUN:boolean;MON:boolean;TUE:boolean;WED:boolean;THU:boolean;FRI:boolean;SAT:boolean } | undefined): boolean[] {
  if (!rd) return Array(7).fill(false);
  return [rd.SUN, rd.MON, rd.TUE, rd.WED, rd.THU, rd.FRI, rd.SAT];
}

function trainClasses(t: TrainSearchResult): string[] {
  if (t.availableClasses && t.availableClasses.length > 0) return t.availableClasses;
  return [];
}

// ─────────────────────────────────────────────────────────────
// Sub-components (refactored for TrainSearchResult)
// ─────────────────────────────────────────────────────────────

function SkeletonCard() {
  return (
    <div className="rl-skeleton-card">
      <div style={{ display:"flex", gap:12, marginBottom:12 }}>
        <div className="rl-skeleton h16 w50" />
        <div className="rl-skeleton h16 w30" />
      </div>
      <div style={{ display:"flex", gap:16, alignItems:"center", marginBottom:12 }}>
        <div className="rl-skeleton h40 w30" />
        <div className="rl-skeleton h8 w100" style={{ flex:1 }} />
        <div className="rl-skeleton h40 w30" />
      </div>
      <div style={{ display:"flex", gap:8 }}>
        {[0,1,2].map(i=><div key={i} className="rl-skeleton h16" style={{ flex:1 }} />)}
      </div>
    </div>
  );
}

function RunningDays({ days, selectedDow }: { days: boolean[]; selectedDow: number }) {
  const labels = ["S","M","T","W","T","F","S"];
  return (
    <div className="rl-running-days">
      {days.map((runs, i) => (
        <span
          key={i}
          className={`rl-day-chip ${runs ? (i===selectedDow ? "selected-day" : "runs") : ""}`}
          title={WEEKDAYS_SHORT[i]}
          aria-label={`${WEEKDAYS_SHORT[i]}: ${runs?"runs":"no service"}`}
        >
          {labels[i]}
        </span>
      ))}
    </div>
  );
}

function ClassCards({
  classes,
  selectedClass,
  onSelect,
  irctcUrl,
}: {
  classes: string[];
  selectedClass: string | null;
  onSelect: (c: string) => void;
  irctcUrl: string;
}) {
  const classInfo: Record<string,string> = {
    "1A": "First AC", "2A": "AC 2 Tier", "3A": "AC 3 Tier",
    "3E": "AC 3 Economy", "SL": "Sleeper", "CC": "Chair Car",
    "EC": "Executive CC", "2S": "Second Sitting", "FC": "First Class",
  };
  return (
    <div className="rl-classes-row" role="group" aria-label="Travel classes">
      {classes.map(c => (
        <button
          key={c}
          type="button"
          className={`rl-class-card ${selectedClass===c ? "selected" : ""}`}
          onClick={() => onSelect(c)}
          aria-pressed={selectedClass===c}
        >
          <div className="rl-class-code">{c}</div>
          <div className="rl-class-name">{classInfo[c] || c}</div>
          <div className="rl-class-fare">
            <a href={irctcUrl} target="_blank" rel="noopener noreferrer">
              Check fare & availability on IRCTC
            </a>
          </div>
        </button>
      ))}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// Route Drawer
// ─────────────────────────────────────────────────────────────
interface RouteDrawerProps {
  train: TrainSearchResult;
  srcStn: string;
  destStn: string;
  onClose: () => void;
}

function RouteDrawer({ train, srcStn, destStn, onClose }: RouteDrawerProps) {
  const [loading, setLoading] = useState(false);
  const [stops, setStops] = useState<{ stationCode?: string; stationName?: string; sequence?: number; scheduledArrival?: string|null; scheduledDeparture?: string|null; day?: number; distanceKm?: number|null }[]>([]);
  const [error, setError] = useState<string|null>(null);

  useEffect(() => {
    setLoading(true);
    setError(null);
    fetch(`/api/railways/trains/${train.trainNumber}/schedule?date=${encodeURIComponent(train.originatingDate)}`, { cache: "no-store" })
      .then(r => r.json())
      .then(data => {
        if (data.ok && data.data) {
          if (data.data.trainNumber === train.trainNumber && Array.isArray(data.data.stops)) {
            setStops(data.data.stops);
          } else {
            setError("unavailable");
          }
        } else {
          setError("providerConfigured" in data && !data.providerConfigured ? "not_configured" : "unavailable");
        }
      })
      .catch(() => setError("unavailable"))
      .finally(() => setLoading(false));
  }, [train.trainNumber, train.originatingDate]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const type = getTrainTypeBadge(train.trainCategory, train.trainName);
  const classArr = trainClasses(train);

  return (
    <div className="rl-drawer-overlay" onClick={e => e.target===e.currentTarget && onClose()}>
      <div className="rl-drawer" role="dialog" aria-modal="true" aria-labelledby="route-drawer-title">
        <div className="rl-drawer-head">
          <div>
            <h2 className="rl-drawer-title" id="route-drawer-title">Train Route &amp; Schedule</h2>
            <div className="rl-drawer-sub">
              <strong>{train.trainName}</strong> &nbsp;·&nbsp; #{train.trainNumber}
              &nbsp;<span className={`rl-train-type-badge ${type.cls}`}>{type.label}</span>
            </div>
          </div>
          <button className="rl-drawer-close" onClick={onClose} aria-label="Close drawer">×</button>
        </div>

        <div className="rl-drawer-body">
          {train.timetableSource && (
            <p style={{ padding: "0 24px", fontSize: 12, color: "#64748b" }}>
              Published stops · <a href={train.timetableSource.url} target="_blank" rel="noopener noreferrer">{train.timetableSource.name}</a>
            </p>
          )}
          {classArr.length > 0 && (
            <div style={{ padding:"14px 24px 0", borderBottom:"1px solid #f1f5f9" }}>
              <div style={{ fontSize:12, fontWeight:800, color:"#94a3b8", textTransform:"uppercase", letterSpacing:"0.05em", marginBottom:8 }}>Published Classes</div>
              <div style={{ display:"flex", gap:8, flexWrap:"wrap", marginBottom:14 }}>
                {classArr.map(c => <span key={c} style={{ background:"#eff6ff", color:"#0066cc", fontWeight:800, fontSize:12, padding:"4px 10px", borderRadius:6 }}>{c}</span>)}
              </div>
            </div>
          )}

          {loading && (
            <div style={{ padding:24 }}>
              {[0,1,2,3,4].map(i=><div key={i} className="rl-skeleton h12 w100" style={{ marginBottom:10 }} />)}
            </div>
          )}

          {!loading && error === "not_configured" && (
            <div style={{ padding:"24px", textAlign:"center" }}>
              <p style={{ fontSize:14, color:"#64748b", marginBottom:16 }}>
                Full route schedule requires the Railway Engine API to be configured.
              </p>
              <p style={{ fontSize:13, color:"#94a3b8" }}>
                Train runs between <strong>{train.boardingStation?.code || "origin"}</strong> and <strong>{train.destinationStation?.code || "destination"}</strong>.
              </p>
              <a href={RAILWAY_LINKS.ntesTrainSchedule} target="_blank" rel="noopener noreferrer" className="rl-empty-btn rl-empty-btn-secondary" style={{ marginTop:14, display:"inline-flex" }}>
                View Schedule on NTES ↗
              </a>
            </div>
          )}

          {!loading && error === "unavailable" && (
            <div style={{ padding:"24px", textAlign:"center" }}>
              <p style={{ fontSize:14, color:"#64748b", marginBottom:14 }}>
                Train schedule is currently unavailable from the data provider.
              </p>
              <a href={RAILWAY_LINKS.ntesTrainSchedule} target="_blank" rel="noopener noreferrer" className="rl-empty-btn rl-empty-btn-secondary" style={{ display:"inline-flex" }}>
                Check Schedule on NTES ↗
              </a>
            </div>
          )}

          {!loading && !error && stops.length >= 2 && (
            <table className="rl-route-table">
              <thead>
                <tr className="rl-route-head-row">
                  <th className="rl-route-th">Station</th>
                  <th className="rl-route-th">Arrival</th>
                  <th className="rl-route-th">Departure</th>
                  <th className="rl-route-th">Day</th>
                </tr>
              </thead>
              <tbody>
                {stops.map((s, i) => {
                  const isBoarding = s.sequence === train.boardingStation.sequence && s.stationCode === train.boardingStation.code;
                  const isDest     = s.sequence === train.destinationStation.sequence && s.stationCode === train.destinationStation.code;
                  return (
                    <tr
                      key={`${s.stationCode}-${i}`}
                      className={`rl-route-row ${isBoarding?"boarding":""} ${isDest?"destination":""}`}
                    >
                      <td className="rl-route-td">
                        <span className="rl-route-stn-dot" />
                        <span className="rl-route-stn-name">{s.stationName || s.stationCode}</span>
                        {s.stationCode && <span className="rl-route-stn-code" style={{ marginLeft:6 }}>{s.stationCode}</span>}
                        {isBoarding && <span style={{ marginLeft:8, fontSize:10, background:"#dbeafe", color:"#1d4ed8", padding:"2px 6px", borderRadius:4, fontWeight:800 }}>BOARDING</span>}
                        {isDest     && <span style={{ marginLeft:8, fontSize:10, background:"#dcfce7", color:"#15803d", padding:"2px 6px", borderRadius:4, fontWeight:800 }}>DESTINATION</span>}
                      </td>
                      <td className="rl-route-td" style={{ color:"#334155" }}>{s.scheduledArrival || "—"}</td>
                      <td className="rl-route-td" style={{ color:"#334155" }}>{s.scheduledDeparture || "—"}</td>
                      <td className="rl-route-td" style={{ color:"#64748b" }}>{s.day == null ? "—" : s.day + 1}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}

          {!loading && !error && stops.length < 2 && (
            <div style={{ padding:"24px", textAlign:"center" }}>
              <p style={{ fontSize:14, color:"#64748b" }}>
                Full intermediate stop data is not available for this train.
                The route runs between <strong>{train.boardingStation?.code || "origin"}</strong> and <strong>{train.destinationStation?.code || "destination"}</strong>.
              </p>
              <a href={RAILWAY_LINKS.ntesTrainSchedule} target="_blank" rel="noopener noreferrer"
                 className="rl-empty-btn rl-empty-btn-secondary" style={{ marginTop:14, display:"inline-flex" }}>
                View Full Schedule on NTES ↗
              </a>
            </div>
          )}
        </div>

        <div className="rl-drawer-footer">
          <a href={RAILWAY_LINKS.ntesTrainSchedule} target="_blank" rel="noopener noreferrer" className="rl-action-link">
            View on NTES ↗
          </a>
          <button type="button" className="rl-modal-btn-secondary" style={{ flex:"0 0 auto", width:"auto", padding:"0 20px" }} onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// Booking Summary Modal
// ─────────────────────────────────────────────────────────────
interface BookingModalProps {
  train: TrainSearchResult;
  srcStn: string; srcCity: string;
  destStn: string; destCity: string;
  date: string; // YYYYMMDD
  selectedClass: string | null;
  quota: string;
  onClose: () => void;
}

function BookingModal({ train, srcStn, srcCity, destStn, destCity, date, selectedClass, quota, onClose }: BookingModalProps) {
  const [copied, setCopied] = useState(false);
  const isoDate_ = date.length===8 ? `${date.slice(0,4)}-${date.slice(4,6)}-${date.slice(6,8)}` : date;
  const dateDisplay = dateFromYYYYMMDD(date) ? formatDateLong(dateFromYYYYMMDD(date)!) : date;
  const className = TRAVEL_CLASSES.find(c=>c.code===selectedClass)?.name || selectedClass || "All Classes";
  const quotaName = BOOKING_QUOTAS.find(q=>q.code===quota)?.name || quota;

  const summaryText = [
    `Train: ${train.trainName} (#${train.trainNumber})`,
    `From: ${srcCity} (${srcStn})`,
    `To: ${destCity} (${destStn})`,
    `Date: ${dateDisplay}`,
    `Class: ${className}`,
    `Quota: ${quotaName}`,
  ].join("\n");

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(summaryText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch { /* unavailable */ }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key==="Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  void isoDate_;

  return (
    <div className="rl-modal-overlay" onClick={e => e.target===e.currentTarget && onClose()}>
      <div className="rl-modal" role="dialog" aria-modal="true" aria-labelledby="booking-modal-title">
        <div className="rl-modal-head">
          <h2 className="rl-modal-title" id="booking-modal-title">Your Selected Journey</h2>
          <p className="rl-modal-sub">Review before continuing to IRCTC</p>
          <button className="rl-modal-close" onClick={onClose} aria-label="Close">×</button>
        </div>
        <div className="rl-modal-body">
          <div style={{ marginBottom:20 }}>
            <div className="rl-summary-row"><span className="rl-summary-label">Train</span><span className="rl-summary-value">{train.trainName}</span></div>
            <div className="rl-summary-row"><span className="rl-summary-label">Train No.</span><span className="rl-summary-value">{train.trainNumber}</span></div>
            <div className="rl-summary-row"><span className="rl-summary-label">From</span><span className="rl-summary-value">{srcCity} ({srcStn})</span></div>
            <div className="rl-summary-row"><span className="rl-summary-label">To</span><span className="rl-summary-value">{destCity} ({destStn})</span></div>
            <div className="rl-summary-row"><span className="rl-summary-label">Date</span><span className="rl-summary-value">{dateDisplay}</span></div>
            <div className="rl-summary-row"><span className="rl-summary-label">Class</span><span className="rl-summary-value">{className}</span></div>
            <div className="rl-summary-row"><span className="rl-summary-label">Quota</span><span className="rl-summary-value">{quotaName}</span></div>
          </div>
          <div className="rl-notice">
            You will complete your ticket reservation and payment on the official IRCTC website.
            You may need to enter your journey details again on IRCTC.
          </div>
          <div className="rl-modal-actions">
            <button type="button" className="rl-modal-btn-secondary" onClick={copy}>
              {copied ? "✓ Copied!" : "📋 Copy Journey Details"}
            </button>
            <a
              href={RAILWAY_LINKS.irctcTrainSearch}
              target="_blank"
              rel="noopener noreferrer"
              className="rl-modal-btn-primary"
              style={{ display:"flex", alignItems:"center", justifyContent:"center", textDecoration:"none" }}
            >
              Continue to IRCTC ↗
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// Nearby Dates Panel
// ─────────────────────────────────────────────────────────────
function NearbyDates({
  currentDate,
  onSelect,
}: {
  currentDate: Date;
  onSelect: (d: Date) => void;
}) {
  const today = todayIST();
  const dates: Date[] = [];
  for (let offset = -3; offset <= 4; offset++) {
    const d = new Date(currentDate.getFullYear(), currentDate.getMonth(), currentDate.getDate() + offset);
    dates.push(d);
  }
  return (
    <div className="rl-nearby-dates">
      <div className="rl-nearby-title">Nearby Travel Dates</div>
      <div className="rl-nearby-scroll">
        {dates.map((d, i) => {
          const isPast = d < today;
          const isCurrent = isoDate(d) === isoDate(currentDate);
          return (
            <button
              key={i}
              type="button"
              className={`rl-nearby-date-btn ${isCurrent ? "selected" : ""}`}
              disabled={isPast}
              onClick={() => !isPast && onSelect(d)}
            >
              <span className="rl-date-dow">{WEEKDAYS_SHORT[d.getDay()]}</span>
              <span className="rl-date-num" style={{ fontSize:14 }}>{d.getDate()}</span>
              <span className="rl-date-mon">{MONTHS_SHORT[d.getMonth()]}</span>
            </button>
          );
        })}
      </div>
      <p className="rl-data-source-note" style={{ marginTop:8, textAlign:"left" }}>
        Check on IRCTC for seat availability on each date.
      </p>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// Filter sidebar content (shared between desktop and mobile)
// ─────────────────────────────────────────────────────────────
interface Filters {
  acOnly: boolean;
  classFilters: Set<string>;
  trainTypes: Set<string>;
  quotaFilter: string;
}

function FiltersPanel({
  filters,
  onChange,
  onClear,
}: {
  filters: Filters;
  onChange: (f: Filters) => void;
  onClear: () => void;
}) {
  const [openSections, setOpenSections] = useState({ quick:true, quota:true, class:true, type:false });
  const toggle = (k: keyof typeof openSections) => setOpenSections(s => ({ ...s, [k]:!s[k] }));

  const toggleClass = (c: string) => {
    const next = new Set(filters.classFilters);
    next.has(c) ? next.delete(c) : next.add(c);
    onChange({ ...filters, classFilters: next });
  };
  const toggleType = (t: string) => {
    const next = new Set(filters.trainTypes);
    next.has(t) ? next.delete(t) : next.add(t);
    onChange({ ...filters, trainTypes: next });
  };

  const trainTypeLabels = TRAIN_CATEGORIES.map(c => c.name);

  return (
    <>
      <div className="rl-filter-head">
        <span className="rl-filter-title">Filters</span>
        <button type="button" className="rl-filter-clear" onClick={onClear}>Clear All</button>
      </div>

      {/* Quick Filters */}
      <div className="rl-filter-section">
        <div className="rl-filter-section-title" onClick={() => toggle("quick")}>
          Quick Filters <span>{openSections.quick ? "▾" : "▸"}</span>
        </div>
        {openSections.quick && (
          <>
            <label className="rl-filter-option">
              <input type="checkbox" checked={filters.acOnly} onChange={e => onChange({ ...filters, acOnly:e.target.checked })} />
              AC Trains Only
            </label>
          </>
        )}
      </div>

      {/* Booking Quota */}
      <div className="rl-filter-section">
        <div className="rl-filter-section-title" onClick={() => toggle("quota")}>
          Booking Quota <span>{openSections.quota ? "▾" : "▸"}</span>
        </div>
        {openSections.quota && (
          <>
            {[{ code:"GN", name:"General" },{ code:"TQ", name:"Tatkal" },{ code:"PT", name:"Premium Tatkal" },{ code:"LD", name:"Ladies" }].map(q => (
              <label key={q.code} className="rl-filter-option">
                <input type="radio" name="quota-filter" checked={filters.quotaFilter===q.code} onChange={() => onChange({ ...filters, quotaFilter:q.code })} />
                {q.name}
              </label>
            ))}
          </>
        )}
      </div>

      {/* Journey Class */}
      <div className="rl-filter-section">
        <div className="rl-filter-section-title" onClick={() => toggle("class")}>
          Journey Class <span>{openSections.class ? "▾" : "▸"}</span>
        </div>
        {openSections.class && (
          <>
            {["1A","2A","3A","3E","SL","CC","EC","2S"].map(c => (
              <label key={c} className="rl-filter-option">
                <input type="checkbox" checked={filters.classFilters.has(c)} onChange={() => toggleClass(c)} />
                {c}
              </label>
            ))}
          </>
        )}
      </div>

      {/* Train Types */}
      <div className="rl-filter-section">
        <div className="rl-filter-section-title" onClick={() => toggle("type")}>
          Train Types <span>{openSections.type ? "▾" : "▸"}</span>
        </div>
        {openSections.type && (
          <>
            {trainTypeLabels.map(t => (
              <label key={t} className="rl-filter-option">
                <input type="checkbox" checked={filters.trainTypes.has(t)} onChange={() => toggleType(t)} />
                {t}
              </label>
            ))}
          </>
        )}
      </div>
    </>
  );
}

// ─────────────────────────────────────────────────────────────
// Modify search bar
// ─────────────────────────────────────────────────────────────
function ModifySearchBar({
  srcStn, srcCity, destStn, destCity, dateStr, classCode, quota, onSearch,
}: {
  srcStn: string; srcCity: string; destStn: string; destCity: string;
  dateStr: string; classCode: string; quota: string;
  onSearch: (p: { srcStn:string; srcCity:string; destStn:string; destCity:string; date:string; classCode:string; quota:string }) => void;
}) {
  const [from, setFrom] = useState<RailwayStation|null>({ code:srcStn, name:srcCity, city:srcCity });
  const [to,   setTo  ] = useState<RailwayStation|null>({ code:destStn, name:destCity, city:destCity });
  const dateObj = dateFromYYYYMMDD(dateStr);
  const [date, setDate] = useState(dateObj ? isoDate(dateObj) : "");
  const [cls,  setCls  ] = useState(classCode || "");
  const [qt,   setQt   ] = useState(quota || "GN");

  const swap = () => { const f=from; setFrom(to); setTo(f); };

  const submit = () => {
    if (!from || !to || from.code===to.code) return;
    const dateStamp = date ? date.replace(/-/g,"") : dateToYYYYMMDD(todayIST());
    onSearch({ srcStn:from.code, srcCity:from.city||from.name, destStn:to.code, destCity:to.city||to.name, date:dateStamp, classCode:cls, quota:qt });
  };

  return (
    <div className="rl-modify-form">
      <StationAutocomplete id="mod-from" label="From" value={from} excludeCode={to?.code} onSelect={setFrom} />
      <button type="button" className="rl-sb-swap" onClick={swap} aria-label="Swap stations" style={{ alignSelf:"end", marginBottom:0 }}>⇅</button>
      <StationAutocomplete id="mod-to" label="To" value={to} excludeCode={from?.code} onSelect={setTo} />
      <div className="rw-field">
        <span className="rw-label">Date</span>
        <input
          type="date"
          className="rw-input"
          value={date}
          min={isoDate(todayIST())}
          onChange={e => setDate(e.target.value)}
        />
      </div>
      <div className="rw-field">
        <span className="rw-label">Class</span>
        <select className="rw-select" value={cls} onChange={e => setCls(e.target.value)}>
          <option value="">All Classes</option>
          {TRAVEL_CLASSES.map(c => <option key={c.code} value={c.code}>{c.name} ({c.code})</option>)}
        </select>
      </div>
      <button type="button" className="rl-sb-btn" onClick={submit} style={{ alignSelf:"end", marginBottom:0 }}>
        🔍 Search
      </button>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// Individual Train Card
// ─────────────────────────────────────────────────────────────
interface TrainCardProps {
  train: TrainSearchResult;
  srcStn: string; srcCity: string;
  destStn: string; destCity: string;
  dateObj: Date;
  quota: string;
  onViewRoute: () => void;
  onLiveStatus: () => void;
  onBook: (cls: string|null) => void;
  onDateChange: (d: Date) => void;
}

function TrainCard({ train, srcStn, srcCity, destStn, destCity, dateObj, quota, onViewRoute, onLiveStatus, onBook, onDateChange }: TrainCardProps) {
  const [selectedClass, setSelectedClass] = useState<string|null>(null);
  const [showNearby, setShowNearby] = useState(false);
  const type = getTrainTypeBadge(train.trainCategory, train.trainName);
  const days = runningDaysBoolArray(train.runningDays);
  const classes = trainClasses(train);
  const dow = new Date(`${train.originatingDate}T00:00:00Z`).getUTCDay();

  // Real departure/arrival from dataset
  const depTime = train.boardingStation?.departureTime || null;
  const arrTime = train.destinationStation?.arrivalTime || null;
  const durationDisplay = train.durationDisplay || "—";
  const isOvernight = train.isOvernightArrival;

  return (
    <div className="rl-train-card">
      {/* Header */}
      <div className="rl-train-card-head">
        <div>
          <div className="rl-train-name-row">
            <h3 className="rl-train-name">{train.trainName}</h3>
            <span className="rl-train-number">{train.trainNumber}</span>
            <span className={`rl-train-type-badge ${type.cls}`}>{type.label}</span>
          </div>
          <div style={{ display:"flex", alignItems:"center", gap:10, marginTop:8, flexWrap:"wrap" }}>
            <span style={{ fontSize:11.5, color:"#64748b", fontWeight:600 }}>Runs:</span>
            <RunningDays days={days} selectedDow={dow} />
          </div>
        </div>
        <button type="button" className="rl-action-link" onClick={onViewRoute} style={{ alignSelf:"flex-start" }}>
          🗺 View Route
        </button>
      </div>

      {/* Journey Row */}
      <div className="rl-journey-row">
        <div className="rl-journey-station">
          <div className="rl-journey-time">{depTime || "—"}</div>
          <div className="rl-journey-stn-name">{train.boardingStation?.name || srcCity}</div>
          <div className="rl-journey-stn-code">{srcStn}</div>
          {train.boardingStation?.departureDate && (
            <div style={{ fontSize:11, color:"#94a3b8", marginTop:2 }}>{train.boardingStation.departureDate}</div>
          )}
        </div>

        <div className="rl-journey-mid">
          <div className="rl-journey-line">
            <span className="rl-line-dot" />
            <span className="rl-line-track" />
            <span className="rl-line-dot" />
          </div>
          <div className="rl-journey-dur">{durationDisplay}</div>
          <button type="button" className="rl-journey-view-route" onClick={onViewRoute}>View Route</button>
        </div>

        <div className="rl-journey-station dest">
          <div className="rl-journey-time">{arrTime || "—"}</div>
          <div className="rl-journey-stn-name">{train.destinationStation?.name || destCity}</div>
          <div className="rl-journey-stn-code">{destStn}</div>
          {isOvernight && (
            <div style={{ fontSize:10, color:"#d97706", fontWeight:700, marginTop:2 }}>+{train.destinationStation.arrivalDayOffset - train.boardingStation.departureDayOffset} day</div>
          )}
          {train.destinationStation?.arrivalDate && (
            <div style={{ fontSize:11, color:"#94a3b8", marginTop:2 }}>{train.destinationStation.arrivalDate}</div>
          )}
        </div>
      </div>

      {/* Class Cards */}
      {classes.length > 0 ? (
        <>
          <ClassCards
            classes={classes}
            selectedClass={selectedClass}
            onSelect={c => setSelectedClass(prev => prev===c ? null : c)}
            irctcUrl={RAILWAY_LINKS.irctcTrainSearch}
          />
          {train.classSource && (
            <p style={{ padding: "0 20px", fontSize: 12, color: "#64748b" }}>
              Published classes · <a href={train.classSource.url} target="_blank" rel="noopener noreferrer">{train.classSource.name}</a>
            </p>
          )}
        </>
      ) : (
        <p style={{ padding: "0 20px", fontSize: 12, color: "#64748b" }}>
          Travel classes unverified. Check IRCTC for this journey.
        </p>
      )}

      {/* Nearby Dates */}
      {showNearby && (
        <NearbyDates currentDate={dateObj} onSelect={d => { onDateChange(d); setShowNearby(false); }} />
      )}

      {/* Card Actions */}
      <div className="rl-card-actions">
        <button type="button" className="rl-action-link" onClick={() => setShowNearby(v=>!v)}>
          📅 Nearby Dates
        </button>
        <span className="rl-action-sep" />
        <button type="button" className="rl-action-link" onClick={onViewRoute}>
          🗓 Schedule
        </button>
        <span className="rl-action-sep" />
        <button type="button" className="rl-action-link" onClick={onLiveStatus}>
          📡 Live Status
        </button>
        <button
          type="button"
          className="rl-book-btn"
          onClick={() => onBook(selectedClass)}
        >
          Book on IRCTC ↗
        </button>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// Main Page Component
// ─────────────────────────────────────────────────────────────
export default function TrainListingPage() {
  const sp    = useSearchParams();
  const router = useRouter();

  // Parse URL params.
  const srcStn   = (sp.get("srcStn") || "").toUpperCase();
  const srcCity  = sp.get("srcCity") || srcStn;
  const destStn  = (sp.get("destStn") || "").toUpperCase();
  const destCity = sp.get("destCity") || destStn;
  const dateParam = sp.get("date") || "";
  const classCodeParam = sp.get("classCode") || "";
  const quotaParam     = sp.get("quota") || "GN";

  const dateObj = dateFromYYYYMMDD(dateParam) || todayIST();

  // State
  const [trains, setTrains] = useState<TrainSearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [error,   setError  ] = useState<string|null>(null);
  const [disclaimer, setDisclaimer] = useState<string|null>(null);
  const [showModify, setShowModify] = useState(false);
  const [showMobileFilters, setShowMobileFilters] = useState(false);

  // Drawer / modal state
  const [routeFor,   setRouteFor  ] = useState<TrainSearchResult|null>(null);
  const [bookingFor, setBookingFor] = useState<{ train:TrainSearchResult; cls:string|null }|null>(null);

  // Filters
  const [filters, setFilters] = useState<Filters>({
    acOnly: false,
    classFilters: new Set<string>(),
    trainTypes: new Set<string>(),
    quotaFilter: quotaParam,
  });

  // Sort
  const [sort, setSort] = useState<"name"|"departure"|"arrival"|"duration">("departure");

  // Sort helper
  function depToMins(time: string|null|undefined, dayOffset: number): number {
    if (!time) return dayOffset * 1440 + 1439;
    const parts = time.split(":").map(Number);
    return dayOffset * 1440 + (parts[0]||0)*60 + (parts[1]||0);
  }

  // Abort ref to cancel stale requests.
  const fetchIdRef = useRef(0);

  // Fetch trains whenever URL params change.
  useEffect(() => {
    const id = ++fetchIdRef.current;
    if (!srcStn || !destStn || srcStn === destStn) {
      setTrains([]);
      setError(srcStn && destStn && srcStn===destStn ? "Source and destination cannot be the same." : null);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    setError(null);

    const params = new URLSearchParams({ srcStn, destStn, classCode: classCodeParam, quota: quotaParam, limit: "50" });
    if (dateParam) params.set("date", dateParam);

    const fetchPage = (page: number) =>
      fetch(`/api/railways/search?${params}&page=${page}`, { cache:"no-store", signal: controller.signal }).then(r => r.json());

    fetchPage(1)
      .then(async data => {
        if (id !== fetchIdRef.current) return; // stale
        if (!data.ok) throw new Error(data.error?.message || "Could not load trains.");
        // New API wraps trains in data.data.trains
        const payload = data.data || data;
        let allTrains: TrainSearchResult[] = payload.trains || [];
        const total: number = payload.pagination?.total ?? allTrains.length;
        const pageSize: number = payload.pagination?.limit ?? 50;

        // Fetch remaining pages so ALL matching trains are displayed.
        const totalPages = Math.ceil(total / Math.max(1, pageSize));
        for (let p = 2; p <= totalPages; p++) {
          if (id !== fetchIdRef.current) return;
          const next = await fetchPage(p);
          if (id !== fetchIdRef.current) return;
          if (!next.ok || next.data?.datasetVersion !== payload.datasetVersion) {
            throw new Error("The timetable changed or a results page failed to load. Please search again.");
          }
          const np = next.data;
          const batch: TrainSearchResult[] = np.trains || [];
          if (batch.length === 0) break;
          allTrains = allTrains.concat(batch);
        }

        // De-duplicate by train number (defensive).
        const seen = new Set<string>();
        allTrains = allTrains.filter(t => {
          if (seen.has(t.trainNumber)) return false;
          seen.add(t.trainNumber);
          return true;
        });

        setTrains(allTrains);
        setDisclaimer(payload.disclaimer || null);
      })
      .catch(e => {
        if (id !== fetchIdRef.current) return;
        setError(e.message || "Failed to load trains.");
      })
      .finally(() => {
        if (id !== fetchIdRef.current) return;
        setLoading(false);
      });
    return () => {
      fetchIdRef.current++;
      controller.abort();
    };
  }, [srcStn, destStn, dateParam, classCodeParam, quotaParam]);

  // Apply filters.
  const filtered = trains.filter(t => {
    if (filters.acOnly) {
      const classes = trainClasses(t);
      if (!classes.some(c => ["1A","2A","3A","3E","CC","EC"].includes(c))) return false;
    }
    if (filters.classFilters.size > 0) {
      const classes = trainClasses(t);
      if (!classes.some(c => filters.classFilters.has(c))) return false;
    }
    if (filters.trainTypes.size > 0) {
      const type = getTrainTypeBadge(t.trainCategory, t.trainName);
      if (!filters.trainTypes.has(type.label)) return false;
    }
    return true;
  });

  // Apply sort.
  const sorted = [...filtered].sort((a, b) => {
    if (sort === "departure") {
      // Sort by actual departure time
      const at = depToMins(a.boardingStation?.departureTime, 0);
      const bt = depToMins(b.boardingStation?.departureTime, 0);
      return at - bt;
    }
    if (sort === "duration") {
      return (a.durationMinutes || 9999) - (b.durationMinutes || 9999);
    }
    if (sort === "arrival") {
      const at = depToMins(a.destinationStation?.arrivalTime, (a.destinationStation?.arrivalDayOffset ?? 0) - (a.boardingStation?.departureDayOffset ?? 0));
      const bt = depToMins(b.destinationStation?.arrivalTime, (b.destinationStation?.arrivalDayOffset ?? 0) - (b.boardingStation?.departureDayOffset ?? 0));
      return at - bt;
    }
    return a.trainName.localeCompare(b.trainName);
  });

  const clearFilters = () => setFilters({ acOnly:false, classFilters:new Set(), trainTypes:new Set(), quotaFilter:"GN" });

  const changeDate = (d: Date) => {
    const p = new URLSearchParams(sp.toString());
    p.set("date", dateToYYYYMMDD(d));
    router.push(`/railways/listing?${p.toString()}`);
  };

  const handleSearch = (params: { srcStn:string; srcCity:string; destStn:string; destCity:string; date:string; classCode:string; quota:string }) => {
    setShowModify(false);
    router.push(buildListingUrl(params));
  };

  // Build a date carousel covering today and the next 13 days.
  const today = todayIST();
  const carouselDates: Date[] = Array.from({ length: 14 }, (_, i) => {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + i);
    return d;
  });

  const paramsValid = Boolean(srcStn && destStn && srcStn !== destStn);

  return (
    <div className="rl-page">
      {/* ---- Sticky Search Bar ---- */}
      <div className="rl-search-bar">
        <div className="rl-search-bar-inner">
          <div className="rl-sb-field">
            <span className="rl-sb-label">From</span>
            <span className="rl-sb-value">{srcCity || srcStn || "—"}</span>
            {srcStn && srcStn !== srcCity && <span className="rl-sb-code">{srcStn}</span>}
          </div>
          <button type="button" className="rl-sb-swap" onClick={() => {
            const p = new URLSearchParams(sp.toString());
            p.set("srcStn", destStn); p.set("srcCity", destCity);
            p.set("destStn", srcStn); p.set("destCity", srcCity);
            router.push(`/railways/listing?${p.toString()}`);
          }} aria-label="Swap stations">⇅</button>
          <div className="rl-sb-field">
            <span className="rl-sb-label">To</span>
            <span className="rl-sb-value">{destCity || destStn || "—"}</span>
            {destStn && destStn !== destCity && <span className="rl-sb-code">{destStn}</span>}
          </div>
          <span className="rl-sb-divider" />
          <div className="rl-sb-field">
            <span className="rl-sb-label">Date</span>
            <span className="rl-sb-value">{formatDate(dateObj)}</span>
            <span className="rl-sb-code">{WEEKDAYS_SHORT[dateObj.getDay()]}</span>
          </div>
          <span className="rl-sb-divider" />
          <div className="rl-sb-field">
            <span className="rl-sb-label">Class</span>
            <span className="rl-sb-value">{classCodeParam || "All"}</span>
          </div>
          <button type="button" className="rl-sb-btn" onClick={() => setShowModify(v=>!v)}>
            ✎ Modify
          </button>
        </div>

        {showModify && (
          <ModifySearchBar
            srcStn={srcStn} srcCity={srcCity}
            destStn={destStn} destCity={destCity}
            dateStr={dateParam} classCode={classCodeParam} quota={quotaParam}
            onSearch={handleSearch}
          />
        )}
      </div>

      {/* ---- Main Content ---- */}
      <div className="rl-content">
        {/* ---- Date Carousel ---- */}
        {paramsValid && (
          <div className="rl-date-carousel-wrap">
            <button type="button" className="rl-carousel-nav" aria-label="Earlier dates"
              onClick={() => {
                const d = new Date(dateObj.getFullYear(), dateObj.getMonth(), dateObj.getDate()-1);
                if (d >= today) changeDate(d);
              }}>‹</button>
            <div className="rl-carousel-scroll" role="list">
              {carouselDates.map((d, i) => {
                const isCurrent = isoDate(d) === isoDate(dateObj);
                return (
                  <button
                    key={i}
                    type="button"
                    role="listitem"
                    className={`rl-date-btn ${isCurrent ? "selected" : ""}`}
                    onClick={() => changeDate(d)}
                    aria-label={`${WEEKDAYS_SHORT[d.getDay()]} ${formatDate(d)}`}
                    aria-pressed={isCurrent}
                  >
                    <span className="rl-date-dow">{WEEKDAYS_SHORT[d.getDay()]}</span>
                    <span className="rl-date-num">{d.getDate()}</span>
                    <span className="rl-date-mon">{MONTHS_SHORT[d.getMonth()]}</span>
                  </button>
                );
              })}
            </div>
            <button type="button" className="rl-carousel-nav" aria-label="Later dates"
              onClick={() => changeDate(new Date(dateObj.getFullYear(), dateObj.getMonth(), dateObj.getDate()+1))}>›</button>
          </div>
        )}

        {/* Mobile filter bar */}
        <div className="rl-mobile-filter-bar">
          <button type="button" className="rl-mobile-filter-btn" onClick={() => setShowMobileFilters(true)}>
            ⊞ Filters {(filters.acOnly || filters.classFilters.size > 0 || filters.trainTypes.size > 0) ? "●" : ""}
          </button>
          <button type="button" className={`rl-mobile-filter-btn ${sort==="departure"?"active":""}`} onClick={() => setSort("departure")}>
            Earliest Depart
          </button>
          <button type="button" className={`rl-mobile-filter-btn ${sort==="duration"?"active":""}`} onClick={() => setSort("duration")}>
            Shortest
          </button>
        </div>

        {/* ---- Desktop Layout ---- */}
        {paramsValid && (
          <div className="rl-layout">
            {/* Filter sidebar */}
            <aside className="rl-sidebar" aria-label="Train filters">
              <FiltersPanel filters={filters} onChange={setFilters} onClear={clearFilters} />
            </aside>

            {/* Results column */}
            <div>
              {/* Results meta + sort */}
              <div className="rl-results-meta">
                <div className="rl-results-count">
                  {loading ? "Searching trains…" : (
                    <>
                      <span>{sorted.length}</span> {sorted.length === 1 ? "train" : "trains"} found
                      {" "}· {srcCity} → {destCity} · {formatDateLong(dateObj)}
                    </>
                  )}
                </div>
                <div className="rl-sort-wrap">
                  <span className="rl-sort-label">Sort by:</span>
                  <button type="button" className={`rl-sort-btn ${sort==="departure"?"active":""}`} onClick={() => setSort("departure")}>Earliest Departure</button>
                  <button type="button" className={`rl-sort-btn ${sort==="arrival"?"active":""}`} onClick={() => setSort("arrival")}>Earliest Arrival</button>
                  <button type="button" className={`rl-sort-btn ${sort==="duration"?"active":""}`} onClick={() => setSort("duration")}>Shortest Duration</button>
                  <button type="button" className={`rl-sort-btn ${sort==="name"?"active":""}`} onClick={() => setSort("name")}>Train Name</button>
                </div>
              </div>

              {/* Loading skeletons */}
              {loading && (
                <>
                  <SkeletonCard /><SkeletonCard /><SkeletonCard />
                  <div className="rl-data-source-note">Searching trains for your journey…</div>
                </>
              )}

              {/* Error state */}
              {!loading && error && (
                <div className="rl-empty-state">
                  <span className="rl-empty-icon">⚠️</span>
                  <h2 className="rl-empty-title">Search Unavailable</h2>
                  <p className="rl-empty-desc">
                    Train search information is currently unavailable. You can continue your search on the official IRCTC website.
                  </p>
                  <div className="rl-empty-actions">
                    <a href={RAILWAY_LINKS.irctcTrainSearch} target="_blank" rel="noopener noreferrer" className="rl-empty-btn rl-empty-btn-primary">
                      Search on IRCTC ↗
                    </a>
                    <button type="button" className="rl-empty-btn rl-empty-btn-secondary" onClick={() => setShowModify(true)}>
                      Modify Search
                    </button>
                  </div>
                </div>
              )}

              {/* No results */}
              {!loading && !error && trains.length === 0 && (
                <div className="rl-empty-state">
                  <span className="rl-empty-icon">🚂</span>
                  <h2 className="rl-empty-title">No Matching Trains Found</h2>
                  <p className="rl-empty-desc">
                    No scheduled trains found in our directory for {srcCity} → {destCity} on {formatDateLong(dateObj)}.
                    Try another travel date or search directly on IRCTC for the full train list.
                  </p>
                  <div className="rl-empty-actions">
                    <button type="button" className="rl-empty-btn rl-empty-btn-secondary" onClick={() => changeDate(new Date(dateObj.getFullYear(), dateObj.getMonth(), dateObj.getDate()+1))}>
                      Next Day →
                    </button>
                    <a href={RAILWAY_LINKS.irctcTrainSearch} target="_blank" rel="noopener noreferrer" className="rl-empty-btn rl-empty-btn-primary">
                      Search on IRCTC ↗
                    </a>
                  </div>
                </div>
              )}

              {/* Filtered empty */}
              {!loading && !error && trains.length > 0 && sorted.length === 0 && (
                <div className="rl-empty-state">
                  <span className="rl-empty-icon">🔍</span>
                  <h2 className="rl-empty-title">No Trains Match Your Filters</h2>
                  <p className="rl-empty-desc">
                    {filters.acOnly || filters.classFilters.size ? "Class filters show verified matches only. Other trains may offer this class on IRCTC." : "Try adjusting or clearing the active filters to see more results."}
                  </p>
                  <div className="rl-empty-actions">
                    <button type="button" className="rl-empty-btn rl-empty-btn-secondary" onClick={clearFilters}>Clear Filters</button>
                  </div>
                </div>
              )}

              {/* Train result cards */}
              {!loading && !error && sorted.map(train => (
                <TrainCard
                  key={train.trainNumber}
                  train={train}
                  srcStn={srcStn}
                  srcCity={srcCity}
                  destStn={destStn}
                  destCity={destCity}
                  dateObj={dateObj}
                  quota={quotaParam}
                  onViewRoute={() => setRouteFor(train)}
                  onLiveStatus={() => {
                    const params = new URLSearchParams({
                      trainNumber: train.trainNumber,
                      date: train.originatingDate,
                    });
                    router.push(`/railways/live-status?${params.toString()}`);
                  }}
                  onBook={cls => setBookingFor({ train, cls })}
                  onDateChange={changeDate}
                />
              ))}

              {/* Data source note */}
              {!loading && sorted.length > 0 && (
                <div className="rl-data-source-note">
                  {disclaimer || "Train listings are based on scheduled timetable information."}
                  {(filters.acOnly || filters.classFilters.size > 0 || (classCodeParam && classCodeParam !== "ALL")) && " Class filters show verified matches only. Results may be incomplete."}
                  {" "}Fares and seat availability must be verified on{" "}
                  <a href={RAILWAY_LINKS.irctcTrainSearch} target="_blank" rel="noopener noreferrer">IRCTC</a>.
                </div>
              )}
            </div>
          </div>
        )}

        {/* Invalid params message */}
        {!paramsValid && (
          <div className="rl-empty-state" style={{ marginTop:24 }}>
            <span className="rl-empty-icon">🚆</span>
            <h2 className="rl-empty-title">Select Your Journey</h2>
            <p className="rl-empty-desc">
              Please select a valid source and destination station to search for trains.
            </p>
            <div className="rl-empty-actions">
              <a href="/services?service=train" className="rl-empty-btn rl-empty-btn-primary">Go to Train Booking</a>
            </div>
          </div>
        )}
      </div>

      {/* ---- Mobile Filter Drawer ---- */}
      {showMobileFilters && (
        <div className="rl-mobile-drawer" onClick={e => e.target===e.currentTarget && setShowMobileFilters(false)}>
          <div className="rl-mobile-drawer-panel">
            <div className="rl-mobile-drawer-head">
              <span style={{ fontSize:16, fontWeight:800 }}>Filters</span>
              <button type="button" onClick={() => setShowMobileFilters(false)} style={{ border:"none", background:"none", fontSize:22, color:"#64748b", cursor:"pointer" }}>×</button>
            </div>
            <FiltersPanel filters={filters} onChange={setFilters} onClear={() => { clearFilters(); setShowMobileFilters(false); }} />
            <div style={{ padding:"16px 20px" }}>
              <button type="button" className="rl-modal-btn-primary" style={{ width:"100%" }} onClick={() => setShowMobileFilters(false)}>
                Show {sorted.length} {sorted.length===1?"Train":"Trains"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ---- Drawers & Modals ---- */}
      {routeFor && (
        <RouteDrawer
          train={routeFor}
          srcStn={srcStn}
          destStn={destStn}
          onClose={() => setRouteFor(null)}
        />
      )}

      {bookingFor && (
        <BookingModal
          train={bookingFor.train}
          srcStn={srcStn} srcCity={srcCity}
          destStn={destStn} destCity={destCity}
          date={dateParam || dateToYYYYMMDD(todayIST())}
          selectedClass={bookingFor.cls}
          quota={quotaParam}
          onClose={() => setBookingFor(null)}
        />
      )}
    </div>
  );
}
