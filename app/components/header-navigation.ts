export const headerNavItems = [
  { key: "home", label: "Home", href: "/" },
  { key: "hotels", label: "Hotels", href: "/hotels" },
  { key: "homestays", label: "Homestays", href: "/homestays" },
  { key: "packages", label: "Packages", href: "/packages" },
  { key: "deals", label: "Deals", href: "/deals" },
  { key: "flights", label: "Flights", href: "/services?service=flight" },
  { key: "cabs", label: "Cabs", href: "/cabs" },
  { key: "trains", label: "Trains", href: "/services?service=train" },
  { key: "buses", label: "Buses", href: "/services?service=bus" },
  {
    key: "luxury-properties",
    label: "Luxury Properties",
    href: "/luxury",
  },
  { key: "events", label: "Events", href: "/events" },
  {
    key: "list-property",
    label: "List Your Property",
    href: "/owner/auth/register",
  },
] as const;

export type HeaderNavigationKey = (typeof headerNavItems)[number]["key"];
