"use client";

import { useEffect, useRef, useState } from "react";
import type { RailwayStation } from "@/lib/railways/railway-types";

const RECENT_KEY = "yatra-railway-recent-stations";

export function getRecentStations(): RailwayStation[] {
  if (typeof window === "undefined") return [];
  try {
    return JSON.parse(localStorage.getItem(RECENT_KEY) || "[]");
  } catch {
    return [];
  }
}

export function pushRecentStation(station: RailwayStation) {
  if (typeof window === "undefined") return;
  try {
    const list = getRecentStations().filter(
      (s) => !(s.code === station.code && s.name === station.name)
    );
    list.unshift(station);
    localStorage.setItem(RECENT_KEY, JSON.stringify(list.slice(0, 5)));
  } catch {
    /* ignore */
  }
}

interface StationAutocompleteProps {
  label: string;
  placeholder?: string;
  value: RailwayStation | null;
  excludeCode?: string | null;
  onSelect: (station: RailwayStation | null) => void;
  id?: string;
}

export default function StationAutocomplete({
  label,
  placeholder = "Search station name or code",
  value,
  excludeCode,
  onSelect,
  id,
}: StationAutocompleteProps) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<RailwayStation[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [highlight, setHighlight] = useState(-1);
  const [recent, setRecent] = useState<RailwayStation[]>([]);
  const boxRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setRecent(getRecentStations());
  }, []);

  useEffect(() => {
    function onDocClick(e: MouseEvent) {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    const q = query.trim();
    if (q.length < 2) {
      setResults([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    debounceRef.current = setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/railways/stations?q=${encodeURIComponent(q)}`,
          { cache: "no-store" }
        );
        const data = await res.json();
        let list: RailwayStation[] = data.stations || [];
        if (excludeCode) {
          list = list.filter((s) => s.code !== excludeCode);
        }
        setResults(list);
        setHighlight(-1);
      } catch {
        setResults([]);
      } finally {
        setLoading(false);
      }
    }, 300);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [query, excludeCode]);

  const choose = (station: RailwayStation) => {
    onSelect(station);
    setQuery("");
    setOpen(false);
    pushRecentStation(station);
    setRecent(getRecentStations());
  };

  const showRecent = open && query.trim().length < 2 && recent.length > 0;
  const showResults = open && query.trim().length >= 2;

  const onKeyDown = (e: React.KeyboardEvent) => {
    const items = showRecent ? recent : results;
    if (!open || items.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHighlight((h) => (h + 1) % items.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlight((h) => (h <= 0 ? items.length - 1 : h - 1));
    } else if (e.key === "Enter" && highlight >= 0) {
      e.preventDefault();
      choose(items[highlight]);
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  };

  return (
    <div className="rw-field" ref={boxRef}>
      <label className="rw-label" htmlFor={id}>
        {label}
      </label>
      {value ? (
        <div className="rw-station-selected">
          <div>
            <div className="rw-station-name">{value.name}</div>
            <div className="rw-station-meta">
              {value.city ? `${value.city}, ` : ""}
              {value.state ? `${value.state}` : value.code}
            </div>
          </div>
          <span className="rw-station-code">{value.code}</span>
          <button
            type="button"
            className="rw-station-clear"
            aria-label={`Clear ${label}`}
            onClick={() => {
              onSelect(null);
              setQuery("");
              inputRef.current?.focus();
            }}
          >
            ×
          </button>
        </div>
      ) : (
        <div className="rw-autocomplete">
          <input
            ref={inputRef}
            id={id}
            type="text"
            className="rw-input"
            placeholder={placeholder}
            value={query}
            autoComplete="off"
            onChange={(e) => {
              setQuery(e.target.value);
              setOpen(true);
            }}
            onFocus={() => setOpen(true)}
            onKeyDown={onKeyDown}
          />
          {loading && <span className="rw-spinner" aria-hidden="true" />}

          {(showRecent || showResults) && (
            <div className="rw-dropdown" role="listbox">
              {showRecent && (
                <>
                  <div className="rw-dropdown-head">Recent searches</div>
                  {recent.map((s, i) => (
                    <button
                      key={`r-${s.code}-${s.name}`}
                      type="button"
                      role="option"
                      aria-selected={highlight === i}
                      className={`rw-option ${highlight === i ? "rw-option-active" : ""}`}
                      onMouseEnter={() => setHighlight(i)}
                      onClick={() => choose(s)}
                    >
                      <span className="rw-option-icon">🚆</span>
                      <span className="rw-option-body">
                        <span className="rw-option-name">{s.name}</span>
                        <span className="rw-option-meta">
                          {[s.city, s.state].filter(Boolean).join(", ") || s.code}
                        </span>
                      </span>
                      <span className="rw-option-code">{s.code}</span>
                    </button>
                  ))}
                </>
              )}
              {showResults && (
                <>
                  <div className="rw-dropdown-head">Matching stations</div>
                  {results.length === 0 && !loading ? (
                    <div className="rw-option-empty">No stations found</div>
                  ) : (
                    results.map((s, i) => (
                      <button
                        key={`${s.code}-${s.name}-${i}`}
                        type="button"
                        role="option"
                        aria-selected={highlight === i}
                        className={`rw-option ${highlight === i ? "rw-option-active" : ""}`}
                        onMouseEnter={() => setHighlight(i)}
                        onClick={() => choose(s)}
                      >
                        <span className="rw-option-icon">🚉</span>
                        <span className="rw-option-body">
                          <span className="rw-option-name">{s.name}</span>
                          <span className="rw-option-meta">
                            {[s.city, s.state].filter(Boolean).join(", ") || s.code}
                          </span>
                        </span>
                        <span className="rw-option-code">{s.code}</span>
                      </button>
                    ))
                  )}
                </>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
