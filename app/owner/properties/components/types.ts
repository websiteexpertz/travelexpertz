export interface Room {
  id: string;
  type: string;
  price: number;
  originalPrice?: number;
  maxGuests: number;
  bedType: string;
  size: number;
  amenities: string[];
  images: string[];
  availability: number;
  cancellationPolicy: string;
  mealPlan?: string;
  roomView?: string;
}

export interface NearbyPlace {
  name: string;
  distance: string;
}

export interface OwnerPropertyFormState {
  _id?: string;
  name: string;
  type: "hotel" | "homestay" | "villa" | "resort";
  propertyType: string;
  description: string;
  starCategory: number;

  // Location
  state: string;
  city: string;
  location: string;
  address: string;
  pinCode: string;
  landmark: string;
  latitude: number;
  longitude: number;
  mapUrl: string;

  // Media
  image: string;
  images: string[];

  // Rooms & Pricing
  rooms: Room[];
  price: number;

  // Amenities & Nearby
  amenities: string[];
  nearbyPlaces: NearbyPlace[];

  // Policies & Contact
  checkInTime: string;
  checkOutTime: string;
  policies: {
    cancellation: string;
    checkIn: string;
    checkOut: string;
    pets: string;
    guestProfile?: string;
    idProof?: string;
    smoking?: string;
    alcohol?: string;
    accessibility?: string;
    infantPolicy?: string;
    childPolicy?: string;
    extraBedPolicy?: string;
    otherRules?: string;
  };
  hostName: string;
  hostEmail: string;
  hostPhone: string;
  customFields?: Record<string, unknown>;
  status?: "draft" | "pending" | "approved" | "rejected";
  rejectionReason?: string;
}

export const INITIAL_PROPERTY_STATE: OwnerPropertyFormState = {
  name: "",
  type: "hotel",
  propertyType: "hotel",
  description: "",
  starCategory: 3,

  state: "",
  city: "",
  location: "",
  address: "",
  pinCode: "",
  landmark: "",
  latitude: 0,
  longitude: 0,
  mapUrl: "",

  image: "",
  images: [],

  rooms: [],
  price: 0,

  amenities: [],
  nearbyPlaces: [],

  checkInTime: "2:00 PM",
  checkOutTime: "11:00 AM",
  policies: {
    cancellation: "",
    checkIn: "Check-in from 2:00 PM with valid government ID",
    checkOut: "Check-out by 11:00 AM",
    pets: "Pets not allowed",
  },
  hostName: "",
  hostEmail: "",
  hostPhone: "",
  customFields: {},
  status: "draft",
};

export const STANDARD_AMENITY_CATEGORIES = [
  {
    category: "Popular Amenities",
    items: [
      "Free WiFi",
      "Swimming Pool",
      "Restaurant",
      "Free Parking",
      "Room Service",
      "Air Conditioning",
      "Power Backup",
    ],
  },
  {
    category: "Comfort & Leisure",
    items: [
      "Bonfire",
      "Lawn / Garden",
      "Barbeque",
      "Spa / Wellness",
      "Indoor Games",
      "Kids Play Area",
      "Balcony / Terrace",
    ],
  },
  {
    category: "Services & Facilities",
    items: [
      "Doctor on Call",
      "Housekeeping",
      "24-Hour Front Desk",
      "Laundry Service",
      "Luggage Storage",
      "EV Charging Station",
      "CCTV / Security",
    ],
  },
  {
    category: "Homestay & Villa Specifics",
    items: [
      "Kitchen / Kitchenette",
      "Microwave",
      "Refrigerator",
      "Washing Machine",
      "Caretaker on Site",
      "Private Entrance",
    ],
  },
];
