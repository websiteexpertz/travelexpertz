import { ObjectId } from "mongodb";
import { getDb } from "@/lib/db";
import { BankAuditLog } from "./types";

const SENSITIVE_KEYS = [
  "otp",
  "otphmac",
  "secret",
  "password",
  "token",
  "accountnumber",
  "ciphertext",
  "key",
  "authkey",
  "clientsecret",
  "apikey",
];

function sanitizeMetadata(data?: Record<string, unknown>): Record<string, unknown> {
  if (!data) return {};
  const cleaned: Record<string, unknown> = {};

  for (const [k, v] of Object.entries(data)) {
    const lowerKey = k.toLowerCase().replace(/[-_]/g, "");
    if (SENSITIVE_KEYS.some((s) => lowerKey.includes(s))) {
      cleaned[k] = "[REDACTED]";
    } else if (v && typeof v === "object" && !Array.isArray(v) && !(v instanceof Date) && !(v instanceof ObjectId)) {
      cleaned[k] = sanitizeMetadata(v as Record<string, unknown>);
    } else {
      cleaned[k] = v;
    }
  }

  return cleaned;
}

export async function logBankAuditEvent(
  ownerId: ObjectId,
  actorId: string,
  action: BankAuditLog["action"],
  metadata?: Record<string, unknown>,
  bankAccountId?: ObjectId,
  accountVersion?: number
): Promise<void> {
  try {
    const db = await getDb();
    const col = db.collection<BankAuditLog>("owner_bank_audit_logs");

    await col.insertOne({
      ownerId,
      actorId,
      action,
      bankAccountId,
      accountVersion,
      metadata: sanitizeMetadata(metadata),
      createdAt: new Date(),
    });
  } catch (err) {
    // Fail safe: audit log failure should not crash the transaction, but must be logged
    console.error("[BANK_AUDIT] Failed to record bank audit event:", err);
  }
}
