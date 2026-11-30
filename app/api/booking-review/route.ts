import { NextRequest, NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getDb } from "@/lib/db";
import {
  BOOKING_REVIEW_COOKIE,
  BOOKING_REVIEW_TTL_MS,
  BookingReviewError,
  buildAuthoritativeQuote,
  buildBookingQuoteSelection,
  buildBookingReturnPath,
  calculatePriceVersion,
  createBookingReviewToken,
  findBookingReviewSession,
  getValidatedUserId,
  hashBookingReviewToken,
  publicBookingQuote,
  sanitizeGuestDetails,
  validatePaymentOption,
} from "@/lib/services/booking-review";

export const dynamic = "force-dynamic";

function originIsValid(request: NextRequest): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  try {
    return new URL(origin).host === new URL(request.url).host;
  } catch {
    return false;
  }
}

function errorResponse(error: unknown, fallbackReturnPath?: string) {
  if (error instanceof BookingReviewError) {
    return NextResponse.json(
      {
        error: error.message,
        code: error.code,
        returnPath: error.returnPath || fallbackReturnPath,
        quote: error.currentQuote,
      },
      { status: error.status },
    );
  }
  console.error("Booking review session error:", error);
  return NextResponse.json(
    { error: "Unable to load booking details. Please try again." },
    { status: 500 },
  );
}

function resolveIntentOwner(quoteRecord: Record<string, any>): ObjectId | null {
  const value = quoteRecord?.userId;
  if (!value) return null;
  const text = String(value);
  return ObjectId.isValid(text) ? new ObjectId(text) : null;
}

export async function POST(request: NextRequest) {
  if (!originIsValid(request)) {
    return NextResponse.json({ error: "Request origin is not allowed." }, { status: 403 });
  }

  try {
    const body = await request.json();
    const selection = buildBookingQuoteSelection(body);
    const db = await getDb();
    const snapshot = await buildAuthoritativeQuote(db, selection);
    const guestDetails = sanitizeGuestDetails(body.guestDetails);
    const paymentOption = validatePaymentOption(body.paymentOption, snapshot);
    const token = createBookingReviewToken();
    const now = new Date();
    const quoteRecord = {
      _id: new ObjectId(),
      tokenHash: hashBookingReviewToken(token),
      selection: snapshot.selection,
      guestDetails,
      paymentOption,
      acceptedPriceVersion: calculatePriceVersion(snapshot),
      termsAcceptedAt: null,
      acceptedPolicyVersion: null,
      userId: await getValidatedUserId(request),
      createdAt: now,
      updatedAt: now,
      expiresAt: new Date(now.getTime() + BOOKING_REVIEW_TTL_MS),
    };
    await db.collection("booking_review_quotes").insertOne(quoteRecord);

    const response = NextResponse.json({
      quote: publicBookingQuote(quoteRecord, snapshot),
    });
    response.cookies.set(BOOKING_REVIEW_COOKIE, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: Math.floor(BOOKING_REVIEW_TTL_MS / 1000),
    });
    return response;
  } catch (error) {
    return errorResponse(error);
  }
}

