import crypto from "crypto";
import { EncryptedAccountNumber } from "./types";
import { getEncryptionConfig } from "./config";

function getKeyBuffer(keyStr: string): Buffer {
  if (keyStr.length === 64 && /^[0-9a-fA-F]+$/.test(keyStr)) {
    return Buffer.from(keyStr, "hex");
  }
  if (keyStr.length === 32) {
    return Buffer.from(keyStr, "utf8");
  }
  // SHA-256 fallback to derive a strict 32-byte buffer
  return crypto.createHash("sha256").update(keyStr).digest();
}

/**
 * Encrypts an account number using AES-256-GCM with a fresh random 12-byte IV,
 * a 16-byte authentication tag, and AAD bound to the owner ID and account version.
 */
export function encryptAccountNumber(
  accountNumber: string,
  ownerId: string,
  version: number
): EncryptedAccountNumber {
  const config = getEncryptionConfig();
  if (!config.isConfigured || !config.key) {
    throw new Error("Bank account encryption key is not configured.");
  }

  const keyBuffer = getKeyBuffer(config.key);
  const iv = crypto.randomBytes(12); // standard 96-bit nonce for GCM

  const cipher = crypto.createCipheriv("aes-256-gcm", keyBuffer, iv);

  // Bind Associated Authenticated Data (AAD) to prevent ciphertext relocation across accounts or owners
  const aad = Buffer.from(`OWNER:${ownerId}:VER:${version}`, "utf8");
  cipher.setAAD(aad);

  let ciphertext = cipher.update(accountNumber, "utf8", "hex");
  ciphertext += cipher.final("hex");

  const authTag = cipher.getAuthTag();

  return {
    ciphertext,
    iv: iv.toString("hex"),
    authTag: authTag.toString("hex"),
    keyVersion: config.keyVersion,
    algorithm: "aes-256-gcm",
  };
}

/**
 * Decrypts an account number using AES-256-GCM, verifying the auth tag and AAD.
 * Throws an error if any data has been tampered with or if decryption fails.
 */
export function decryptAccountNumber(
  encrypted: EncryptedAccountNumber,
  ownerId: string,
  version: number
): string {
  const config = getEncryptionConfig();
  if (!config.isConfigured || !config.key) {
    throw new Error("Bank account encryption key is not configured.");
  }

  const keyBuffer = getKeyBuffer(config.key);
  const iv = Buffer.from(encrypted.iv, "hex");
  const authTag = Buffer.from(encrypted.authTag, "hex");

  const decipher = crypto.createDecipheriv("aes-256-gcm", keyBuffer, iv);
  decipher.setAuthTag(authTag);

  const aad = Buffer.from(`OWNER:${ownerId}:VER:${version}`, "utf8");
  decipher.setAAD(aad);

  let plaintext = decipher.update(encrypted.ciphertext, "hex", "utf8");
  plaintext += decipher.final("utf8");

  return plaintext;
}
