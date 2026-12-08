"use client";

/**
 * TrainTrackingSearch — Search form with train autocomplete and date picker
 */
import { useEffect, useRef, useState } from "react";
import "./tracking.css";

interface TrainSuggestion {
  trainNumber: string;
  trainName: string;
}

interface TrainTrackingSearchProps {
  trainNumber: string;
  date: string;
  onSearch: (trainNumber: string, date: string) => void;
  searching: boolean;
}

function todayIST(): Date {
  const now = new Date();
  const ist = new Date(now.toLocaleString("en-US", { timeZone: "Asia/Kolkata" }));
  return new Date(ist.getFullYear(), ist.getMonth(), ist.getDate());
}

function isoDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export default function TrainTrackingSearch({
  trainNumber,
  date,
  onSearch,
  searching,
}: TrainTrackingSearchProps) {
  const [query, setQuery] = useState(trainNumber);
  const [results, setResults] = useState<TrainSuggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [highlight, setHighlight] = useState(-1);
  const [selectedDate, setSelectedDate] = useState(date || isoDate(todayIST()));

  const boxRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Sync with props
  useEffect(() => {
    if (trainNumber) setQuery(trainNumber);
  }, [trainNumber]);
  useEffect(() => {
    if (date) setSelectedDate(date);
  }, [date]);

  useEffect(() => {
    function onDocClick(e: MouseEvent) {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  // Train autocomplete - search in MongoDB railway_trains
  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    const q = query.trim();
    if (q.length < 2) {
      setResults([]);
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    debounceRef.current = setTimeout(async () => {
      try {
        // API handles both train-number and train-name matching.
        const res = await fetch(`/api/railways/trains/search?q=${encodeURIComponent(q)}`, {
          cache: "no-store",
          signal: controller.signal,
        });
        const data = await res.json();
        const list: TrainSuggestion[] = (data.trains || []).map((t: any) => ({
          trainNumber: t.trainNumber || t.number,
          trainName: t.trainName || t.name || "",
        }));
        if (controller.signal.aborted) return;
        setResults(list.slice(0, 10));
        setHighlight(-1);
      } catch {
        if (!controller.signal.aborted) setResults([]);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 300);
    return () => {
      controller.abort();
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [query]);

  const choose = (suggestion: TrainSuggestion) => {
    setQuery(suggestion.trainNumber);
    setOpen(false);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!open || results.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHighlight((h) => (h + 1) % results.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlight((h) => (h <= 0 ? results.length - 1 : h - 1));
    } else if (e.key === "Enter" && highlight >= 0) {
      e.preventDefault();
      choose(results[highlight]);
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const num = query.trim().replace(/\D/g, "");
    if (!num || num.length < 4) return;
    onSearch(num, selectedDate);
  };

  return (
    <div
      className="tracking-search-form"
      style={{
        background: "#FFFFFF",
        borderRadius: 12,
        padding: "20px 24px",
        display: "flex",
        gap: 16,
        flexWrap: "wrap",
        alignItems: "flex-end",
      }}
    >
      {/* Train Name or Number */}
      <div style={{ flex: 1, minWidth: 280, position: "relative" }} ref={boxRef}>
        <label
          style={{
            display: "block",
            fontSize: 13,
            fontWeight: 600,
            color: "#142338",
            marginBottom: 8,
          }}
        >
          Train Name or Number
        </label>
        <div style={{ position: "relative" }}>
          <input
            ref={inputRef}
            type="text"
            placeholder="Train name or number (e.g., 12015 or Shatabdi)"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setOpen(true);
            }}
            onFocus={() => setOpen(true)}
            onKeyDown={onKeyDown}
            style={{
              width: "100%",
              height: 48,
              padding: "0 16px",
              fontSize: 14,
              color: "#142338",
              border: "1px solid #E1E7EF",
              borderRadius: 8,
              outline: "none",
            }}
          />
          {loading && (
            <span
              style={{
                position: "absolute",
                right: 16,
                top: "50%",
                transform: "translateY(-50%)",
                fontSize: 16,
              }}
            >
              ⏳
            </span>
          )}

          {/* Autocomplete Dropdown */}
          {open && results.length > 0 && (
            <div
              style={{
                position: "absolute",
                top: "100%",
                left: 0,
                right: 0,
                background: "#FFFFFF",
                border: "1px solid #E1E7EF",
                borderRadius: 8,
                marginTop: 4,
                maxHeight: 280,
                overflowY: "auto",
                zIndex: 10,
                boxShadow: "0 4px 12px rgba(0,0,0,0.1)",
              }}
            >
              {results.map((s, i) => (
                <button
                  key={s.trainNumber}
                  type="button"
                  style={{
                    width: "100%",
                    padding: "12px 16px",
                    textAlign: "left",
                    background: highlight === i ? "#F3F6FA" : "transparent",
                    border: "none",
                    cursor: "pointer",
                    fontSize: 14,
                    color: "#142338",
                  }}
                  onMouseEnter={() => setHighlight(i)}
                  onClick={() => choose(s)}
                >
                  <div style={{ fontWeight: 600 }}>{s.trainNumber}</div>
                  <div style={{ fontSize: 12, color: "#687B90" }}>{s.trainName}</div>
                </button>
              ))}
            </div>
          )}

          {/* No-results state */}
          {open && !loading && query.trim().length >= 2 && results.length === 0 && (
            <div
              style={{
                position: "absolute",
                top: "100%",
                left: 0,
                right: 0,
                background: "#FFFFFF",
                border: "1px solid #E1E7EF",
                borderRadius: 8,
                marginTop: 4,
                padding: "12px 16px",
                fontSize: 13,
                color: "#687B90",
                zIndex: 10,
                boxShadow: "0 4px 12px rgba(0,0,0,0.1)",
              }}
            >
              No trains found. Try a train number or a different name.
            </div>
          )}
        </div>
      </div>

      {/* Journey Date */}
      <div style={{ minWidth: 180 }}>
        <label
          style={{
            display: "block",
            fontSize: 13,
            fontWeight: 600,
            color: "#142338",
            marginBottom: 8,
          }}
        >
          Journey Start Date
        </label>
        <input
          type="date"
          value={selectedDate}
          onChange={(e) => setSelectedDate(e.target.value)}
          min={isoDate(todayIST())}
          style={{
            width: "100%",
            height: 48,
            padding: "0 16px",
            fontSize: 14,
            color: "#142338",
            border: "1px solid #E1E7EF",
            borderRadius: 8,
            outline: "none",
          }}
        />
      </div>

      {/* Track Train Button */}
      <button
        type="button"
        onClick={handleSubmit}
        disabled={searching}
        style={{
          minWidth: 170,
          height: 48,
          padding: "0 24px",
          fontSize: 14,
          fontWeight: 600,
          color: "#FFFFFF",
          background: searching ? "#687B90" : "#0769C9",
          border: "none",
          borderRadius: 8,
          cursor: searching ? "not-allowed" : "pointer",
        }}
      >
        {searching ? "Tracking..." : "Track Train →"}
      </button>
    </div>
  );
}