export async function GET(request: NextRequest) {
  const db = await getDb();
  const quoteRecord = await findBookingReviewSession(request, db);
  if (!quoteRecord) {
    return NextResponse.json(
      { error: "Your booking review session was not found. Return to the property and start again.", code: "NO_SESSION" },
      { status: 404 },
    );
  }

  const sessionUserId = await getValidatedUserId(request);
  const intentOwner = resolveIntentOwner(quoteRecord);
  if (intentOwner && (!sessionUserId || !intentOwner.equals(sessionUserId))) {
    return NextResponse.json(
      {
        error: "This booking session belongs to a different account. Please log in to continue.",
        code: "BOOKING_OWNERSHIP_MISMATCH",
      },
      { status: 403 },
    );
  }

  const returnPath = buildBookingReturnPath(quoteRecord.selection);
  if (new Date(quoteRecord.expiresAt).getTime() <= Date.now()) {
    const response = NextResponse.json(
      {
        error: "Your booking review session expired. Please return to the property and start again.",
        code: "QUOTE_EXPIRED",
        returnPath,
      },
      { status: 410 },
    );
    response.cookies.set(BOOKING_REVIEW_COOKIE, "", {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 0,
    });
    return response;
  }
  try {
    const snapshot = quoteRecord.lockedSnapshot ||
      await buildAuthoritativeQuote(db, quoteRecord.selection);
    const paymentOption = validatePaymentOption(quoteRecord.paymentOption, snapshot);
    if (paymentOption !== quoteRecord.paymentOption) {
      await db.collection("booking_review_quotes").updateOne(
        { _id: quoteRecord._id },
        { $set: { paymentOption, updatedAt: new Date() } },
      );
      quoteRecord.paymentOption = paymentOption;
    }
    const quote = publicBookingQuote(quoteRecord, snapshot);
    if (!sessionUserId) {
      // Do not expose saved guest/personal details before authentication.
      return NextResponse.json({
        quote: {
          ...quote,
          guestDetails: { name: "", email: "", phone: "", specialRequests: "" },
          requiresAuth: true,
        },
      });
    }
    return NextResponse.json({ quote });
  } catch (error) {
    return errorResponse(error, returnPath);
  }
}

export async function PATCH(request: NextRequest) {
  if (!originIsValid(request)) {
    return NextResponse.json({ error: "Request origin is not allowed." }, { status: 403 });
  }

  const db = await getDb();
  const quoteRecord = await findBookingReviewSession(request, db);
  if (!quoteRecord) {
    return NextResponse.json({ error: "Your booking review session expired. Start again from the property page." }, { status: 404 });
  }
  const returnPath = buildBookingReturnPath(quoteRecord.selection);
  if (new Date(quoteRecord.expiresAt).getTime() <= Date.now()) {
    return NextResponse.json(
      { error: "Your booking review session expired. Start again from the property page.", code: "QUOTE_EXPIRED", returnPath },
      { status: 410 },
    );
  }

  const sessionUserId = await getValidatedUserId(request);
  if (!sessionUserId) {
    return NextResponse.json(
      { error: "Please log in to update your booking review.", code: "AUTH_REQUIRED" },
      { status: 401 },
    );
  }
  const intentOwner = resolveIntentOwner(quoteRecord);
  if (intentOwner && !intentOwner.equals(sessionUserId)) {
    return NextResponse.json(
      {
        error: "This booking session belongs to a different account.",
        code: "BOOKING_OWNERSHIP_MISMATCH",
      },
      { status: 403 },
    );
  }

  if (quoteRecord.bookingId || quoteRecord.lockedSnapshot) {
    return NextResponse.json(
      { error: "A payment attempt has already been prepared for this booking.", code: "CHECKOUT_STARTED" },
      { status: 409 },
    );
  }

  try {
    const body = await request.json();
    const snapshot = await buildAuthoritativeQuote(db, quoteRecord.selection);
    const update: Record<string, unknown> = { updatedAt: new Date() };
    if (body.guestDetails !== undefined) {
      update.guestDetails = sanitizeGuestDetails(body.guestDetails);
    }
    if (body.paymentOption !== undefined) {
      update.paymentOption = validatePaymentOption(body.paymentOption, snapshot);
    }
    if (body.acceptUpdatedPrice === true) {
      update.acceptedPriceVersion = calculatePriceVersion(snapshot);
    }

    await db.collection("booking_review_quotes").updateOne(
      { _id: quoteRecord._id },
      { $set: update },
    );
    const updatedRecord = { ...quoteRecord, ...update };
    return NextResponse.json({ quote: publicBookingQuote(updatedRecord, snapshot) });
  } catch (error) {
    return errorResponse(error, returnPath);
  }
}
