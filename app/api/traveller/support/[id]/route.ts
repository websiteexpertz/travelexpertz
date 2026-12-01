import { NextRequest, NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getDb } from "@/lib/db";
import { getUserFromRequest } from "@/lib/middleware/auth";

export const dynamic = "force-dynamic";

const COLLECTION = "traveller_support_tickets";
const STATUS_FLOW: Record<string, string[]> = {
  open: ["in_progress", "resolved", "closed"],
  in_progress: ["resolved", "closed"],
  resolved: ["closed", "open"],
  closed: ["open"],
};

async function getOwnedTicket(request: NextRequest, id: string) {
  const user = getUserFromRequest(request);
  if (!user) {
    return { error: NextResponse.json({ error: "Not authenticated" }, { status: 401 }) };
  }
  if (!id || !ObjectId.isValid(id)) {
    return { error: NextResponse.json({ error: "Invalid ticket id" }, { status: 400 }) };
  }
  const db = await getDb();
  const ticket = await db.collection(COLLECTION).findOne({ _id: new ObjectId(id) });
  if (!ticket) {
    return { error: NextResponse.json({ error: "Ticket not found" }, { status: 404 }) };
  }
  const ownerMatch =
    String(ticket.userId || "") === String(user.userId) ||
    (ticket.userId instanceof ObjectId && ticket.userId.equals(new ObjectId(user.userId)));
  if (!ownerMatch) {
    return { error: NextResponse.json({ error: "You can only access your own tickets" }, { status: 403 }) };
  }
  return { user, ticket, db };
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await Promise.resolve(context.params);
    const result = await getOwnedTicket(request, id);
    if ("error" in result && result.error) return result.error;
    const { ticket } = result as { ticket: any };

    return NextResponse.json({
      ticket: {
        _id: ticket._id,
        ticketNumber: ticket.ticketNumber,
        subject: ticket.subject,
        category: ticket.category,
        priority: ticket.priority,
        status: ticket.status,
        bookingReference: ticket.bookingReference || null,
        messages: Array.isArray(ticket.messages) ? ticket.messages : [],
        createdAt: ticket.createdAt,
        updatedAt: ticket.updatedAt,
      },
    });
  } catch (error) {
    console.error("Support ticket detail error:", error);
    return NextResponse.json({ error: "Failed to load ticket" }, { status: 500 });
  }
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await Promise.resolve(context.params);
    const result = await getOwnedTicket(request, id);
    if ("error" in result && result.error) return result.error;
    const { user, ticket, db } = result as { user: any; ticket: any; db: any };

    const body = await request.json().catch(() => ({}));
    const message = String(body.message || "").trim();
    if (!message) {
      return NextResponse.json({ error: "Message is required" }, { status: 400 });
    }

    // Allow a status transition request alongside a reply.
    const requestedStatus = String(body.status || "").trim();
    const updates: Record<string, unknown> = {
      $push: {
        messages: {
          sender: "user",
          senderId: user.userId,
          message: message.slice(0, 5000),
          createdAt: new Date(),
        },
      },
      $set: {
        lastMessage: message.slice(0, 140),
        updatedAt: new Date(),
      },
    };

    if (requestedStatus && requestedStatus !== ticket.status) {
      const allowed = STATUS_FLOW[ticket.status] || [];
      if (!allowed.includes(requestedStatus)) {
        return NextResponse.json(
          { error: `Cannot move ticket from ${ticket.status} to ${requestedStatus}` },
          { status: 400 }
        );
      }
      (updates.$set as any).status = requestedStatus;
    } else if (ticket.status === "resolved" || ticket.status === "closed") {
      (updates.$set as any).status = "open";
    }

    await db.collection(COLLECTION).updateOne({ _id: ticket._id }, updates);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Support ticket reply error:", error);
    return NextResponse.json({ error: "Failed to send reply" }, { status: 500 });
  }
}
