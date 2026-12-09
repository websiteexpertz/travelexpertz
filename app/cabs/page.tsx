"use client";

import { useState, useRef, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Car,
  Clock,
  MapPin,
  CalendarDays,
  ArrowRight,
  ArrowLeftRight,
  Search,
  ChevronDown,
  BadgeCheck,
  RefreshCw,
  Headset,
  IndianRupee,
} from "lucide-react";
import Header from "../components/Header";
import LocationDropdown from "../components/LocationDropdown";

type TripType = "one-way" | "round-trip" | "airport-transfer" | "hourly-rental";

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

function localDate(offsetDays = 0) {
  const date = new Date();
  date.setDate(date.getDate() + offsetDays);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);
}

function formatTime(value: string) {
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

const timeOptions = Array.from({ length: 48 }, (_, index) => {
  const hours = Math.floor(index / 2);
  const minutes = index % 2 ? "30" : "00";
  const value = `${String(hours).padStart(2, "0")}:${minutes}`;
  return { value, label: formatTime(value) };
});

const fieldShell =
  "h-[58px] w-full border border-[#D5DDE7] rounded-lg bg-white flex items-center gap-2.5 px-3 transition-colors focus-within:border-[#0066CC] focus-within:ring-2 focus-within:ring-[#0066CC]/15";
const fieldLabel =
  "block text-[11px] font-semibold uppercase tracking-wide text-[#64748B] mb-1.5";
const fieldIcon = "w-[18px] h-[18px] shrink-0 text-[#0066CC]";

function FieldLabel({ children }: { children: React.ReactNode }) {
  return <span className={fieldLabel}>{children}</span>;
}

function CabsPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const searchRef = useRef<HTMLDivElement>(null);
  const [form, setForm] = useState<SearchForm>({
    tripType: "one-way",
    pickupLocation: searchParams.get("from") || "",
    dropoffLocation: searchParams.get("to") || "",
    pickupDate: localDate(1),
    pickupTime: "10:00",
    returnDate: localDate(2),
    returnTime: "18:00",
    rentalPackage: "8 Hours",
  });
  const [searchError, setSearchError] = useState("");
  const [showAllRoutes, setShowAllRoutes] = useState(false);

  const updateForm = <K extends keyof SearchForm>(
    key: K,
    value: SearchForm[K]
  ) => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  const swapLocations = () => {
    setForm((current) => ({
      ...current,
      pickupLocation: current.dropoffLocation,
      dropoffLocation: current.pickupLocation,
    }));
  };

  const scrollToSearch = () => {
    searchRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const handleSearch = () => {
    if (!form.pickupLocation.trim() || !form.dropoffLocation.trim()) {
      setSearchError("Please enter both pickup and drop-off locations");
      return;
    }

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

    router.push(`/cabs/listing?${params.toString()}`);
  };

  const tripTypes: { id: TripType; label: string }[] = [
    { id: "one-way", label: "Outstation One-Way" },
    { id: "round-trip", label: "Outstation Round Trip" },
    { id: "airport-transfer", label: "Airport Transfers" },
    { id: "hourly-rental", label: "Hourly Rentals" },
  ];

  const highlights = [
    {
      icon: <Car className="w-6 h-6" />,
      title: "Multiple Vehicle Options",
      description: "Hatchback to premium cabs",
    },
    {
      icon: <IndianRupee className="w-6 h-6" />,
      title: "Transparent Fare Information",
      description: "Clear price break-up upfront",
    },
    {
      icon: <RefreshCw className="w-6 h-6" />,
      title: "Flexible Trips",
      description: "One-way, round trip & hourly",
    },
    {
      icon: <Headset className="w-6 h-6" />,
      title: "24/7 Travel Support",
      description: "Assistance whenever you need",
    },
  ];

  const services = [
    {
      id: "one-way",
      title: "Outstation Cabs",
      description: "Comfortable intercity one-way journeys",
      image: "/images/cabs/services/outstation.jpg",
    },
    {
      id: "airport-transfer",
      title: "Airport Transfers",
      description: "Reliable pickup and drop at terminals",
      image: "/images/cabs/services/airport-transfer.jpg",
    },
    {
      id: "hourly-rental",
      title: "Hourly Rentals",
      description: "Flexible local travel by the hour",
      image: "/images/cabs/services/hourly-rental.jpg",
    },
    {
      id: "round-trip",
      title: "Round Trip",
      description: "Outstation trips with a return journey",
      image: "/images/cabs/services/round-trip.jpg",
    },
  ];

  const popularRoutes = [
    { from: "Mumbai", to: "Pune", distance: "150 km", image: "/images/cabs/routes/pune.jpg" },
    { from: "Mumbai", to: "Nashik", distance: "165 km", image: "/images/cabs/routes/nashik.jpg" },
    { from: "Pune", to: "Lonavala", distance: "65 km", image: "/images/cabs/routes/lonavala.jpg" },
    { from: "Mumbai", to: "Shirdi", distance: "240 km", image: "/images/cabs/routes/shirdi.jpg" },
    { from: "Delhi", to: "Jaipur", distance: "280 km", image: "/images/cabs/routes/jaipur.jpg" },
    { from: "Delhi", to: "Agra", distance: "210 km", image: "/images/cabs/routes/agra.jpg" },
    { from: "Delhi", to: "Dehradun", distance: "248 km", image: "/images/cabs/routes/dehradun.jpg" },
    { from: "Dehradun", to: "Mussoorie", distance: "35 km", image: "/images/cabs/routes/mussoorie.jpg" },
    { from: "Haridwar", to: "Rishikesh", distance: "25 km", image: "/images/cabs/routes/rishikesh.jpg" },
    { from: "Bengaluru", to: "Mysuru", distance: "145 km", image: "/images/cabs/routes/mysuru.jpg" },
  ];

  const visibleRoutes = showAllRoutes ? popularRoutes : popularRoutes.slice(0, 8);

  const vehicleCategories = [
    {
      id: "hatchback",
      name: "Hatchback",
      passengers: 4,
      luggage: 2,
      startingPrice: "₹13/km",
      image: "/api/files/6ae4e19cfecd2521700c0497",
      example: "Fronx or similar",
    },
    {
      id: "sedan",
      name: "Sedan",
      passengers: 4,
      luggage: 3,
      startingPrice: "₹15/km",
      image: "/api/files/6ae4e0f5fecd2521700c048f",
      example: "Swift or similar",
    },
    {
      id: "suv",
      name: "SUV",
      passengers: 6,
      luggage: 4,
      startingPrice: "₹18/km",
      image: "/api/files/6ae4e08efecd2521700c048c",
      example: "Innova or similar",
    },
    {
      id: "muv",
      name: "MUV",
      passengers: 7,
      luggage: 5,
      startingPrice: "₹25/km",
      image: "/api/files/6ae4e138fecd2521700c0492",
      example: "Scorpio or similar",
    },
  ];

  const benefits = [
    {
      icon: <Car className="w-6 h-6" />,
      title: "Multiple Vehicle Options",
      description: "Hatchback to premium cabs",
    },
    {
      icon: <BadgeCheck className="w-6 h-6" />,
      title: "Transparent Fare Information",
      description: "Clear price break-up before booking",
    },
    {
      icon: <RefreshCw className="w-6 h-6" />,
      title: "Flexible Trips",
      description: "One-way, round trip and hourly rentals",
    },
    {
      icon: <Headset className="w-6 h-6" />,
      title: "24/7 Travel Support",
      description: "Assistance whenever you travel",
    },
  ];

  const faqs = [
    {
      question: "What are the different types of cab services available?",
      answer:
        "We offer outstation one-way, outstation round-trip, airport transfers, and hourly rental services for your travel needs.",
    },
    {
      question: "How do I book a cab?",
      answer:
        "Enter your pickup and drop locations, select your travel date and time, choose your preferred vehicle, and complete the booking process.",
    },
    {
      question: "What is included in the fare?",
      answer:
        "The fare typically includes base fare, driver allowance, fuel charges, and applicable taxes. Toll and parking charges may be extra depending on the route.",
    },
    {
      question: "Can I cancel my booking?",
      answer:
        "Yes, you can cancel your booking. Cancellation charges may apply depending on how close to the pickup time you cancel.",
    },
    {
      question: "How are the drivers verified?",
      answer:
        "All our drivers undergo thorough background verification and are licensed professionals with valid driving permits.",
    },
  ];

  const selectService = (tripType: TripType) => {
    updateForm("tripType", tripType);
    scrollToSearch();
  };

  const selectRoute = (from: string, to: string) => {
    updateForm("pickupLocation", from);
    updateForm("dropoffLocation", to);
    scrollToSearch();
  };

  return (
    <main className="min-h-screen bg-[#F5F7FA]">
      <Header currentPage="cabs" solidHeader />

      {/* Hero */}
      <section className="relative h-[320px] md:h-[350px] overflow-hidden">
        <div
          className="absolute inset-0 bg-cover bg-center"
          style={{ backgroundImage: "url('/images/cabs/cab-hero.jpg')" }}
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#0B1D31]/90 via-[#0B1D31]/55 to-[#0B1D31]/10" />
        <div className="relative max-w-[1240px] mx-auto px-4 md:px-6 h-full flex items-center">
          <div className="max-w-xl">
            <h1 className="text-white text-[26px] md:text-[38px] font-bold leading-[1.2] tracking-tight">
              Book Cabs for Your Next Journey
            </h1>
            <p className="text-[#F1F5F9] text-base md:text-lg font-medium mt-3">
              Outstation • Airport Transfers • Hourly Rentals
            </p>
          </div>
        </div>
      </section>

      {/* Search Card */}
      <section ref={searchRef} id="cab-search" className="relative z-10 -mt-12 md:-mt-14 scroll-mt-24">
        <div className="max-w-[1240px] mx-auto px-4 md:px-6">
          <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-[0_10px_36px_rgba(16,24,40,0.14)] p-5 md:p-6">
            {/* Trip type radio tabs */}
            <div className="flex flex-wrap gap-2 mb-4">
              {tripTypes.map((type) => {
                const active = form.tripType === type.id;
                return (
                  <button
                    key={type.id}
                    type="button"
                    onClick={() => updateForm("tripType", type.id)}
                    className={`inline-flex items-center gap-2 h-9 px-4 rounded-lg text-[13px] md:text-sm font-semibold transition-colors ${
                      active
                        ? "bg-[#EAF3FF] text-[#0066CC]"
                        : "text-[#334155] hover:bg-[#F1F5F9]"
                    }`}
                  >
                    <span
                      className={`w-3.5 h-3.5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                        active ? "border-[#0066CC]" : "border-[#94A3B8]"
                      }`}
                    >
                      {active && <span className="w-1.5 h-1.5 rounded-full bg-[#0066CC]" />}
                    </span>
                    {type.label}
                  </button>
                );
              })}
            </div>

            {/* Fields */}
            <div className="grid grid-cols-1 lg:grid-cols-[2fr_1fr_1fr] gap-3 items-end">
              <div className="grid grid-cols-1 min-[460px]:grid-cols-[1fr_auto_1fr] gap-3 items-center">
                <div>
                  <FieldLabel>From</FieldLabel>
                  <div className={fieldShell}>
                    <MapPin className={fieldIcon} />
                    <LocationDropdown
                      value={form.pickupLocation}
                      onChange={(value) => updateForm("pickupLocation", value)}
                      placeholder="City or airport"
                      variant="cab"
                      className="text-[15px] font-semibold"
                    />
                  </div>
                </div>

                <button
                  type="button"
                  onClick={swapLocations}
                  aria-label="Swap pickup and drop locations"
                  title="Swap locations"
                  className="justify-self-center w-9 h-9 rounded-full bg-white border border-[#D5DDE7] shadow-sm flex items-center justify-center text-[#0066CC] hover:bg-[#EFF6FF] hover:border-[#0066CC]/40 transition-colors"
                >
                  <ArrowLeftRight className="w-4 h-4" />
                </button>

                <div>
                  <FieldLabel>To</FieldLabel>
                  <div className={fieldShell}>
                    <MapPin className={fieldIcon} />
                    <LocationDropdown
                      value={form.dropoffLocation}
                      onChange={(value) => updateForm("dropoffLocation", value)}
                      placeholder="City or airport"
                      variant="cab"
                      className="text-[15px] font-semibold"
                    />
                  </div>
                </div>
              </div>

              <div>
                <FieldLabel>Pickup Date</FieldLabel>
                <div className={`${fieldShell} relative`}>
                  <CalendarDays className={fieldIcon} />
                  <input
                    type="date"
                    min={localDate()}
                    value={form.pickupDate}
                    onChange={(e) => updateForm("pickupDate", e.target.value)}
                    className="flex-1 min-w-0 bg-transparent border-0 outline-0 text-[15px] font-semibold text-[#101828] cursor-pointer"
                  />
                </div>
              </div>

              <div>
                <FieldLabel>Pickup Time</FieldLabel>
                <div className={`${fieldShell} relative`}>
                  <Clock className={fieldIcon} />
                  <select
                    value={form.pickupTime}
                    onChange={(e) => updateForm("pickupTime", e.target.value)}
                    className="flex-1 min-w-0 bg-transparent border-0 outline-0 text-[15px] font-semibold text-[#101828] appearance-none cursor-pointer pr-5"
                  >
                    {timeOptions.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="absolute right-3 w-4 h-4 text-[#64748B] pointer-events-none" />
                </div>
              </div>
            </div>

            {/* Round trip extra fields */}
            {form.tripType === "round-trip" && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3">
                <div>
                  <FieldLabel>Return Date</FieldLabel>
                  <div className={`${fieldShell} relative`}>
                    <CalendarDays className={fieldIcon} />
                    <input
                      type="date"
                      min={form.pickupDate}
                      value={form.returnDate}
                      onChange={(e) => updateForm("returnDate", e.target.value)}
                      className="flex-1 min-w-0 bg-transparent border-0 outline-0 text-[15px] font-semibold text-[#101828] cursor-pointer"
                    />
                  </div>
                </div>
                <div>
                  <FieldLabel>Return Time</FieldLabel>
                  <div className={`${fieldShell} relative`}>
                    <Clock className={fieldIcon} />
                    <select
                      value={form.returnTime}
                      onChange={(e) => updateForm("returnTime", e.target.value)}
                      className="flex-1 min-w-0 bg-transparent border-0 outline-0 text-[15px] font-semibold text-[#101828] appearance-none cursor-pointer pr-5"
                    >
                      {timeOptions.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="absolute right-3 w-4 h-4 text-[#64748B] pointer-events-none" />
                  </div>
                </div>
              </div>
            )}

            {/* Hourly rental package */}
            {form.tripType === "hourly-rental" && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3">
                <div>
                  <FieldLabel>Rental Package</FieldLabel>
                  <div className={`${fieldShell} relative`}>
                    <Clock className={fieldIcon} />
                    <select
                      value={form.rentalPackage}
                      onChange={(e) => updateForm("rentalPackage", e.target.value)}
                      className="flex-1 min-w-0 bg-transparent border-0 outline-0 text-[15px] font-semibold text-[#101828] appearance-none cursor-pointer pr-5"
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
              </div>
            )}

            {/* Search button */}
            <div className="flex justify-center mt-4">
              <button
                type="button"
                onClick={handleSearch}
                className="w-[230px] h-11 rounded-full bg-[#005FCC] hover:bg-[#004EAD] text-white text-[15px] font-semibold flex items-center justify-center gap-2 transition-colors shadow-sm"
              >
                <Search className="w-4 h-4" />
                SEARCH CABS
              </button>
            </div>

            {searchError && (
              <p className="mt-3 text-center text-[#B42318] text-sm font-medium">
                {searchError}
              </p>
            )}
          </div>
        </div>
      </section>

      {/* Service Highlights Strip */}
      <section className="max-w-[1240px] mx-auto px-4 md:px-6 mt-5">
        <div className="bg-[#EFF6FF] border border-[#E2E8F0] rounded-xl px-5 py-4 grid grid-cols-2 lg:grid-cols-4 gap-4">
          {highlights.map((item, index) => (
            <div key={index} className="flex items-center gap-3 min-w-0">
              <span className="w-10 h-10 rounded-lg bg-white border border-[#E2E8F0] flex items-center justify-center text-[#0066CC] shrink-0">
                {item.icon}
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-[#101828] leading-tight">
                  {item.title}
                </span>
                <span className="block text-xs text-[#64748B] leading-snug mt-0.5">
                  {item.description}
                </span>
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* Explore Our Cab Services */}
      <section className="max-w-[1240px] mx-auto px-4 md:px-6 mt-9">
        <h2 className="text-[24px] md:text-[26px] font-bold text-[#101828]">
          Explore Our Cab Services
        </h2>
        <p className="text-sm text-[#64748B] mt-1.5">
          Choose from our range of cab services tailored to your travel needs
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-5">
          {services.map((service) => (
            <button
              key={service.id}
              type="button"
              onClick={() => selectService(service.id as TripType)}
              className="text-left bg-white border border-[#E2E8F0] rounded-xl overflow-hidden hover:shadow-md hover:border-[#0066CC]/40 transition-all group"
            >
              <div className="h-[130px] overflow-hidden bg-[#F0F5FB]">
                <img
                  src={service.image}
                  alt={service.title}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  loading="lazy"
                />
              </div>
              <div className="p-3.5">
                <h3 className="text-base font-semibold text-[#101828]">
                  {service.title}
                </h3>
                <p className="text-[13px] text-[#64748B] mt-1 leading-snug">
                  {service.description}
                </p>
                <span className="inline-flex items-center gap-1 text-[13px] font-semibold text-[#0066CC] mt-2.5">
                  Learn more
                  <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Popular Outstation Routes */}
      <section className="max-w-[1240px] mx-auto px-4 md:px-6 mt-9">
        <h2 className="text-[24px] md:text-[26px] font-bold text-[#101828]">
          Popular Outstation Routes
        </h2>
        <p className="text-sm text-[#64748B] mt-1.5">
          Discover our most booked cab routes across India
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-5">
          {visibleRoutes.map((route, index) => (
            <button
              key={index}
              type="button"
              onClick={() => selectRoute(route.from, route.to)}
              className="text-left bg-white border border-[#E2E8F0] rounded-xl overflow-hidden hover:shadow-md hover:border-[#0066CC]/40 transition-all group"
            >
              <div className="h-[110px] overflow-hidden bg-[#F0F5FB]">
                <img
                  src={route.image}
                  alt={`${route.from} to ${route.to}`}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  loading="lazy"
                />
              </div>
              <div className="p-3 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="text-[15px] font-semibold text-[#101828] truncate">
                    {route.from} to {route.to}
                  </h3>
                  <p className="text-xs text-[#64748B] mt-0.5">
                    Approx. {route.distance}
                  </p>
                </div>
                <ArrowRight className="w-4 h-4 text-[#94A3B8] group-hover:text-[#0066CC] shrink-0 transition-colors" />
              </div>
            </button>
          ))}
        </div>
        {popularRoutes.length > 8 && (
          <div className="mt-5 flex justify-center">
            <button
              type="button"
              onClick={() => setShowAllRoutes((v) => !v)}
              className="inline-flex items-center gap-2 h-10 px-6 rounded-full border border-[#D5DDE7] bg-white text-[13px] font-semibold text-[#0066CC] hover:bg-[#EFF6FF] transition-colors"
            >
              {showAllRoutes ? "Show fewer routes" : "View all routes"}
              <ChevronDown
                className={`w-4 h-4 transition-transform ${showAllRoutes ? "rotate-180" : ""}`}
              />
            </button>
          </div>
        )}
      </section>

      {/* Vehicle Categories */}
      <section className="max-w-[1240px] mx-auto px-4 md:px-6 mt-9">
        <h2 className="text-[24px] md:text-[26px] font-bold text-[#101828]">
          Choose Your Vehicle Category
        </h2>
        <p className="text-sm text-[#64748B] mt-1.5">
          Select from our wide range of comfortable vehicles
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-5">
          {vehicleCategories.map((category) => (
            <div
              key={category.id}
              className="bg-[#F0F5FB] border border-[#E2E8F0] rounded-xl p-4"
            >
              <div className="h-[120px] bg-white rounded-lg border border-[#E2E8F0]/70 flex items-center justify-center p-3">
                <img
                  src={category.image}
                  alt={`${category.name} cab`}
                  className="max-h-full max-w-full object-contain"
                  loading="lazy"
                />
              </div>
              <h3 className="text-base font-semibold text-[#101828] mt-3">
                {category.name}
              </h3>
              <p className="text-[13px] text-[#64748B] mt-0.5">
                {category.passengers} Seats · {category.luggage} Bags · {category.example}
              </p>
              <p className="text-[13px] font-semibold text-[#0066CC] mt-1.5">
                From {category.startingPrice}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Why Choose Yatra Expertz Cabs */}
      <section className="max-w-[1240px] mx-auto px-4 md:px-6 mt-9">
        <h2 className="text-[24px] md:text-[26px] font-bold text-[#101828]">
          Why Choose Yatra Expertz Cabs?
        </h2>
        <p className="text-sm text-[#64748B] mt-1.5">
          Experience seamless travel with our trusted cab services
        </p>
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 md:p-6 mt-5 grid grid-cols-2 lg:grid-cols-4 gap-6">
          {benefits.map((benefit, index) => (
            <div key={index} className="flex items-start gap-3 min-w-0">
              <span className="w-10 h-10 rounded-lg bg-[#EFF6FF] flex items-center justify-center text-[#0066CC] shrink-0">
                {benefit.icon}
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-[#101828] leading-tight">
                  {benefit.title}
                </span>
                <span className="block text-xs text-[#64748B] leading-snug mt-1">
                  {benefit.description}
                </span>
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* FAQ */}
      <section className="max-w-[1240px] mx-auto px-4 md:px-6 mt-9 mb-14">
        <h2 className="text-[24px] md:text-[26px] font-bold text-[#101828]">
          Frequently Asked Questions
        </h2>
        <p className="text-sm text-[#64748B] mt-1.5">
          Find answers to common questions about our cab services
        </p>
        <div className="mt-5 bg-white border border-[#E2E8F0] rounded-xl divide-y divide-[#E2E8F0]">
          {faqs.map((faq, index) => (
            <details key={index} className="group">
              <summary className="px-5 py-3.5 cursor-pointer text-[15px] font-medium text-[#101828] flex items-center justify-between gap-4 list-none [&::-webkit-details-marker]:hidden">
                {faq.question}
                <ChevronDown className="w-4 h-4 text-[#64748B] shrink-0 transition-transform group-open:rotate-180" />
              </summary>
              <div className="px-5 pb-4 text-[13px] text-[#64748B] leading-relaxed">
                {faq.answer}
              </div>
            </details>
          ))}
        </div>
      </section>
    </main>
  );
}

export default function CabsPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#F5F7FA] flex items-center justify-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[#005FCC]"></div>
        </div>
      }
    >
      <CabsPageContent />
    </Suspense>
  );
}
