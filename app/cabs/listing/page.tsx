"use client";

import { useState, useEffect, useMemo } from "react";
import { useRouter } from "next/navigation";
import {
  Car,
  MapPin,
  CalendarDays,
  Clock,
  ArrowLeftRight,
  Search,
  SlidersHorizontal,
  ChevronDown,
  Users,
  Briefcase,
  X,
  Fuel,
  Star,
  Info,
} from "lucide-react";
import Header from "../../components/Header";
import LocationDropdown from "../../components/LocationDropdown";

type TripType = "one-way" | "round-trip" | "airport-transfer" | "hourly-rental";

interface Cab {
  _id: string;
  model: string;
  category: string;
  imageUrl: string;
  fuelType: string;
  seats: number;
  luggageCapacity: number;
  baseFare: number;
  perKmRate: number;
  driverAllowance: number;
  taxPercent: number;
  isAvailable: boolean;
  rating?: number;
}

interface RouteDetails {
  distanceKm: number;
  durationMinutes: number;
}

interface SearchForm {
  tripType: TripType;
  pickupLocation: string;
  dropoffLocation: string;
  pickupDate: string;
  pickupTime: string;
  returnDate: string;
  returnTime: string;
  rentalPackage: string;
}

const TRIP_LABELS: Record<TripType, string> = {
  "one-way": "Outstation One-Way",
  "round-trip": "Outstation Round Trip",
  "airport-transfer": "Airport Transfer",
  "hourly-rental": "Hourly Rental",
};

// Representative category imagery (same fleet photos used on the homepage)
const CATEGORY_IMAGE: Record<string, string> = {
  Hatchback: "/api/files/6ae4e19cfecd2521700c0497",
  Sedan: "/api/files/6ae4e0f5fecd2521700c048f",
  SUV: "/api/files/6ae4e08efecd2521700c048c",
  MUV: "/api/files/6ae4e138fecd2521700c0492",
};

// Approximate distances for routes we can verify from configured data.
// Used only when the routing API is unavailable; unknown routes show no distance.
const KNOWN_ROUTES: Record<string, { distanceKm: number; durationMinutes: number }> = {
  "mumbai-pune": { distanceKm: 150, durationMinutes: 180 },
  "mumbai-nashik": { distanceKm: 165, durationMinutes: 210 },
  "pune-lonavala": { distanceKm: 65, durationMinutes: 90 },
  "mumbai-shirdi": { distanceKm: 240, durationMinutes: 300 },
  "delhi-jaipur": { distanceKm: 280, durationMinutes: 360 },
  "delhi-agra": { distanceKm: 210, durationMinutes: 270 },
  "delhi-dehradun": { distanceKm: 248, durationMinutes: 330 },
  "dehradun-mussoorie": { distanceKm: 35, durationMinutes: 60 },
  "haridwar-rishikesh": { distanceKm: 25, durationMinutes: 45 },
  "bengaluru-mysuru": { distanceKm: 145, durationMinutes: 180 },
};

function formatTime(value: string) {
  if (!value) return "";
  const [hours, minutes] = value.split(":").map(Number);
  const suffix = hours >= 12 ? "PM" : "AM";
  return `${String(hours % 12 || 12).padStart(2, "0")}:${String(minutes).padStart(2, "0")} ${suffix}`;
}

