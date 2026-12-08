/**
 * Railway reference data — popular stations, routes, destinations, train
 * categories and travel classes. Used for quick-pick UI, offline fallback
 * station search and content sections. Station directory search itself is
 * served by the Railway Engine API when configured (full directory); this
 * list is a curated fallback/quick-select set of major stations.
 */
import type { RailwayStation } from "./railway-types";

export const POPULAR_STATIONS: RailwayStation[] = [
  { code: "NDLS", name: "New Delhi", city: "New Delhi", state: "Delhi" },
  { code: "DLI", name: "Old Delhi Junction", city: "Delhi", state: "Delhi" },
  { code: "ANVT", name: "Anand Vihar Terminal", city: "Delhi", state: "Delhi" },
  { code: "DEE", name: "Delhi Sarai Rohilla", city: "Delhi", state: "Delhi" },
  { code: "NZM", name: "Hazrat Nizamuddin", city: "Delhi", state: "Delhi" },
  { code: "BCT", name: "Mumbai Central", city: "Mumbai", state: "Maharashtra" },
  { code: "TKJ", name: "Tilak Bridge (Old Delhi)", city: "Delhi", state: "Delhi" },
  { code: "SRE", name: "Saharanpur", city: "Saharanpur", state: "Uttar Pradesh" },
  { code: "MB", name: "Moradabad", city: "Moradabad", state: "Uttar Pradesh" },
  { code: "BRY", name: "Bareilly", city: "Bareilly", state: "Uttar Pradesh" },
  { code: "LKO", name: "Lucknow", city: "Lucknow", state: "Uttar Pradesh" },
  { code: "CSTM", name: "Chhatrapati Shivaji Maharaj Terminus", city: "Mumbai", state: "Maharashtra" },
  { code: "NDLS", name: "New Delhi", city: "New Delhi", state: "Delhi" },
  { code: "DDN", name: "Dehradun", city: "Dehradun", state: "Uttarakhand" },
  { code: "HW", name: "Haridwar Jn", city: "Haridwar", state: "Uttarakhand" },
  { code: "JP", name: "Jaipur Junction", city: "Jaipur", state: "Rajasthan" },
  { code: "HWH", name: "Howrah Jn", city: "Kolkata", state: "West Bengal" },
  { code: "BCT", name: "Mumbai Central", city: "Mumbai", state: "Maharashtra" },
  { code: "MAS", name: "Chennai Central", city: "Chennai", state: "Tamil Nadu" },
  { code: "SBC", name: "KSR Bengaluru City Junction", city: "Bengaluru", state: "Karnataka" },
  { code: "KCG", name: "Kacheguda", city: "Hyderabad", state: "Telangana" },
  { code: "ADI", name: "Ahmedabad Junction", city: "Ahmedabad", state: "Gujarat" },
  { code: "VGL", name: "Vadodara Junction", city: "Vadodara", state: "Gujarat" },
  { code: "PUNE", name: "Pune Jn", city: "Pune", state: "Maharashtra" },
  { code: "NGP", name: "Nagpur", city: "Nagpur", state: "Maharashtra" },
  { code: "CCT", name: "Kakinada Town", city: "Kakinada", state: "Andhra Pradesh" },
  { code: "VSKP", name: "Visakhapatnam Junction", city: "Visakhapatnam", state: "Andhra Pradesh" },
  { code: "TPTY", name: "Tirupati", city: "Tirupati", state: "Andhra Pradesh" },
  { code: "INDB", name: "Indore Junction", city: "Indore", state: "Madhya Pradesh" },
  { code: "BPL", name: "Bhopal Junction", city: "Bhopal", state: "Madhya Pradesh" },
  { code: "ET", name: "Itarsi Junction", city: "Itarsi", state: "Madhya Pradesh" },
  { code: "KOTA", name: "Kota Junction", city: "Kota", state: "Rajasthan" },
  { code: "UDZ", name: "Udaipur City", city: "Udaipur", state: "Rajasthan" },
  { code: "BZA", name: "Vijayawada Junction", city: "Vijayawada", state: "Andhra Pradesh" },
  { code: "GAYA", name: "Gaya Junction", city: "Gaya", state: "Bihar" },
  { code: "PNBE", name: "Patna Junction", city: "Patna", state: "Bihar" },
  { code: "BSB", name: "Varanasi Junction", city: "Varanasi", state: "Uttar Pradesh" },
  { code: "ALD", name: "Allahabad Junction (Prayagraj)", city: "Prayagraj", state: "Uttar Pradesh" },
];

// De-duplicate by code+name for display purposes.
export const POPULAR_STATIONS_UNIQUE: RailwayStation[] = Array.from(
  new Map(
    POPULAR_STATIONS.map((s) => [`${s.code}:${s.name}`, s])
  ).values()
);

export interface PopularRoute {
  from: RailwayStation;
  to: RailwayStation;
}

export const POPULAR_ROUTES: PopularRoute[] = [
  { from: { code: "NDLS", name: "New Delhi" }, to: { code: "DDN", name: "Dehradun" } },
  { from: { code: "NDLS", name: "New Delhi" }, to: { code: "CSTM", name: "Mumbai (CST)" } },
  { from: { code: "NDLS", name: "New Delhi" }, to: { code: "JP", name: "Jaipur" } },
  { from: { code: "NDLS", name: "New Delhi" }, to: { code: "HW", name: "Haridwar" } },
  { from: { code: "NDLS", name: "New Delhi" }, to: { code: "LKO", name: "Lucknow" } },
  { from: { code: "HWH", name: "Howrah" }, to: { code: "NDLS", name: "New Delhi" } },
  { from: { code: "MAS", name: "Chennai" }, to: { code: "SBC", name: "Bengaluru" } },
  { from: { code: "NDLS", name: "New Delhi" }, to: { code: "BSB", name: "Varanasi" } },
  { from: { code: "CSTM", name: "Mumbai" }, to: { code: "MAO", name: "Madgaon (Goa)" } },
  { from: { code: "ADI", name: "Ahmedabad" }, to: { code: "CSTM", name: "Mumbai" } },
  { from: { code: "NDLS", name: "New Delhi" }, to: { code: "CDG", name: "Chandigarh" } },
  { from: { code: "NDLS", name: "New Delhi" }, to: { code: "ASR", name: "Amritsar" } },
];

