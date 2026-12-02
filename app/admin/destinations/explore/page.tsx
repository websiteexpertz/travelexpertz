"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Coffee,
  Compass,
  Edit3,
  Eye,
  Globe,
  Landmark,
  Loader2,
  MapPin,
  Plus,
  Search,
  ShoppingBag,
  Trash2,
  X,
} from "lucide-react";
import type { ExperienceCategory } from "./components/ExperienceForm";

interface HierarchyCountry {
  id: string;
  name: string;
}

interface HierarchyState {
  id: string;
  name: string;
  countryName: string;
}

interface HierarchyCity {
  id: string;
  name: string;
  stateId: string;
  stateName: string;
  countryName: string;
}

interface ExperienceEntry {
  _id: string;
  destinationLevel: "state" | "city";
  countryName: string;
  stateId: string;
  stateName: string;
  cityId: string | null;
  cityName: string | null;
  category: ExperienceCategory;
  title: string;
  coverImage: string;
  galleryImages: string[];
  shortDescription: string;
  detailedDescription: string;
  address: string;
  googleMapsUrl: string;
  categoryDetails: Record<string, string>;
  displayOrder: number;
  isFeatured: boolean;
  status: "draft" | "published";
}

const BACK_NAV_MAP: Record<string, { label: string; href: string }> = {
  states: { label: "Back to States", href: "/admin/hotel-destinations" },
  cities: { label: "Back to Cities", href: "/admin/hotel-destinations" },
  "edit-state": { label: "Back to Edit State", href: "/admin/hotel-destinations" },
  "edit-city": { label: "Back to Edit City", href: "/admin/hotel-destinations" },
  "state-properties": { label: "Back to State Properties", href: "/admin/hotels" },
  "city-properties": { label: "Back to City Properties", href: "/admin/hotels" },
};

const CATEGORY_CARDS: Array<{
  id: ExperienceCategory;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
    { id: "things_to_do", label: "Things to Do", icon: Compass },
    {
      id: "cafes_restaurants",
      label: "Famous Cafés & Restaurants",
      icon: Coffee,
    },
    { id: "attractions", label: "Famous Attractions", icon: Landmark },
    { id: "shopping", label: "Shopping", icon: ShoppingBag },
  ];

