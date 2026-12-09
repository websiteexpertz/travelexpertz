/* eslint-disable @typescript-eslint/no-explicit-any */
// MongoDB documents are schemaless; serialization copies authoritative fields.
import { ObjectId } from "mongodb";

export function serializeCabBooking(booking: any, cab: any) {
  return {
    _id: booking._id.toString(),
    bookingReference: booking.bookingReference,
    status: booking.status,
    paymentStatus: booking.paymentStatus || "unpaid",
    paymentGateway: booking.paymentGateway || "",
    paymentId: booking.paymentId || "",
    paymentMethod: booking.paymentMethod || "",
    paidAt: booking.paidAt || null,
    cashfreeOrderId: booking.cashfreeOrderId || "",
    tripType: booking.tripType,
    vehicleModel: booking.vehicleModel,
    vehicleCategory: booking.vehicleCategory,
    vehicleFuelType: booking.vehicleFuelType || "",
    vehicleColor: booking.vehicleColor || "",
    vehicleImage: cab?.imageUrl || "",
    vehicleRegistration:
      cab?.registrationNumber || cab?.vehicleNumber || cab?.numberPlate || "",
    cabIsAC: cab?.isAC ?? cab?.ac ?? null,
    driverName: booking.driverName || cab?.driverName || cab?.assignedDriver || "",
    driverPhone: booking.driverPhone || cab?.driverPhone || "",
    driverLicense: booking.driverLicense || cab?.driverLicense || "",
    pickupLocation: booking.pickupLocation,
    dropoffLocation: booking.dropoffLocation,
    stops: booking.stops || [],
    pickupAt: booking.pickupAt,
    returnAt: booking.returnAt || null,
    rentalPackage: booking.rentalPackage || "",
    passengers: booking.passengers,
    luggage: booking.luggage,
    seats: booking.seats,
    luggageCapacity: booking.luggageCapacity,
    distanceKm: booking.distanceKm,
    fareBase: booking.fareBase,
    farePerKm: booking.farePerKm,
    fareSubtotal: booking.fareSubtotal ?? null,
    driverAllowance: booking.driverAllowance || 0,
    roofCarrier: Boolean(booking.roofCarrier),
    roofCarrierFare: booking.roofCarrierFare || 0,
    governmentTax: booking.governmentTax,
    governmentTaxPercent: booking.governmentTaxPercent,
    estimatedFare: booking.estimatedFare,
    amountPaid: booking.paymentStatus === "paid" ? booking.estimatedFare : 0,
    balanceDue: booking.paymentStatus === "paid" ? 0 : booking.estimatedFare,
    fareCurrency: booking.fareCurrency || "INR",
    fullName: booking.fullName,
    email: booking.email,
    phone: booking.phone,
    pickupAddress: booking.pickupAddress || "",
    dropAddress: booking.dropAddress || "",
    specialRequests: booking.specialRequests || "",
    createdAt: booking.createdAt,
    updatedAt: booking.updatedAt,
  };
}

/** Loads a cab booking and verifies the requesting traveller owns it. */
export async function loadOwnedCabBooking(
  db: any,
  bookingId: string,
  user: { userId: string; email: string; mobile?: string },
) {
  const booking = await db.collection("cabBookings").findOne({
    _id: new ObjectId(bookingId),
  });
  if (!booking) return { booking: null, cab: null, error: "Booking not found.", status: 404 };

  const bookingUserId = booking.userId ? String(booking.userId) : "";
  const bookingEmail = String(booking.email || "").toLowerCase();
  const phoneDigits = (value: unknown) => String(value || "").replace(/\D/g, "").slice(-10);
  const bookingPhone = phoneDigits(booking.phone);
  const userPhone = phoneDigits(user.mobile);
  const isOwner =
    (bookingUserId && bookingUserId === user.userId) ||
    (bookingEmail && bookingEmail === user.email) ||
    (bookingPhone.length === 10 && userPhone.length === 10 && bookingPhone === userPhone);
  if (!isOwner) {
    return { booking: null, cab: null, error: "You do not have access to this booking.", status: 403 };
  }

  const cab = booking.cabId && ObjectId.isValid(String(booking.cabId))
    ? await db.collection("cabs").findOne({ _id: new ObjectId(String(booking.cabId)) })
    : null;

  return { booking, cab, error: "", status: 200 };
}