export const EXPLORE_DESTINATIONS = [
  { name: "Dehradun", station: "DDN", state: "Uttarakhand", description: "Gateway to the Himalayas" },
  { name: "Haridwar", station: "HW", state: "Uttarakhand", description: "Sacred Ghats on the Ganges" },
  { name: "Jaipur", station: "JP", state: "Rajasthan", description: "The Pink City" },
  { name: "Mumbai", station: "CSTM", state: "Maharashtra", description: "India's financial capital" },
  { name: "Goa", station: "MAO", state: "Goa", description: "Beaches and coastal rail journeys" },
  { name: "Varanasi", station: "BSB", state: "Uttar Pradesh", description: "One of the world's oldest cities" },
  { name: "Amritsar", station: "ASR", state: "Punjab", description: "Home of the Golden Temple" },
  { name: "Bengaluru", station: "SBC", state: "Karnataka", description: "India's tech capital" },
  { name: "Chennai", station: "MAS", state: "Tamil Nadu", description: "Gateway to South India" },
  { name: "Kolkata", station: "HWH", state: "West Bengal", description: "Cultural capital of India" },
];

export const TRAIN_CATEGORIES = [
  { name: "Vande Bharat Express", description: "India's semi-high-speed trainset with aircraft-style seating." },
  { name: "Rajdhani Express", description: "Premium long-distance trains connecting state capitals to Delhi." },
  { name: "Shatabdi Express", description: "Daytime intercity expresses on key corridors." },
  { name: "Duronto Express", description: "Non-stop long-distance mail services on select routes." },
  { name: "Garib Rath Express", description: "Economical AC coaches on popular routes." },
  { name: "Tejas Express", description: "Modern self-propelled trains on regional routes." },
  { name: "Intercity Express", description: "Short-distance day services on busy corridors." },
  { name: "Superfast Express", description: "Faster mail trains with fewer halts on trunk routes." },
];

export const TRAVEL_CLASSES = [
  { code: "1A", name: "First AC", description: "Private cabins with attached bath on premium trains." },
  { code: "2A", name: "AC 2 Tier", description: "Air-conditioned coaches with 4-berth compartments." },
  { code: "3A", name: "AC 3 Tier", description: "Air-conditioned coaches with 6-berth bays." },
  { code: "3E", name: "AC 3 Economy", description: "Air-conditioned three-tier economy berths." },
  { code: "SL", name: "Sleeper Class", description: "Non-AC open-plan coaches with berths." },
  { code: "CC", name: "AC Chair Car", description: "Air-conditioned seating on day trains." },
  { code: "EC", name: "Executive Chair Car", description: "Premium seating on Shatabdi/Vande Bharat." },
  { code: "2S", name: "Second Sitting", description: "Non-AC reserved seating on day trains." },
  { code: "FC", name: "First Class", description: "Non-AC first class on selected routes." },
];

export const BOOKING_QUOTAS = [
  { code: "GN", name: "General" },
  { code: "TQ", name: "Tatkal" },
  { code: "PT", name: "Premium Tatkal" },
  { code: "LD", name: "Ladies" },
  { code: "LB", name: "Lower Berth / Senior Citizen" },
  { code: "DF", name: "Divyangjan" },
  { code: "DP", name: "Duty Pass" },
  { code: "HP", name: "Head of Office" },
];

export const RAILWAY_SERVICES = [
  { title: "PNR Status", description: "Check reservation status of your ticket", icon: "🎫", action: "pnr" as const },
  { title: "Live Train Status", description: "Track trains in real time", icon: "📡", action: "live" as const },
  { title: "Train Schedule", description: "View train timings and routes", icon: "🕒", action: "schedule" as const },
  { title: "Seat Availability", description: "Check berth availability", icon: "💺", action: "seats" as const },
  { title: "Train Fare", description: "Enquire about ticket fares", icon: "💰", action: "fare" as const },
  { title: "Tatkal Booking", description: "Book Tatkal tickets on IRCTC", icon: "⚡", action: "tatkal" as const },
  { title: "Premium Tatkal", description: "Premium Tatkal quota on IRCTC", icon: "⭐", action: "ptatkal" as const },
  { title: "Trains Between Stations", description: "Find trains on a route", icon: "🛤️", action: "between" as const },
  { title: "Cancel Tickets", description: "Cancel on your booking platform", icon: "❌", action: "cancel" as const },
  { title: "Refund Status", description: "Check refund status", icon: "↩️", action: "refund" as const },
  { title: "My Train Bookings", description: "View bookings on IRCTC", icon: "📋", action: "bookings" as const },
  { title: "Cancelled Trains", description: "List of cancelled trains", icon: "🚫", action: "cancelled" as const },
  { title: "Rescheduled Trains", description: "List of rescheduled trains", icon: "🕐", action: "rescheduled" as const },
  { title: "Diverted Trains", description: "List of diverted trains", icon: "🔀", action: "diverted" as const },
  { title: "Live Station Status", description: "Arrivals and departures board", icon: "🚉", action: "station" as const },
];