function ExploreDestinationsContent() {
  const searchParams = useSearchParams();

  const [countries, setCountries] = useState<HierarchyCountry[]>([]);
  const [states, setStates] = useState<HierarchyState[]>([]);
  const [cities, setCities] = useState<HierarchyCity[]>([]);

  const [level, setLevel] = useState<"state" | "city">(
    searchParams.get("level") === "city" ? "city" : "state",
  );
  const [selectedCountry, setSelectedCountry] = useState<string>(
    searchParams.get("country") || "",
  );
  const [selectedStateId, setSelectedStateId] = useState<string>(
    searchParams.get("stateId") || "",
  );
  const [selectedCityId, setSelectedCityId] = useState<string>(
    searchParams.get("cityId") || "",
  );
  const [activeCategory, setActiveCategory] = useState<ExperienceCategory>(
    (searchParams.get("category") as ExperienceCategory) || "things_to_do",
  );

  const [searchText, setSearchText] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "published" | "draft">("all");

  const [counts, setCounts] = useState<Record<ExperienceCategory, number>>({
    things_to_do: 0,
    cafes_restaurants: 0,
    attractions: 0,
    shopping: 0,
  });
  const [entries, setEntries] = useState<ExperienceEntry[]>([]);
  const [loadingHierarchy, setLoadingHierarchy] = useState(true);
  const [loadingEntries, setLoadingEntries] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [previewEntry, setPreviewEntry] = useState<ExperienceEntry | null>(null);
  const [showAddCity, setShowAddCity] = useState(false);
  const [newCityName, setNewCityName] = useState("");
  const [addingCity, setAddingCity] = useState(false);
  const [addCityError, setAddCityError] = useState("");
  const [addCitySuccess, setAddCitySuccess] = useState("");
  const [invalidDestinationMsg, setInvalidDestinationMsg] = useState("");

  const rawFrom = searchParams.get("from") || "";
  const backNav = BACK_NAV_MAP[rawFrom] || null;

  // Load hierarchy once on mount and resolve canonical destination IDs
  useEffect(() => {
    let active = true;
    const loadHierarchy = async () => {
      setLoadingHierarchy(true);
      setInvalidDestinationMsg("");
      try {
        const res = await fetch(
          "/api/admin/destination-experiences?includeHierarchy=1",
          { credentials: "include", cache: "no-store" },
        );
        const data = await res.json();
        if (!active) return;
        if (!res.ok) {
          setErrorMsg(data.error || "Unable to load destinations.");
          return;
        }
        const h = data.hierarchy || { countries: [], states: [], cities: [] };
        const allCountries: HierarchyCountry[] = h.countries || [];
        const allStates: HierarchyState[] = h.states || [];
        const allCities: HierarchyCity[] = h.cities || [];

        setCountries(allCountries);
        setStates(allStates);
        setCities(allCities);

        const paramLevel = searchParams.get("level") === "city" ? "city" : "state";
        const paramCountry = searchParams.get("country") || "";
        const paramStateId = searchParams.get("stateId") || "";
        const paramCityId = searchParams.get("cityId") || "";
        const paramStateName = searchParams.get("stateName") || "";
        const paramCityName = searchParams.get("cityName") || "";

        if (paramLevel === "city" && (paramCityId || paramCityName)) {
          let matchedCity = paramCityId
            ? allCities.find((c) => c.id === paramCityId)
            : undefined;
          if (!matchedCity && paramCityName) {
            matchedCity = allCities.find(
              (c) =>
                c.name.toLowerCase() === paramCityName.toLowerCase() &&
                (!paramStateName ||
                  c.stateName.toLowerCase() === paramStateName.toLowerCase()),
            );
          }

          if (!matchedCity) {
            setLevel("city");
            setSelectedCountry(paramCountry || allCountries[0]?.name || "");
            setSelectedStateId("");
            setSelectedCityId("");
            setInvalidDestinationMsg(
              "The requested city was not found or may have been deleted. Please select a valid destination.",
            );
            return;
          }

          const parentState = allStates.find((s) => s.id === matchedCity.stateId);
          setLevel("city");
          setSelectedCountry(
            parentState?.countryName || matchedCity.countryName || paramCountry || allCountries[0]?.name || "",
          );
          setSelectedStateId(matchedCity.stateId);
          setSelectedCityId(matchedCity.id);
          return;
        }

        if (paramLevel === "state" && (paramStateId || paramStateName)) {
          let matchedState = paramStateId
            ? allStates.find((s) => s.id === paramStateId)
            : undefined;
          if (!matchedState && paramStateName) {
            matchedState = allStates.find(
              (s) =>
                s.name.toLowerCase() === paramStateName.toLowerCase() &&
                (!paramCountry ||
                  s.countryName.toLowerCase() === paramCountry.toLowerCase()),
            );
          }

          if (!matchedState) {
            setLevel("state");
            setSelectedCountry(paramCountry || allCountries[0]?.name || "");
            setSelectedStateId("");
            setSelectedCityId("");
            setInvalidDestinationMsg(
              "The requested state was not found or may have been deleted. Please select a valid destination.",
            );
            return;
          }

          setLevel("state");
          setSelectedCountry(matchedState.countryName || paramCountry || allCountries[0]?.name || "");
          setSelectedStateId(matchedState.id);
          setSelectedCityId("");
          return;
        }

        // Default sidebar / no explicit destination params
        const initialCountry = paramCountry || allCountries[0]?.name || "";
        setSelectedCountry(initialCountry);
        const matchingStates = allStates.filter(
          (s) =>
            !initialCountry ||
            s.countryName.toLowerCase() === initialCountry.toLowerCase(),
        );
        const resolvedStateId = matchingStates[0]?.id || "";
        setSelectedStateId(resolvedStateId);

        if (paramLevel === "city") {
          const matchingCities = allCities.filter((c) => c.stateId === resolvedStateId);
          setSelectedCityId(matchingCities[0]?.id || "");
        } else {
          setSelectedCityId("");
        }
      } catch {
        if (active) setErrorMsg("Failed to load destination hierarchy.");
      } finally {
        if (active) setLoadingHierarchy(false);
      }
    };
    loadHierarchy();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep browser URL synchronized with current destination & category selection
  useEffect(() => {
    if (loadingHierarchy || invalidDestinationMsg || typeof window === "undefined") {
      return;
    }
    const qs = new URLSearchParams();
    qs.set("level", level);
    if (selectedCountry) qs.set("country", selectedCountry);
    if (selectedStateId) qs.set("stateId", selectedStateId);
    if (level === "city" && selectedCityId) qs.set("cityId", selectedCityId);
    qs.set("category", activeCategory);
    if (rawFrom && BACK_NAV_MAP[rawFrom]) qs.set("from", rawFrom);
    window.history.replaceState(null, "", `/admin/destinations/explore?${qs.toString()}`);
  }, [
    loadingHierarchy,
    invalidDestinationMsg,
    level,
    selectedCountry,
    selectedStateId,
    selectedCityId,
    activeCategory,
    rawFrom,
  ]);

  const statesForCountry = useMemo(
    () =>
      states.filter(
        (s) =>
          !selectedCountry ||
          s.countryName.toLowerCase() === selectedCountry.toLowerCase(),
      ),
    [states, selectedCountry],
  );

  const citiesForState = useMemo(
    () => cities.filter((c) => c.stateId === selectedStateId),
    [cities, selectedStateId],
  );

  const selectedStateObj = useMemo(
    () => states.find((s) => s.id === selectedStateId) || null,
    [states, selectedStateId],
  );

  const selectedCityObj = useMemo(
    () => cities.find((c) => c.id === selectedCityId && c.stateId === selectedStateId) || null,
    [cities, selectedCityId, selectedStateId],
  );

  const hasValidDestination =
    level === "state"
      ? Boolean(selectedCountry && selectedStateObj)
      : Boolean(selectedCountry && selectedStateObj && selectedCityObj);

  const fetchEntries = useCallback(async () => {
    if (!hasValidDestination) {
      setEntries([]);
      setCounts({
        things_to_do: 0,
        cafes_restaurants: 0,
        attractions: 0,
        shopping: 0,
      });
      return;
    }

    setLoadingEntries(true);
    setErrorMsg("");
    try {
      const qs = new URLSearchParams({
        destinationLevel: level,
        stateId: selectedStateId,
        ...(level === "city" && selectedCityId ? { cityId: selectedCityId } : {}),
        category: activeCategory,
        status: statusFilter,
        ...(searchText.trim() ? { search: searchText.trim() } : {}),
      });
      const res = await fetch(`/api/admin/destination-experiences?${qs.toString()}`, {
        credentials: "include",
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Unable to load entries.");
        return;
      }
      if (data.counts) setCounts(data.counts);
      setEntries(Array.isArray(data.entries) ? data.entries : []);
    } catch {
      setErrorMsg("Network error while loading destination content.");
    } finally {
      setLoadingEntries(false);
    }
  }, [
    hasValidDestination,
    level,
    selectedStateId,
    selectedCityId,
    activeCategory,
    statusFilter,
    searchText,
  ]);

  useEffect(() => {
    if (!loadingHierarchy) {
      fetchEntries();
    }
  }, [loadingHierarchy, fetchEntries]);

  const handleCountryChange = (nextCountry: string) => {
    setInvalidDestinationMsg("");
    setSelectedCountry(nextCountry);
    const nextStates = states.filter(
      (s) => s.countryName.toLowerCase() === nextCountry.toLowerCase(),
    );
    const nextStateId = nextStates[0]?.id || "";
    setSelectedStateId(nextStateId);
    const nextCities = cities.filter((c) => c.stateId === nextStateId);
    setSelectedCityId(nextCities[0]?.id || "");
  };

  const handleStateChange = (nextStateId: string) => {
    setInvalidDestinationMsg("");
    setSelectedStateId(nextStateId);
    const nextCities = cities.filter((c) => c.stateId === nextStateId);
    setSelectedCityId(nextCities[0]?.id || "");
    setAddCityError("");
    setAddCitySuccess("");
  };

  const handleAddCity = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = newCityName.trim();
    if (!selectedStateObj) {
      setAddCityError("Select a state first.");
      return;
    }
    if (!trimmedName) {
      setAddCityError("Please enter a city name.");
      return;
    }

    setAddingCity(true);
    setAddCityError("");
    setAddCitySuccess("");
    try {
      const res = await fetch("/api/admin/cities", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          cityName: trimmedName,
          stateName: selectedStateObj.name,
          countryName: selectedCountry || selectedStateObj.countryName || "India",
          active: true,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setAddCityError(data.error || "Failed to add city.");
        return;
      }

      const hRes = await fetch(
        "/api/admin/destination-experiences?includeHierarchy=1",
        { credentials: "include", cache: "no-store" },
      );
      const hData = await hRes.json().catch(() => ({}));
      if (hRes.ok && hData.hierarchy) {
        const h = hData.hierarchy;
        setCountries(h.countries || []);
        setStates(h.states || []);
        setCities(h.cities || []);

        const createdId = data.city?._id ? String(data.city._id) : "";
        const matchedCity = (h.cities || []).find(
          (c: HierarchyCity) =>
            (createdId && c.id === createdId) ||
            (c.stateId === selectedStateId &&
              c.name.toLowerCase() === trimmedName.toLowerCase()),
        );
        if (matchedCity) {
          setSelectedCityId(matchedCity.id);
        }
      }

      setNewCityName("");
      setShowAddCity(false);
      setAddCitySuccess(`Added "${trimmedName}" to ${selectedStateObj.name}.`);
    } catch {
      setAddCityError("Network error while adding city.");
    } finally {
      setAddingCity(false);
    }
  };

  const handleTogglePublish = async (entry: ExperienceEntry) => {
    const action = entry.status === "published" ? "unpublish" : "publish";
    setBusyId(entry._id);
    setErrorMsg("");
    try {
      const res = await fetch(`/api/admin/destination-experiences/${entry._id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ action }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMsg(data.error || `Failed to ${action} entry.`);
        return;
      }
      await fetchEntries();
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (entry: ExperienceEntry) => {
    if (
      !confirm(
        `Delete "${entry.title}"?${entry.status === "published"
          ? " This entry is currently published and will be removed from the live website."
          : ""
        }`,
      )
    ) {
      return;
    }
    setBusyId(entry._id);
    setErrorMsg("");
    try {
      const res = await fetch(`/api/admin/destination-experiences/${entry._id}`, {
        method: "DELETE",
        credentials: "include",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMsg(data.error || "Failed to delete entry.");
        return;
      }
      await fetchEntries();
    } finally {
      setBusyId(null);
    }
  };

  const activeCategoryMeta =
    CATEGORY_CARDS.find((c) => c.id === activeCategory) || CATEGORY_CARDS[0];

  const createHref = hasValidDestination
    ? `/admin/destinations/explore/create?level=${level}&country=${encodeURIComponent(
      selectedCountry,
    )}&stateId=${encodeURIComponent(selectedStateId)}${level === "city" && selectedCityId
      ? `&cityId=${encodeURIComponent(selectedCityId)}`
      : ""
    }&category=${encodeURIComponent(activeCategory)}`
    : "#";

  return (
    <div className="space-y-6">
      {/* Contextual Back Navigation */}
      {backNav && (
        <div>
          <Link
            href={backNav.href}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0066CC] hover:text-[#0052A3] no-underline"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{backNav.label}</span>
          </Link>
        </div>
      )}

      {/* Main Heading */}
      <div>
        <h2 style={{ margin: 0, fontSize: "26px", fontWeight: 700, color: "#0F172A" }}>
          Explore Destinations Management
        </h2>
        <p style={{ margin: "4px 0 0", fontSize: "14px", color: "#475569" }}>
          Manage destination experiences, attractions, restaurants and shopping recommendations.
        </p>
      </div>

      {/* Invalid Destination Error Banner */}
      {invalidDestinationMsg && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-sm text-red-700">
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
            <span>{invalidDestinationMsg}</span>
          </div>
          {backNav && (
            <Link
              href={backNav.href}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-red-200 text-xs font-semibold text-red-700 hover:bg-red-100 no-underline"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{backNav.label}</span>
            </Link>
          )}
        </div>
      )}

      {/* Select Destination Card */}
      <div className="bg-white rounded-[14px] border border-[#E2E8F0] p-5 sm:p-6 space-y-5 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 style={{ margin: 0, fontSize: "17px", fontWeight: 700, color: "#0F172A" }}>
            Select Destination
          </h3>
        </div>

        <div className="space-y-2">
          <span className="block text-xs font-semibold text-[#475569]">
            Manage content for
          </span>
          <div className="flex flex-wrap gap-5">
            <label className="inline-flex items-center gap-2 cursor-pointer text-sm font-semibold text-[#0F172A]">
              <input
                type="radio"
                name="destLevel"
                checked={level === "state"}
                onChange={() => setLevel("state")}
                className="accent-[#0066CC] w-4 h-4"
              />
              <span>State / Region</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer text-sm font-semibold text-[#0F172A]">
              <input
                type="radio"
                name="destLevel"
                checked={level === "city"}
                onChange={() => setLevel("city")}
                className="accent-[#0066CC] w-4 h-4"
              />
              <span>City</span>
            </label>
          </div>
        </div>

        <div
          className={`grid grid-cols-1 ${level === "city" ? "sm:grid-cols-3" : "sm:grid-cols-2"
            } gap-4`}
        >
          <div>
            <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">
              Country
            </label>
            <select
              value={selectedCountry}
              onChange={(e) => handleCountryChange(e.target.value)}
              disabled={loadingHierarchy}
              className="w-full h-[44px] px-3.5 rounded-[8px] border border-[#CBD5E1] text-sm text-[#0F172A] bg-white focus:outline-none focus:border-[#0066CC]"
            >
              {countries.length === 0 && <option value="">No countries found</option>}
              {countries.map((c) => (
                <option key={c.id} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">
              State / Region
            </label>
            <select
              value={selectedStateId}
              onChange={(e) => handleStateChange(e.target.value)}
              disabled={loadingHierarchy || statesForCountry.length === 0}
              className="w-full h-[44px] px-3.5 rounded-[8px] border border-[#CBD5E1] text-sm text-[#0F172A] bg-white focus:outline-none focus:border-[#0066CC]"
            >
              {statesForCountry.length === 0 && (
                <option value="">No states found</option>
              )}
              {statesForCountry.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          {level === "city" && (
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-semibold text-[#0F172A]">
                  City
                </label>
                {selectedStateObj && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowAddCity((prev) => !prev);
                      setAddCityError("");
                      setAddCitySuccess("");
                    }}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#0066CC] hover:text-[#0052A3] cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{showAddCity ? "Close" : "Add City"}</span>
                  </button>
                )}
              </div>
              <select
                value={selectedCityId}
                onChange={(e) => setSelectedCityId(e.target.value)}
                disabled={loadingHierarchy || citiesForState.length === 0}
                className="w-full h-[44px] px-3.5 rounded-[8px] border border-[#CBD5E1] text-sm text-[#0F172A] bg-white focus:outline-none focus:border-[#0066CC]"
              >
                {citiesForState.length === 0 && (
                  <option value="">No cities in this state</option>
                )}
                {citiesForState.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* Inline Add City Bar */}
        {level === "city" && showAddCity && selectedStateObj && (
          <form
            onSubmit={handleAddCity}
            className="p-4 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-semibold text-[#0F172A]">
                Add New City under{" "}
                <span className="text-[#0066CC]">
                  {selectedCountry} / {selectedStateObj.name}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowAddCity(false);
                  setAddCityError("");
                }}
                className="text-xs text-[#64748B] hover:text-[#0F172A] cursor-pointer"
              >
                Cancel
              </button>
            </div>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                value={newCityName}
                onChange={(e) => setNewCityName(e.target.value)}
                placeholder="Enter city name..."
                disabled={addingCity}
                autoFocus
                className="flex-1 h-[42px] px-3.5 rounded-[8px] border border-[#CBD5E1] text-sm text-[#0F172A] bg-white focus:outline-none focus:border-[#0066CC]"
              />
              <button
                type="submit"
                disabled={addingCity || !newCityName.trim()}
                className="inline-flex items-center justify-center gap-1.5 h-[42px] px-4 rounded-[8px] bg-[#0066CC] hover:bg-[#0052A3] disabled:opacity-50 text-white text-sm font-semibold cursor-pointer transition-colors"
              >
                {addingCity ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Adding...</span>
                  </>
                ) : (
                  <>
                    <Plus className="w-4 h-4" />
                    <span>Save City</span>
                  </>
                )}
              </button>
            </div>
            {addCityError && (
              <div className="flex items-center gap-1.5 text-xs text-red-600">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{addCityError}</span>
              </div>
            )}
          </form>
        )}

        {addCitySuccess && (
          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-700 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{addCitySuccess}</span>
            </div>
            <button
              type="button"
              onClick={() => setAddCitySuccess("")}
              className="text-emerald-700 hover:text-emerald-900 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Managing Context Banner */}
        {hasValidDestination ? (
          <div className="p-3.5 rounded-xl bg-[#EFF6FF] border border-blue-200 flex items-center gap-3">
            <MapPin className="w-5 h-5 text-[#0066CC] shrink-0" />
            <div>
              <div className="text-sm font-bold text-[#0066CC]">
                Managing:{" "}
                {level === "city" ? selectedCityObj?.name : selectedStateObj?.name}
              </div>
              <div className="text-xs text-[#475569]">
                {selectedCountry} / {selectedStateObj?.name}
                {level === "city" && selectedCityObj ? ` / ${selectedCityObj.name}` : ""}{" "}
                · {level === "city" ? "City-level content" : "State-level content"}
              </div>
            </div>
          </div>
        ) : (
          <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
            Select a valid {level === "city" ? "country, state, and city" : "country and state"} to manage Explore Destinations content.
          </div>
        )}
      </div>

      {/* 4 Category Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {CATEGORY_CARDS.map((card) => {
          const Icon = card.icon;
          const selected = activeCategory === card.id;
          return (
            <button
              key={card.id}
              type="button"
              onClick={() => setActiveCategory(card.id)}
              style={{
                backgroundColor: selected ? "#EFF6FF" : "#FFFFFF",
                border: selected ? "2px solid #0066CC" : "1px solid #E2E8F0",
                borderRadius: "14px",
              }}
              className="p-4 sm:p-5 text-left flex flex-col justify-between gap-3 cursor-pointer transition-all shadow-2xs"
            >
              <div className="flex items-center gap-2.5">
                <Icon
                  className={`w-5 h-5 shrink-0 ${selected ? "text-[#0066CC]" : "text-[#64748B]"
                    }`}
                />
                <span
                  className="text-2xl font-extrabold"
                  style={{ color: selected ? "#0066CC" : "#0F172A" }}
                >
                  {counts[card.id] ?? 0}
                </span>
              </div>
              <span
                className="text-sm font-semibold"
                style={{ color: selected ? "#0066CC" : "#334155" }}
              >
                {card.label}
              </span>
            </button>
          );
        })}
      </div>

      {errorMsg && (
        <div className="flex items-center justify-between gap-3 p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-[#DC2626]">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={fetchEntries}
            className="text-xs font-semibold underline"
          >
            Retry
          </button>
        </div>
      )}

      {/* Content Management Table */}
      <div className="bg-white rounded-[14px] border border-[#E2E8F0] shadow-2xs overflow-hidden">
        <div className="p-5 sm:px-6 border-b border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 style={{ margin: 0, fontSize: "18px", fontWeight: 700, color: "#0F172A" }}>
              {activeCategoryMeta.label}
            </h3>
            <p style={{ margin: "2px 0 0", fontSize: "12.5px", color: "#64748B" }}>
              {hasValidDestination
                ? `${level === "city" ? selectedCityObj?.name : selectedStateObj?.name
                } · ${level === "city" ? "City-level content" : "State-level content"}`
                : "Select a destination above"}
            </p>
          </div>

          {hasValidDestination && (
            <Link
              href={createHref}
              style={{ textDecoration: "none" }}
              className="inline-flex items-center justify-center gap-2 px-4 h-[40px] rounded-[10px] bg-[#0066CC] hover:bg-blue-700 text-white text-sm font-semibold shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Add New</span>
            </Link>
          )}
        </div>

        {/* Search & Status Filters */}
        <div className="p-4 sm:px-6 border-b border-[#E2E8F0] flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Search existing entries..."
              className="w-full h-[42px] pl-10 pr-4 rounded-[8px] border border-[#CBD5E1] text-sm text-[#0F172A] focus:outline-none focus:border-[#0066CC]"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as any)}
            className="h-[42px] px-3.5 rounded-[8px] border border-[#CBD5E1] text-sm font-medium text-[#0F172A] bg-white"
          >
            <option value="all">All Statuses</option>
            <option value="published">Published</option>
            <option value="draft">Draft</option>
          </select>
        </div>

        {/* Table Body */}
        {loadingEntries ? (
          <div className="py-12 text-center text-sm text-[#475569] flex flex-col items-center gap-2">
            <Loader2 className="w-6 h-6 animate-spin text-[#0066CC]" />
            <span>Loading entries...</span>
          </div>
        ) : !hasValidDestination ? (
          <div className="py-12 text-center text-sm text-[#64748B]">
            Select a valid destination above to view or create content.
          </div>
        ) : entries.length === 0 ? (
          <div className="py-12 px-4 text-center space-y-3">
            <p className="text-base font-bold text-[#0F172A] m-0">
              No content added yet
            </p>
            <p className="text-sm text-[#64748B] m-0">
              Add {activeCategoryMeta.label} for{" "}
              {level === "city" ? selectedCityObj?.name : selectedStateObj?.name}.
            </p>
            <Link
              href={createHref}
              style={{ textDecoration: "none" }}
              className="inline-flex items-center gap-2 px-4 h-[40px] rounded-[10px] bg-[#0066CC] hover:bg-blue-700 text-white text-sm font-semibold"
            >
              <Plus className="w-4 h-4" />
              <span>Add New</span>
            </Link>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr>
                  <th className="px-6 py-3">Title</th>
                  <th className="px-6 py-3">Status</th>
                  <th className="px-6 py-3">Order</th>
                  <th className="px-6 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {entries.map((entry) => {
                  const busy = busyId === entry._id;
                  return (
                    <tr key={entry._id} className="hover:bg-[#F8FAFC] transition-colors">
                      <td className="px-6 py-3.5">
                        <div className="flex items-center gap-3.5">
                          <div className="w-12 h-10 rounded-lg bg-slate-100 border border-[#E2E8F0] overflow-hidden shrink-0 flex items-center justify-center">
                            {entry.coverImage ? (
                              /* eslint-disable-next-line @next/next/no-img-element */
                              <img
                                src={entry.coverImage}
                                alt={entry.title}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <Globe className="w-4 h-4 text-slate-400" />
                            )}
                          </div>
                          <div>
                            <div className="font-semibold text-[#0F172A]">
                              {entry.title}
                              {entry.isFeatured && (
                                <span className="ml-2 text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-blue-50 text-[#0066CC]">
                                  Featured
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-[#64748B]">
                              {entry.destinationLevel === "city"
                                ? entry.cityName
                                : entry.stateName}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-3.5">
                        <span
                          style={{
                            padding: "3px 10px",
                            borderRadius: "9999px",
                            fontSize: "12px",
                            fontWeight: 700,
                            backgroundColor:
                              entry.status === "published" ? "#DCFCE7" : "#FEF3C7",
                            color:
                              entry.status === "published" ? "#15803D" : "#B45309",
                          }}
                        >
                          {entry.status === "published" ? "Published" : "Draft"}
                        </span>
                      </td>
                      <td className="px-6 py-3.5 font-medium text-[#334155]">
                        {entry.displayOrder}
                      </td>
                      <td className="px-6 py-3.5">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setPreviewEntry(entry)}
                            title="Preview"
                            className="p-2 rounded-lg border border-[#E2E8F0] text-[#475569] hover:bg-slate-50 hover:text-[#0F172A]"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <Link
                            href={`/admin/destinations/explore/${entry._id}/edit`}
                            title="Edit"
                            className="p-2 rounded-lg border border-[#E2E8F0] text-[#475569] hover:bg-slate-50 hover:text-[#0066CC]"
                          >
                            <Edit3 className="w-4 h-4" />
                          </Link>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleTogglePublish(entry)}
                            className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border disabled:opacity-50 ${entry.status === "published"
                                ? "border-amber-200 text-[#D97706] bg-amber-50 hover:bg-amber-100"
                                : "border-emerald-200 text-[#15803D] bg-emerald-50 hover:bg-emerald-100"
                              }`}
                          >
                            {entry.status === "published" ? "Unpublish" : "Publish"}
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleDelete(entry)}
                            title="Delete"
                            className="p-2 rounded-lg border border-red-200 text-[#DC2626] hover:bg-red-50 disabled:opacity-50"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Administrative Preview Modal */}
      {previewEntry && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xl w-full max-w-xl max-h-[85vh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-[#E2E8F0] flex items-center justify-between">
              <h3 style={{ margin: 0, fontSize: "18px", fontWeight: 700, color: "#0F172A" }}>
                {previewEntry.title}
              </h3>
              <button
                type="button"
                onClick={() => setPreviewEntry(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 space-y-4">
              {previewEntry.coverImage && (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={previewEntry.coverImage}
                  alt={previewEntry.title}
                  className="w-full h-56 object-cover rounded-xl border border-[#E2E8F0]"
                />
              )}
              <div className="flex flex-wrap gap-2 text-xs">
                <span className="px-2.5 py-1 rounded-full bg-blue-50 text-[#0066CC] font-semibold">
                  {previewEntry.destinationLevel === "city"
                    ? `${previewEntry.cityName}, ${previewEntry.stateName}`
                    : previewEntry.stateName}
                </span>
                <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 font-semibold">
                  {previewEntry.status === "published" ? "Published" : "Draft"}
                </span>
              </div>
              <p className="text-sm font-medium text-[#0F172A] m-0">
                {previewEntry.shortDescription}
              </p>
              {previewEntry.detailedDescription && (
                <p className="text-sm text-[#475569] m-0 whitespace-pre-line">
                  {previewEntry.detailedDescription}
                </p>
              )}
              {previewEntry.address && (
                <p className="text-xs text-[#475569] m-0">
                  <strong>Location:</strong> {previewEntry.address}
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function ExploreDestinationsAdminPage() {
  return (
    <Suspense
      fallback={
        <div className="py-12 text-center text-sm text-[#64748B]">
          Loading Explore Destinations Management...
        </div>
      }
    >
      <ExploreDestinationsContent />
    </Suspense>
  );
}
