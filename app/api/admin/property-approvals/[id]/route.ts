import { NextRequest, NextResponse } from "next/server";
import { MongoClient, ObjectId } from "mongodb";
import { requireAdmin } from "@/lib/admin-auth";
import {
  emitPropertyApproved,
  emitPropertyRejected,
} from "@/lib/owner-notifications/integrations";
import { recordOwnerEventSafely } from "@/lib/owner-notifications/notification-service";

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const unauthorized = requireAdmin(req);
  if (unauthorized) return unauthorized;

  let client: MongoClient | null = null;
  try {
    const { id } = await params;
    client = new MongoClient(process.env.MONGODB_URI || "mongodb://localhost:27017");
    await client.connect();
    const db = client.db("travelexpertz");
    const collection = db.collection("ownerproperties");

    const { status, rejectionReason, notes } = await req.json();

    const updateData: any = {
      status,
      active: status === "approved",
      approvedAt: new Date(),
      approvalNotes: notes,
    };

    if (status === "rejected" && rejectionReason) {
      updateData.rejectionReason = rejectionReason;
    }

    const result = await collection.findOneAndUpdate(
      { _id: new ObjectId(id) },
      { $set: updateData },
      { returnDocument: "after" }
    );

    // mongodb driver v7 returns the document directly; older versions wrap it
    // in { value }. Support both shapes.
    const updatedProperty =
      (result as { value?: unknown } | null)?.value ?? result;

    if (!updatedProperty) {
      return NextResponse.json(
        { error: "Property not found" },
        { status: 404 }
      );
    }

    // Notify the owner of the approval/rejection decision. Fire-safe: a
    // notification failure must never affect the administrative action.
    if (status === "approved" || status === "rejected") {
      try {
        const property = updatedProperty as {
          ownerId?: unknown;
          name?: string;
        };
        const ownerId = property.ownerId ? String(property.ownerId) : "";
        if (ownerId) {
          if (status === "approved") {
            await emitPropertyApproved({
              ownerId,
              propertyId: id,
              propertyName: property.name,
              transitionId: `${Date.now()}`,
            });
          } else {
            await emitPropertyRejected({
              ownerId,
              propertyId: id,
              propertyName: property.name,
              reason: rejectionReason,
              transitionId: `${Date.now()}`,
            });
          }
        }
      } catch (notifyError) {
        console.error(
          "[Admin Property Approvals] Notification dispatch failed:",
          notifyError
        );
      }
    }

    // Additional genuine lifecycle transitions supported by this endpoint.
    const statusEventMap: Record<string, string> = {
      under_review: "PROPERTY_UNDER_REVIEW",
      pending: "PROPERTY_UNDER_REVIEW",
      published: "PROPERTY_PUBLISHED",
      unpublished: "PROPERTY_UNPUBLISHED",
      inactive: "PROPERTY_UNPUBLISHED",
      suspended: "PROPERTY_SUSPENDED",
      changes_required: "PROPERTY_CHANGES_REQUIRED",
      reactivated: "PROPERTY_REACTIVATED",
    };
    const mappedEvent = statusEventMap[String(status || "").toLowerCase()];
    // Approval in this workflow also publishes the property (active=true).
    const approvedAlsoPublishes = status === "approved";
    if (mappedEvent || approvedAlsoPublishes) {
      try {
        const property = updatedProperty as {
          ownerId?: unknown;
          name?: string;
        };
        const ownerId = property.ownerId ? String(property.ownerId) : "";
        if (ownerId) {
          const events = [
            ...(mappedEvent ? [mappedEvent] : []),
            ...(approvedAlsoPublishes ? ["PROPERTY_PUBLISHED"] : []),
          ];
          for (const eventType of events) {
            await recordOwnerEventSafely({
              eventType: eventType as never,
              eventId: `${id}:${eventType}:${updateData.approvedAt.getTime()}`,
              ownerId,
              propertyId: id,
              payload: {
                propertyName: property.name,
                status: String(status),
                reason: rejectionReason || notes || undefined,
              },
            });
          }
        }
      } catch (notifyError) {
        console.error(
          "[Admin Property Approvals] Lifecycle notification dispatch failed:",
          notifyError
        );
      }
    }

    return NextResponse.json({
      message: `Property ${status} successfully`,
      property: updatedProperty,
    });
  } catch (error: any) {
    console.error("Error updating property:", error);
    return NextResponse.json(
      { error: error.message },
      { status: 500 }
    );
  } finally {
    if (client) await client.close();
  }
}

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const unauthorized = requireAdmin(req);
  if (unauthorized) return unauthorized;

  let client: MongoClient | null = null;
  try {
    const { id } = await params;
    client = new MongoClient(process.env.MONGODB_URI || "mongodb://localhost:27017");
    await client.connect();
    const db = client.db("travelexpertz");
    const collection = db.collection("ownerproperties");

    const property = await collection.findOne({ _id: new ObjectId(id) });

    if (!property) {
      return NextResponse.json(
        { error: "Property not found" },
        { status: 404 }
      );
    }

    return NextResponse.json(property);
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message },
      { status: 500 }
    );
  } finally {
    if (client) await client.close();
  }
}