function formatDisplayDate(value: string) {
  if (!value) return "";
  const [y, m, d] = value.split("-").map(Number);
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${d} ${months[(m || 1) - 1]} ${y}`;
}

function formatDuration(minutes: number) {
  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;
  return [
    hours ? `${hours} hr${hours === 1 ? "" : "s"}` : "",
    remainingMinutes ? `${remainingMinutes} min` : "",
  ]
    .filter(Boolean)
    .join(" ");
}

const money = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

function quoteFor(cab: Cab, distanceKm: number, tripType: TripType) {
  const billedDistance = distanceKm * (tripType === "round-trip" ? 2 : 1);
  const subtotal = Math.round(
    cab.baseFare + billedDistance * cab.perKmRate + cab.driverAllowance
  );
  const tax = Math.round((subtotal * cab.taxPercent) / 100);
  return { billedDistance, subtotal, tax, total: subtotal + tax };
}

function displayModel(model: string) {
  if (!model) return model;
  return model.charAt(0).toUpperCase() + model.slice(1);
}

const navyField =
  "h-12 w-full rounded-lg bg-white border border-[#D5DDE7] flex items-center gap-2.5 px-3 transition-colors focus-within:border-[#005FCC] focus-within:ring-2 focus-within:ring-[#005FCC]/20";
const navyLabel = "block text-[11px] font-semibold uppercase tracking-wide text-white/70 mb-1.5";
const navyIcon = "w-4 h-4 shrink-0 text-[#005FCC]";

function FilterGroup({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="pb-4 border-b border-[#E2E8F0] last:border-b-0">
      <h4 className="text-sm font-semibold text-[#101828] mb-2.5">{title}</h4>
      <div className="space-y-1">{children}</div>
    </div>
  );
}

function FilterOption({
  checked,
  onChange,
  label,
  count,
  type = "checkbox",
  name,
}: {
  checked: boolean;
  onChange: () => void;
  label: string;
  count?: number;
  type?: "checkbox" | "radio";
  name?: string;
}) {
  return (
    <label className="flex items-center gap-2.5 h-8 text-[13px] text-[#334155] cursor-pointer hover:text-[#101828] select-none">
      <input
        type={type}
        name={name}
        checked={checked}
        onChange={onChange}
        className="w-4 h-4 shrink-0 accent-[#005FCC] cursor-pointer"
      />
      <span className="flex-1 truncate">{label}</span>
      {typeof count === "number" && (
        <span className="text-xs text-[#94A3B8]">({count})</span>
      )}
    </label>
  );
}

function CabListingPageContent() {
  const router = useRouter();
  const [cabs, setCabs] = useState<Cab[]>([]);
  const [route, setRoute] = useState<RouteDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [form, setForm] = useState<SearchForm>({
    tripType: "one-way",
    pickupLocation: "",
    dropoffLocation: "",
    pickupDate: "",
    pickupTime: "",
    returnDate: "",
    returnTime: "",
    rentalPackage: "8 Hours",
  });

  // Filter state
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [categoryFilters, setCategoryFilters] = useState<string[]>([]);
  const [fuelFilters, setFuelFilters] = useState<string[]>([]);
  const [seatFilter, setSeatFilter] = useState("all");
  const [inclFilters, setInclFilters] = useState<string[]>([]);
  const [minFare, setMinFare] = useState("");
  const [maxFare, setMaxFare] = useState("");
  const [sortBy, setSortBy] = useState("price");

  // Read URL params and load cabs on mount
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setForm({
      tripType: (params.get("tripType") as TripType) || "one-way",
      pickupLocation: params.get("from") || "",
      dropoffLocation: params.get("to") || "",
      pickupDate: params.get("pickupDate") || "",
      pickupTime: params.get("pickupTime") || "",
      returnDate: params.get("returnDate") || "",
      returnTime: params.get("returnTime") || "",
      rentalPackage: params.get("rentalPackage") || "8 Hours",
    });
    loadCabs({
      tripType: (params.get("tripType") as TripType) || "one-way",
      pickupLocation: params.get("from") || "",
      dropoffLocation: params.get("to") || "",
      pickupDate: params.get("pickupDate") || "",
      pickupTime: params.get("pickupTime") || "",
      returnDate: params.get("returnDate") || "",
      returnTime: params.get("returnTime") || "",
      rentalPackage: params.get("rentalPackage") || "8 Hours",
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadCabs = async (formData?: SearchForm) => {
    const currentForm = formData || form;
    setLoading(true);
    setError("");

    try {
      let cabsData: Cab[] = [];
      try {
        const cabsResponse = await fetch("/api/cabs");
        if (cabsResponse.ok) {
          cabsData = await cabsResponse.json();
          setCabs(cabsData);
        }
      } catch (cabErr) {
        console.warn("Failed to load cabs:", cabErr);
      }

      let routeData: RouteDetails | null = null;
      try {
        const routeResponse = await fetch("/api/cab-route", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            pickupLocation: currentForm.pickupLocation,
            dropoffLocation: currentForm.dropoffLocation,
          }),
        });

        if (routeResponse.ok) {
          routeData = await routeResponse.json();
          setRoute(routeData);
        }
      } catch (routeErr) {
        console.warn("Route calculation failed, using fallback:", routeErr);
      }

      if (!routeData) {
        const routeKey = `${currentForm.pickupLocation.toLowerCase()}-${currentForm.dropoffLocation.toLowerCase()}`;
        const fallback = KNOWN_ROUTES[routeKey] || null;
        setRoute(fallback);
      }
    } catch (err) {
      console.error("Error loading cabs:", err);
      setError(err instanceof Error ? err.message : "Could not load cab options");
    } finally {
      setLoading(false);
    }
  };

  const handleSearch = () => {
    loadCabs();
  };

  const swapLocations = () => {
    setForm((current) => ({
      ...current,
      pickupLocation: current.dropoffLocation,
      dropoffLocation: current.pickupLocation,
    }));
  };

  const buildParams = (extra?: Record<string, string>) => {
    const params = new URLSearchParams();
    params.set("tripType", form.tripType);
    params.set("from", form.pickupLocation);
    params.set("to", form.dropoffLocation);
    params.set("pickupDate", form.pickupDate);
    params.set("pickupTime", form.pickupTime);
    if (form.tripType === "round-trip") {
      params.set("returnDate", form.returnDate);
      params.set("returnTime", form.returnTime);
    }
    if (form.tripType === "hourly-rental") {
      params.set("rentalPackage", form.rentalPackage);
    }
    if (extra) Object.entries(extra).forEach(([k, v]) => params.set(k, v));
    return params;
  };

  const handleSelectCab = (cab: Cab) => {
    router.push(`/cabs/review?${buildParams({ cabId: cab._id }).toString()}`);
  };

  const availableCabs = useMemo(() => {
    const filtered = cabs.filter((cab) => cab.isAvailable !== false);
    return filtered.length > 0 ? filtered : cabs;
  }, [cabs]);

  const quoteMap = useMemo(() => {
    const map = new Map<string, ReturnType<typeof quoteFor>>();
    if (route) {
      availableCabs.forEach((cab) => {
        map.set(cab._id, quoteFor(cab, route.distanceKm, form.tripType));
      });
    }
    return map;
  }, [availableCabs, route, form.tripType]);

  const fareBounds = useMemo(() => {
    const totals = [...quoteMap.values()].map((q) => q.total);
    if (!totals.length) return { min: 0, max: 0 };
    return { min: Math.min(...totals), max: Math.max(...totals) };
  }, [quoteMap]);

  const categories = useMemo(
    () => [...new Set(availableCabs.map((cab) => cab.category))].sort(),
    [availableCabs]
  );

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    availableCabs.forEach((cab) => {
      counts[cab.category] = (counts[cab.category] || 0) + 1;
    });
    return counts;
  }, [availableCabs]);

  const fuels = useMemo(
    () => [...new Set(availableCabs.map((cab) => cab.fuelType))].sort(),
    [availableCabs]
  );

  const fuelCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    availableCabs.forEach((cab) => {
      counts[cab.fuelType] = (counts[cab.fuelType] || 0) + 1;
    });
    return counts;
  }, [availableCabs]);

  const seatOptions = [
    { value: "all", label: "Any" },
    { value: "upto4", label: "Up to 4 passengers" },
    { value: "5-6", label: "5 - 6 passengers" },
    { value: "7plus", label: "7+ passengers" },
  ];

  const seatMatches = (seats: number) => {
    if (seatFilter === "upto4") return seats <= 4;
    if (seatFilter === "5-6") return seats >= 5 && seats <= 6;
    if (seatFilter === "7plus") return seats >= 7;
    return true;
  };

  const inclusionOptions = [
    { value: "fuel", label: "Fuel included" },
    { value: "driver", label: "Driver allowance included" },
    { value: "tax", label: "State tax included" },
  ];

  const inclusionMatches = (cab: Cab) => {
    return inclFilters.every((f) => {
      if (f === "driver") return cab.driverAllowance > 0;
      if (f === "tax") return cab.taxPercent > 0;
      return true; // fuel is covered by the per-km fare for all vehicles
    });
  };

  const filteredCabs = useMemo(() => {
    const min = minFare === "" ? null : Number(minFare);
    const max = maxFare === "" ? null : Number(maxFare);

    const filtered = availableCabs.filter((cab) => {
      if (categoryFilters.length && !categoryFilters.includes(cab.category))
        return false;
      if (fuelFilters.length && !fuelFilters.includes(cab.fuelType))
        return false;
      if (!seatMatches(cab.seats)) return false;
      if (!inclusionMatches(cab)) return false;
      const quote = quoteMap.get(cab._id);
      if (quote) {
        if (min !== null && quote.total < min) return false;
        if (max !== null && quote.total > max) return false;
      }
      return true;
    });

    return filtered.sort((first, second) => {
      const firstQuote = quoteMap.get(first._id)?.total ?? 0;
      const secondQuote = quoteMap.get(second._id)?.total ?? 0;
      if (sortBy === "price-desc") return secondQuote - firstQuote;
      return firstQuote - secondQuote;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [availableCabs, categoryFilters, fuelFilters, seatFilter, inclFilters, minFare, maxFare, quoteMap, sortBy]);

  const toggleFilter = (
    current: string[],
    value: string,
    setter: (next: string[]) => void
  ) => {
    setter(
      current.includes(value)
        ? current.filter((entry) => entry !== value)
        : [...current, value]
    );
  };

  const clearFilters = () => {
    setCategoryFilters([]);
    setFuelFilters([]);
    setSeatFilter("all");
    setInclFilters([]);
    setMinFare("");
    setMaxFare("");
  };

  const hasActiveFilters =
    categoryFilters.length > 0 ||
    fuelFilters.length > 0 ||
    seatFilter !== "all" ||
    inclFilters.length > 0 ||
    minFare !== "" ||
    maxFare !== "";

  const filterPanel = (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-[17px] font-bold text-[#101828]">Filters</h3>
        {hasActiveFilters && (
          <button
            onClick={clearFilters}
            className="text-[13px] font-semibold text-[#005FCC] hover:text-[#004EAD]"
          >
            Clear all
          </button>
        )}
      </div>

      <FilterGroup title="Cab Type">
        {categories.map((category) => (
          <FilterOption
            key={category}
            checked={categoryFilters.includes(category)}
            onChange={() =>
              toggleFilter(categoryFilters, category, setCategoryFilters)
            }
            label={category}
            count={categoryCounts[category]}
          />
        ))}
      </FilterGroup>

      <FilterGroup title="Fuel Type">
        {fuels.map((fuel) => (
          <FilterOption
            key={fuel}
            checked={fuelFilters.includes(fuel)}
            onChange={() => toggleFilter(fuelFilters, fuel, setFuelFilters)}
            label={fuel}
            count={fuelCounts[fuel]}
          />
        ))}
      </FilterGroup>

      <FilterGroup title="Passenger Capacity">
        {seatOptions.map((option) => (
          <FilterOption
            key={option.value}
            type="radio"
            name="passenger-capacity"
            checked={seatFilter === option.value}
            onChange={() => setSeatFilter(option.value)}
            label={option.label}
          />
        ))}
      </FilterGroup>

      <FilterGroup title="Price Range">
        <div className="space-y-2.5">
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[13px] text-[#94A3B8]">₹</span>
              <input
                type="number"
                min={0}
                value={minFare}
                onChange={(e) => setMinFare(e.target.value)}
                placeholder="Min"
                aria-label="Minimum fare"
                className="w-full h-9 pl-7 pr-2 rounded-lg border border-[#D5DDE7] text-[13px] text-[#101828] focus:border-[#005FCC] focus:ring-2 focus:ring-[#005FCC]/15 outline-none"
              />
            </div>
            <span className="text-[#94A3B8] text-sm">–</span>
            <div className="relative flex-1">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[13px] text-[#94A3B8]">₹</span>
              <input
                type="number"
                min={0}
                value={maxFare}
                onChange={(e) => setMaxFare(e.target.value)}
                placeholder="Max"
                aria-label="Maximum fare"
                className="w-full h-9 pl-7 pr-2 rounded-lg border border-[#D5DDE7] text-[13px] text-[#101828] focus:border-[#005FCC] focus:ring-2 focus:ring-[#005FCC]/15 outline-none"
              />
            </div>
          </div>
          {fareBounds.max > 0 && (
            <p className="text-xs text-[#94A3B8]">
              Fares from {money.format(fareBounds.min)} to {money.format(fareBounds.max)}
            </p>
          )}
        </div>
      </FilterGroup>

      <FilterGroup title="Fare Inclusions">
        {inclusionOptions.map((option) => (
          <FilterOption
            key={option.value}
            checked={inclFilters.includes(option.value)}
            onChange={() =>
              toggleFilter(inclFilters, option.value, setInclFilters)
            }
            label={option.label}
          />
        ))}
      </FilterGroup>
    </div>
  );

  if (loading) {
    return (
      <main className="min-h-screen bg-[#F5F7FA]">
        <Header currentPage="cabs" solidHeader />
        <div className="bg-[#102C4C] py-5">
          <div className="max-w-[1240px] mx-auto px-4 md:px-6">
            <div className="grid grid-cols-1 lg:grid-cols-[2fr_1fr_1fr_auto] gap-3">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="h-12 rounded-lg bg-white/10 animate-pulse" />
              ))}
            </div>
          </div>
        </div>
        <div className="max-w-[1240px] mx-auto px-4 md:px-6 py-6">
          <div className="grid grid-cols-1 lg:grid-cols-[250px_minmax(0,1fr)] gap-5">
            <div className="hidden lg:block h-96 bg-white rounded-xl border border-[#E2E8F0] animate-pulse" />
            <div className="space-y-4">
              {[0, 1, 2].map((i) => (
                <div
                  key={i}
                  className="bg-white rounded-xl border border-[#E2E8F0] p-[18px] h-[190px] animate-pulse"
                />
              ))}
            </div>
          </div>
        </div>
      </main>
    );
  }

  if (error) {
    return (
      <main className="min-h-screen bg-[#F5F7FA]">
        <Header currentPage="cabs" solidHeader />
        <div className="max-w-[1240px] mx-auto px-4 md:px-6 py-8">
          <div className="bg-red-50 border border-red-200 rounded-xl p-6 text-center">
            <p className="text-red-600 font-medium">{error}</p>
            <button
              onClick={() => router.push("/cabs")}
              className="mt-4 text-[#005FCC] hover:underline font-semibold"
            >
              Back to search
            </button>
          </div>
        </div>
      </main>
    );
  }

  const subtitleParts = [
    TRIP_LABELS[form.tripType],
    formatDisplayDate(form.pickupDate),
    formatTime(form.pickupTime),
  ].filter(Boolean);

  return (
    <main className="min-h-screen bg-[#F5F7FA]">
      <Header currentPage="cabs" solidHeader />

      {/* Modify Search Bar */}
      <section className="bg-[#102C4C] py-4 md:py-5">
        <div className="max-w-[1240px] mx-auto px-4 md:px-6">
          <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,2.2fr)_minmax(0,1fr)_minmax(0,1fr)_auto] gap-3 items-end">
            {/* From / Swap / To */}
            <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] gap-3 items-end">
              <div>
                <label className={navyLabel}>From</label>
                <div className={navyField}>
                  <MapPin className={navyIcon} />
                  <LocationDropdown
                    value={form.pickupLocation}
                    onChange={(value) => setForm({ ...form, pickupLocation: value })}
                    placeholder="City or airport"
                    variant="cab"
                    className="text-sm font-semibold"
                  />
                </div>
              </div>
              <button
                type="button"
                onClick={swapLocations}
                aria-label="Swap pickup and drop locations"
                title="Swap locations"
                className="w-9 h-9 mb-0.5 rounded-full bg-white border border-[#D5DDE7] shadow-sm flex items-center justify-center text-[#005FCC] hover:bg-[#EFF6FF] transition-colors"
              >
                <ArrowLeftRight className="w-4 h-4" />
              </button>
              <div>
                <label className={navyLabel}>To</label>
                <div className={navyField}>
                  <MapPin className={navyIcon} />
                  <LocationDropdown
                    value={form.dropoffLocation}
                    onChange={(value) => setForm({ ...form, dropoffLocation: value })}
                    placeholder="City or airport"
                    variant="cab"
                    className="text-sm font-semibold"
                  />
                </div>
              </div>
            </div>

            <div>
              <label className={navyLabel}>Pickup Date</label>
              <div className={`${navyField} relative`}>
                <CalendarDays className={navyIcon} />
                <input
                  type="date"
                  value={form.pickupDate}
                  onChange={(e) => setForm({ ...form, pickupDate: e.target.value })}
                  className="flex-1 min-w-0 bg-transparent border-0 outline-0 text-sm font-semibold text-[#101828] cursor-pointer"
                />
              </div>
            </div>

            <div>
              <label className={navyLabel}>Pickup Time</label>
              <div className={`${navyField} relative`}>
                <Clock className={navyIcon} />
                <input
                  type="time"
                  value={form.pickupTime}
                  onChange={(e) => setForm({ ...form, pickupTime: e.target.value })}
                  className="flex-1 min-w-0 bg-transparent border-0 outline-0 text-sm font-semibold text-[#101828] cursor-pointer"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={handleSearch}
              className="h-12 w-[140px] rounded-lg bg-[#005FCC] hover:bg-[#004EAD] text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
            >
              <Search className="w-4 h-4" />
              SEARCH
            </button>
          </div>

          {/* Round trip / hourly extra fields */}
          {(form.tripType === "round-trip" || form.tripType === "hourly-rental") && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3 max-w-2xl">
              {form.tripType === "round-trip" ? (
                <>
                  <div>
                    <label className={navyLabel}>Return Date</label>
                    <div className={`${navyField} relative`}>
                      <CalendarDays className={navyIcon} />
                      <input
                        type="date"
                        min={form.pickupDate}
                        value={form.returnDate}
                        onChange={(e) => setForm({ ...form, returnDate: e.target.value })}
                        className="flex-1 min-w-0 bg-transparent border-0 outline-0 text-sm font-semibold text-[#101828] cursor-pointer"
                      />
                    </div>
                  </div>
                  <div>
                    <label className={navyLabel}>Return Time</label>
                    <div className={`${navyField} relative`}>
                      <Clock className={navyIcon} />
                      <input
                        type="time"
                        value={form.returnTime}
                        onChange={(e) => setForm({ ...form, returnTime: e.target.value })}
                        className="flex-1 min-w-0 bg-transparent border-0 outline-0 text-sm font-semibold text-[#101828] cursor-pointer"
                      />
                    </div>
                  </div>
                </>
              ) : (
                <div>
                  <label className={navyLabel}>Rental Package</label>
                  <div className={`${navyField} relative`}>
                    <Clock className={navyIcon} />
                    <select
                      value={form.rentalPackage}
                      onChange={(e) => setForm({ ...form, rentalPackage: e.target.value })}
                      className="flex-1 min-w-0 bg-transparent border-0 outline-0 text-sm font-semibold text-[#101828] appearance-none cursor-pointer pr-6"
                    >
                      {["4 Hours", "8 Hours", "12 Hours", "24 Hours"].map((pkg) => (
                        <option key={pkg} value={pkg}>
                          {pkg}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="absolute right-3 w-4 h-4 text-[#64748B] pointer-events-none" />
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      {/* Journey Heading + Summary */}
      <section className="max-w-[1240px] mx-auto px-4 md:px-6 pt-5 md:pt-6">
        <h1 className="text-[24px] md:text-[28px] font-bold text-[#101828] leading-tight">
          {form.pickupLocation || "Pickup"} to {form.dropoffLocation || "Drop"} Cabs
        </h1>
        <p className="text-[13px] md:text-sm text-[#64748B] mt-1.5">
          {subtitleParts.join(" · ")}
        </p>

        <div className="mt-4 bg-white rounded-[10px] border border-[#E2E8F0] px-4 md:px-5 py-3.5 flex items-center">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded-full bg-[#EFF6FF] flex items-center justify-center shrink-0">
              <MapPin className="w-4 h-4 text-[#005FCC]" />
            </span>
            <div className="min-w-0">
              <div className="text-[15px] font-semibold text-[#101828] truncate">
                {form.pickupLocation || "Pickup"}
              </div>
              <div className="text-xs text-[#64748B]">Pickup</div>
            </div>
          </div>

          <div className="flex-1 relative flex items-center px-3">
            <div className="flex-1 border-t border-dashed border-[#D5DDE7]" />
            <span className="mx-2 w-8 h-8 rounded-full bg-[#EFF6FF] border border-[#E2E8F0] flex items-center justify-center shrink-0">
              <Car className="w-4 h-4 text-[#005FCC]" />
            </span>
            <div className="flex-1 border-t border-dashed border-[#D5DDE7]" />
          </div>

          <div className="text-center shrink-0 hidden sm:block">
            {route ? (
              <>
                <div className="text-[13px] font-semibold text-[#101828]">
                  {route.distanceKm} km
                </div>
                <div className="text-xs text-[#64748B]">{formatDuration(route.durationMinutes)}</div>
              </>
            ) : (
              <div className="text-xs text-[#94A3B8]">Distance unavailable</div>
            )}
          </div>

          <div className="flex items-center gap-2.5 min-w-0 justify-end">
            <div className="min-w-0 text-right">
              <div className="text-[15px] font-semibold text-[#101828] truncate">
                {form.dropoffLocation || "Drop"}
              </div>
              <div className="text-xs text-[#64748B]">Drop</div>
            </div>
            <span className="w-8 h-8 rounded-full bg-[#15803D]/10 flex items-center justify-center shrink-0">
              <MapPin className="w-4 h-4 text-[#15803D]" />
            </span>
          </div>
        </div>
        {route && (
          <p className="text-xs text-[#94A3B8] mt-2 sm:hidden">
            {route.distanceKm} km · {formatDuration(route.durationMinutes)}
          </p>
        )}
      </section>

      {/* Fare notice */}
      <section className="max-w-[1240px] mx-auto px-4 md:px-6 mt-4">
        <div className="bg-[#EFF6FF] border border-[#E2E8F0] rounded-[10px] px-4 py-3 flex items-start gap-2.5">
          <Info className="w-4 h-4 text-[#005FCC] mt-0.5 shrink-0" />
          <p className="text-xs text-[#475569] leading-relaxed">
            Fares include the base fare, per-kilometre charge, driver allowance and applicable taxes.
            Toll, parking and permit charges, if any, are shared with the driver during the trip.
            Quotes are valid for the selected travel date.
          </p>
        </div>
      </section>

      {/* Results */}
      <section className="max-w-[1240px] mx-auto px-4 md:px-6 py-5 md:py-6">
        <div className="grid grid-cols-1 lg:grid-cols-[250px_minmax(0,1fr)] gap-5 items-start">
          {/* Filter Sidebar */}
          <aside className="hidden lg:block">
            <div className="bg-white rounded-[10px] border border-[#E2E8F0] p-4 sticky top-4">
              {filterPanel}
            </div>
          </aside>

          {/* Listing */}
          <div className="min-w-0">
            {/* Results header */}
            <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
              <div className="flex items-center gap-3">
                <h2 className="text-[17px] md:text-lg font-semibold text-[#101828]">
                  {filteredCabs.length} {filteredCabs.length === 1 ? "Cab" : "Cabs"} Found
                </h2>
                <button
                  onClick={() => setFiltersOpen(true)}
                  className="lg:hidden inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg border border-[#D5DDE7] bg-white text-[13px] font-semibold text-[#101828]"
                >
                  <SlidersHorizontal className="w-4 h-4 text-[#005FCC]" />
                  Filters
                </button>
              </div>
              <label className="flex items-center gap-2">
                <span className="text-[13px] text-[#64748B] font-medium">Sort By:</span>
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value)}
                  className="h-9 px-3 rounded-lg border border-[#D5DDE7] bg-white text-[13px] text-[#101828] font-medium focus:border-[#005FCC] focus:ring-2 focus:ring-[#005FCC]/15 outline-none cursor-pointer"
                >
                  <option value="price">Price: Low to High</option>
                  <option value="price-desc">Price: High to Low</option>
                </select>
              </label>
            </div>

            {filteredCabs.length === 0 ? (
              <div className="bg-white rounded-[10px] border border-[#E2E8F0] p-8 text-center">
                <Car className="w-14 h-14 text-[#CBD5E1] mx-auto mb-3" />
                <h3 className="text-base font-bold text-[#101828] mb-1.5">
                  No cabs available
                </h3>
                <p className="text-[13px] text-[#64748B] mb-4">
                  Try adjusting your filters or search for a different route.
                </p>
                {hasActiveFilters && (
                  <button
                    onClick={clearFilters}
                    className="text-[13px] font-semibold text-[#005FCC] hover:text-[#004EAD]"
                  >
                    Clear filters
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                {filteredCabs.map((cab) => {
                  const quote = quoteMap.get(cab._id) || null;
                  const vehicleImage = cab.imageUrl || CATEGORY_IMAGE[cab.category] || "";
                  return (
                    <div
                      key={cab._id}
                      className="bg-white rounded-[10px] border border-[#E2E8F0] p-4 md:p-[18px] hover:border-[#005FCC]/40 hover:shadow-sm transition-all"
                    >
                      <div className="flex flex-col md:grid md:grid-cols-[168px_minmax(0,1fr)_200px] gap-4 md:gap-5 md:items-center">
                        {/* Vehicle image */}
                        <div className="h-[130px] md:h-[140px] bg-[#F8FAFC] rounded-lg border border-[#E2E8F0]/70 flex items-center justify-center p-2 relative overflow-hidden">
                          {vehicleImage ? (
                            <img
                              src={vehicleImage}
                              alt={`${displayModel(cab.model)} cab`}
                              className="max-h-full max-w-full object-contain"
                              loading="lazy"
                            />
                          ) : (
                            <Car className="w-16 h-16 text-[#CBD5E1]" />
                          )}
                          {cab.rating ? (
                            <span className="absolute top-2 right-2 inline-flex items-center gap-1 bg-white/95 border border-[#E2E8F0] rounded-full px-2 py-0.5 text-[11px] font-semibold text-[#101828]">
                              <Star className="w-3 h-3 text-[#F59E0B] fill-[#F59E0B]" />
                              {cab.rating.toFixed(1)}
                            </span>
                          ) : null}
                        </div>

                        {/* Vehicle info */}
                        <div className="min-w-0">
                          <span className="inline-block text-[11px] font-bold uppercase tracking-wide bg-[#EAF3FF] text-[#005FCC] px-2 py-0.5 rounded">
                            {cab.category}
                          </span>
                          <h3 className="text-[17px] md:text-lg font-bold text-[#101828] mt-1.5 truncate">
                            {displayModel(cab.model)} or similar
                          </h3>
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-2 text-[13px] text-[#475569]">
                            <span className="inline-flex items-center gap-1.5">
                              <Users className="w-3.5 h-3.5 text-[#94A3B8]" />
                              {cab.seats} Seats
                            </span>
                            <span className="inline-flex items-center gap-1.5">
                              <Briefcase className="w-3.5 h-3.5 text-[#94A3B8]" />
                              {cab.luggageCapacity} Bags
                            </span>
                            <span className="inline-flex items-center gap-1.5">
                              <Fuel className="w-3.5 h-3.5 text-[#94A3B8]" />
                              {cab.fuelType}
                            </span>
                          </div>
                          {quote && (
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 mt-2.5 text-[13px] text-[#475569]">
                              <span>
                                Distance: <span className="font-semibold text-[#101828]">{quote.billedDistance} km</span>
                              </span>
                              <span className="text-[#D5DDE7]">|</span>
                              <span>
                                Per km: <span className="font-semibold text-[#101828]">₹{cab.perKmRate}</span>
                              </span>
                              {cab.baseFare > 0 && (
                                <>
                                  <span className="text-[#D5DDE7]">|</span>
                                  <span>
                                    Base fare: <span className="font-semibold text-[#101828]">{money.format(cab.baseFare)}</span>
                                  </span>
                                </>
                              )}
                            </div>
                          )}
                          <div className="flex items-center gap-4 mt-2.5 text-xs">
                            <button className="text-[#005FCC] font-medium hover:text-[#004EAD] hover:underline">
                              Inclusions &amp; Exclusions
                            </button>
                            <button className="text-[#005FCC] font-medium hover:text-[#004EAD] hover:underline">
                              Cancellation Policy
                            </button>
                          </div>
                        </div>

                        {/* Fare + action */}
                        <div className="md:text-right flex md:flex-col items-center md:items-end justify-between gap-3 border-t md:border-t-0 border-[#E2E8F0] pt-3 md:pt-0">
                          {quote ? (
                            <div>
                              <div className="text-[12px] text-[#64748B]">Base fare</div>
                              <div className="text-[22px] font-bold text-[#101828] leading-tight">
                                {money.format(quote.subtotal)}
                              </div>
                              <div className="text-xs text-[#64748B]">
                                + {money.format(quote.tax)} taxes
                              </div>
                              <div className="mt-1">
                                <span className="text-[12px] text-[#64748B]">Total Fare </span>
                                <span className="text-xl font-bold text-[#005FCC]">
                                  {money.format(quote.total)}
                                </span>
                              </div>
                            </div>
                          ) : (
                            <div className="text-sm text-[#64748B]">Fare unavailable</div>
                          )}
                          <button
                            onClick={() => handleSelectCab(cab)}
                            className="w-[160px] h-[40px] rounded-md bg-[#005FCC] hover:bg-[#004EAD] text-white text-[13px] font-semibold transition-colors"
                          >
                            SELECT CAB
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Mobile Filter Drawer */}
      {filtersOpen && (
        <>
          <div
            className="fixed inset-0 bg-black/50 z-40"
            onClick={() => setFiltersOpen(false)}
          />
          <div className="fixed inset-y-0 right-0 w-[300px] max-w-[85vw] bg-white z-50 p-4 overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-[17px] font-bold text-[#101828]">Filters</h3>
              <button
                onClick={() => setFiltersOpen(false)}
                className="p-2 hover:bg-gray-100 rounded-lg"
                aria-label="Close filters"
              >
                <X className="w-5 h-5 text-[#64748B]" />
              </button>
            </div>
            {filterPanel}
            <button
              onClick={() => setFiltersOpen(false)}
              className="w-full mt-5 h-11 rounded-lg bg-[#005FCC] hover:bg-[#004EAD] text-white text-sm font-semibold transition-colors"
            >
              Show {filteredCabs.length} {filteredCabs.length === 1 ? "cab" : "cabs"}
            </button>
          </div>
        </>
      )}
    </main>
  );
}

export default function CabListingPage() {
  return <CabListingPageContent />;
}
