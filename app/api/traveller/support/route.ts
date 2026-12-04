import { NextRequest, NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getDb } from "@/lib/db";
import { getUserFromRequest } from "@/lib/middleware/auth";
import { resolveTravellerById } from "@/lib/traveller-notifications/recipient-resolver";
import { emitTravellerSupportTicketCreated } from "@/lib/traveller-notifications/integrations";

export const dynamic = "force-dynamic";

const COLLECTION = "traveller_support_tickets";

const STATUS_FLOW: Record<string, string[]> = {
  open: ["in_progress", "resolved", "closed"],
  in_progress: ["resolved", "closed"],
  resolved: ["closed", "open"],
  closed: ["open"],
};

export async function GET(request: NextRequest) {
  try {
    const user = getUserFromRequest(request);
    if (!user) {
      return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    }

    const db = await getDb();
    const tickets = await db
      .collection(COLLECTION)
      .find({ userId: new ObjectId(user.userId) })
      .sort({ updatedAt: -1, createdAt: -1 })
      .limit(100)
      .toArray();

    return NextResponse.json({
      tickets: tickets.map((t: any) => ({
        _id: t._id,
        ticketNumber: t.ticketNumber,
        subject: t.subject,
        category: t.category,
        priority: t.priority,
        status: t.status,
        bookingReference: t.bookingReference || null,
        lastMessage: t.lastMessage || null,
        messageCount: Array.isArray(t.messages) ? t.messages.length : 0,
        createdAt: t.createdAt,
        updatedAt: t.updatedAt,
      })),
    });
  } catch (error) {
    console.error("Support tickets list error:", error);
    return NextResponse.json({ error: "Failed to load support tickets" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = getUserFromRequest(request);
    if (!user) {
      return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    }

    const body = await request.json().catch(() => ({}));
    const subject = String(body.subject || "").trim();
    const category = String(body.category || "general").trim();
    const priority = String(body.priority || "normal").trim();
    const message = String(body.message || body.description || "").trim();
    const bookingReference = String(body.bookingReference || "").trim();

    if (!subject || subject.length < 4) {
      return NextResponse.json({ error: "Subject must be at least 4 characters" }, { status: 400 });
    }
    if (!message || message.length < 10) {
      return NextResponse.json({ error: "Please describe your issue (at least 10 characters)" }, { status: 400 });
    }

    const db = await getDb();
    const ticketNumber = `TKT-${Date.now().toString(36).toUpperCase()}-${Math.random()
      .toString(36)
      .substring(2, 6)
      .toUpperCase()}`;

    const now = new Date();
    const doc = {
      userId: new ObjectId(user.userId),
      ticketNumber,
      subject: subject.slice(0, 160),
      category,
      priority: ["low", "normal", "high", "urgent"].includes(priority) ? priority : "normal",
      status: "open",
      bookingReference: bookingReference || null,
      lastMessage: message.slice(0, 140),
      messages: [
        {
          sender: "user",
          senderId: user.userId,
          message: message.slice(0, 5000),
          createdAt: now,
        },
      ],
      createdAt: now,
      updatedAt: now,
    };

    const result = await db.collection(COLLECTION).insertOne(doc);

    try {
      const resolution = await resolveTravellerById(user.userId);
      if (resolution.ok && resolution.recipient) {
        await emitTravellerSupportTicketCreated({
          travellerEmail: resolution.recipient.email,
          supportTicketId: String(result.insertedId),
          ticketNumber,
          subject: doc.subject,
          category: doc.category,
          priority: doc.priority,
          bookingReference: doc.bookingReference || undefined,
        });
      }
    } catch (travellerNotifyErr) {
      console.error("Traveller support-ticket notification emit failed:", travellerNotifyErr);
    }

    return NextResponse.json({
      success: true,
      ticket: {
        _id: result.insertedId,
        ticketNumber,
        status: "open",
        createdAt: now,
      },
    });
  } catch (error) {
    console.error("Create support ticket error:", error);
    return NextResponse.json({ error: "Failed to create support ticket" }, { status: 500 });
  }
}
