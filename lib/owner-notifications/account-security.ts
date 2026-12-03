/**
 * Owner Email Notification System — account & security helpers.
 *
 * Provides genuine, evidence-based security signals for the account/security
 * notifications: recognised-device detection and rate-limited failed-login
 * detection. No signal is fabricated — a new-device email is only produced when
 * a device fingerprint has genuinely not been seen for that owner before.
 */
import { createHash, randomUUID } from "crypto";
import { getDb } from "@/lib/db";
import { recordOwnerEventSafely } from "./notification-service";

const DEVICE_COLLECTION = "ownerLoginDevices";
const ATTEMPT_COLLECTION = "ownerLoginAttempts";

const FAILED_LOGIN_THRESHOLD = 5;
const FAILED_LOGIN_WINDOW_MS = 15 * 60 * 1000;

export interface LoginContext {
  ip: string;
  userAgent: string;
  deviceType: string;
  browser: string;
  operatingSystem: string;
}

function firstHeader(value: string | null): string {
  return (value || "").split(",")[0].trim();
}

export function describeDevice(userAgent: string): {
  deviceType: string;
  browser: string;
  operatingSystem: string;
} {
  const ua = userAgent.toLowerCase();
  const deviceType = /mobile|android|iphone|ipad/.test(ua) ? "Mobile" : "Desktop";
  const browser = ua.includes("edg/")
    ? "Edge"
    : ua.includes("chrome")
      ? "Chrome"
      : ua.includes("safari")
        ? "Safari"
        : ua.includes("firefox")
          ? "Firefox"
          : "Unknown";
  const operatingSystem = ua.includes("windows")
    ? "Windows"
    : ua.includes("mac os")
      ? "macOS"
      : ua.includes("android")
        ? "Android"
        : ua.includes("iphone") || ua.includes("ipad")
          ? "iOS"
          : ua.includes("linux")
            ? "Linux"
            : "Unknown";
  return { deviceType, browser, operatingSystem };
}

export function buildLoginContext(request: {
  headers: { get(name: string): string | null };
}): LoginContext {
  const ip = firstHeader(request.headers.get("x-forwarded-for")) ||
    request.headers.get("x-real-ip") ||
    "unknown";
  const userAgent = request.headers.get("user-agent") || "unknown";
  const described = describeDevice(userAgent);
  return { ip, userAgent, ...described };
}

function deviceHash(context: LoginContext): string {
  return createHash("sha256")
    .update(`${context.userAgent}|${context.deviceType}|${context.browser}|${context.operatingSystem}`)
    .digest("hex");
}

/**
 * Registers a successful login:
 *   - always emits OWNER_LOGIN_SUCCESS,
 *   - emits OWNER_NEW_DEVICE_LOGIN only when the device fingerprint is new.
 */
export async function handleSuccessfulOwnerLogin(input: {
  ownerId: string;
  context: LoginContext;
}): Promise<void> {
  const hash = deviceHash(input.context);
  const db = await getDb();
  const devices = db.collection(DEVICE_COLLECTION);
  const now = new Date();

  const existing = await devices.findOne({ ownerId: input.ownerId, deviceHash: hash });
  const isNewDevice = !existing;

  if (isNewDevice) {
    await devices.insertOne({
      ownerId: input.ownerId,
      deviceHash: hash,
      deviceType: input.context.deviceType,
      browser: input.context.browser,
      operatingSystem: input.context.operatingSystem,
      ip: input.context.ip,
      firstSeenAt: now,
      lastSeenAt: now,
    });
  } else {
    await devices.updateOne(
      { _id: existing!._id },
      { $set: { lastSeenAt: now, ip: input.context.ip } }
    );
  }

  const basePayload = {
    loginAt: now.toISOString(),
    deviceType: input.context.deviceType,
    browser: input.context.browser,
    operatingSystem: input.context.operatingSystem,
    location: input.context.ip,
    loginStatus: "Successful",
  };

  await recordOwnerEventSafely({
    eventType: "OWNER_LOGIN_SUCCESS",
    eventId: randomUUID(),
    ownerId: input.ownerId,
    payload: basePayload,
  });

  if (isNewDevice) {
    await recordOwnerEventSafely({
      eventType: "OWNER_NEW_DEVICE_LOGIN",
      eventId: `${input.ownerId}:${hash}`,
      ownerId: input.ownerId,
      payload: basePayload,
    });
  }
}

/**
 * Registers a failed login attempt and emits OWNER_SUSPICIOUS_LOGIN once the
 * rate limit for the window is reached. Emits at most once per window.
 */
export async function handleFailedOwnerLogin(input: {
  ownerId: string;
  email: string;
  context: LoginContext;
}): Promise<void> {
  const db = await getDb();
  const attempts = db.collection(ATTEMPT_COLLECTION);
  const now = new Date();

  await attempts.insertOne({
    ownerId: input.ownerId,
    email: input.email,
    ip: input.context.ip,
    success: false,
    at: now,
  });

  const windowStart = new Date(now.getTime() - FAILED_LOGIN_WINDOW_MS);
  const failures = await attempts.countDocuments({
    ownerId: input.ownerId,
    success: false,
    at: { $gte: windowStart },
  });

  if (failures >= FAILED_LOGIN_THRESHOLD) {
    const bucket = Math.floor(now.getTime() / FAILED_LOGIN_WINDOW_MS);
    await recordOwnerEventSafely({
      eventType: "OWNER_SUSPICIOUS_LOGIN",
      eventId: `${input.ownerId}:${bucket}`,
      ownerId: input.ownerId,
      payload: {
        loginAt: now.toISOString(),
        deviceType: input.context.deviceType,
        browser: input.context.browser,
        operatingSystem: input.context.operatingSystem,
        location: input.context.ip,
        loginStatus: "Blocked after repeated failures",
        reason: `${failures} failed login attempts within 15 minutes`,
        notes: "If this was not you, reset your password immediately.",
      },
    });
  }
}

export async function clearFailedLoginAttempts(ownerId: string): Promise<void> {
  const db = await getDb();
  await db.collection(ATTEMPT_COLLECTION).deleteMany({ ownerId, success: false });
}
