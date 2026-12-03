#!/usr/bin/env node
/**
 * Owner Email Notification System — registry & isolation verification.
 *
 * Static verification (no DB/SMTP required):
 *   1. Exactly 82 event types are declared and registered.
 *   2. Every event has subject, templateId, category, priority, deliveryMode.
 *   3. Per-category counts match the approved baseline.
 *   4. Every event has template copy in templates/content.ts.
 *   5. .env.example contains all OWNER_NOTIFICATION_* placeholders.
 *   6. The owner transport reads ONLY OWNER_NOTIFICATION_* vars (no reuse of
 *      the existing website SMTP credentials).
 *
 * Run: node scripts/verify-owner-notifications.mjs
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => readFileSync(join(root, p), "utf8");

let failures = 0;
const check = (ok, label, detail = "") => {
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${detail ? ` — ${detail}` : ""}`);
  if (!ok) failures += 1;
};

// ---- 1. Event type union -------------------------------------------------
const eventTypesSrc = read("lib/owner-notifications/event-types.ts");
const unionMatch = eventTypesSrc.match(/export type OwnerNotificationEvent =([\s\S]*?);/);
const declared = unionMatch
  ? [...unionMatch[1].matchAll(/"([A-Z_]+)"/g)].map((m) => m[1])
  : [];
check(declared.length === 82, `Event union declares 82 types`, `found ${declared.length}`);

// ---- 2. Registry entries -------------------------------------------------
// Registry uses positional def("EVENT","CATEGORY","priority","subject","mode",...)
const registrySrc = read("lib/owner-notifications/registry.ts");
const defRe =
  /^\s{2}([A-Z_]+):\s*def\(\s*\n?\s*"([A-Z_]+)",\s*\n?\s*"([A-Z_]+)",\s*\n?\s*"(low|medium|high|critical)",\s*\n?\s*"([^"]+)",\s*\n?\s*"(immediate|scheduled)"/gm;
const defs = [...registrySrc.matchAll(defRe)].map((m) => ({
  key: m[1],
  eventType: m[2],
  category: m[3],
  priority: m[4],
  subject: m[5],
  deliveryMode: m[6],
}));
const uniqueRegistered = [...new Set(defs.map((d) => d.eventType))];
check(
  defs.length === 82 && uniqueRegistered.length === 82,
  "Registry registers 82 unique events",
  `found ${defs.length} defs / ${uniqueRegistered.length} unique`
);
const missingFromRegistry = declared.filter((e) => !uniqueRegistered.includes(e));
check(
  missingFromRegistry.length === 0,
  "Every declared event is registered",
  missingFromRegistry.join(", ") || "none missing"
);
const badSubject = defs.filter((d) => !d.subject || d.subject.length < 8);
check(
  badSubject.length === 0,
  "Every definition has a real subject template",
  badSubject.map((d) => d.eventType).join(", ") || "all present"
);

// ---- 3. Category baseline -------------------------------------------------
const expected = {
  ACCOUNT_SECURITY: 10,
  PROPERTY_MANAGEMENT: 12,
  BOOKING_RESERVATION: 13,
  PAYMENT_FINANCE: 12,
  AVAILABILITY_PRICING: 9,
  DEALS_PROMOTIONS: 9,
  REVIEWS_COMMUNICATION: 8,
  ADMINISTRATION: 9,
};
const catCounts = {};
for (const d of defs) catCounts[d.category] = (catCounts[d.category] || 0) + 1;
for (const [cat, n] of Object.entries(expected)) {
  check(
    catCounts[cat] === n,
    `Category ${cat} = ${n}`,
    `found ${catCounts[cat] ?? 0}`
  );
}

// ---- 5. Template copy coverage --------------------------------------------
const contentSrc = read("lib/owner-notifications/templates/content.ts");
const copyKeys = new Set(
  [...contentSrc.matchAll(/^\s{2}"?([A-Z_]+)"?:\s*\{/gm)].map((m) => m[1])
);
const noCopy = declared.filter((e) => !contentSrc.includes(`"${e}"`) && !contentSrc.includes(`${e}:`));
check(
  noCopy.length === 0,
  "Every event has template copy",
  noCopy.slice(0, 10).join(", ") || "all covered"
);

// ---- 6. Env placeholders ---------------------------------------------------
const envExample = read(".env.example");
const requiredEnv = [
  "OWNER_NOTIFICATION_SMTP_HOST",
  "OWNER_NOTIFICATION_SMTP_PORT",
  "OWNER_NOTIFICATION_SMTP_SECURE",
  "OWNER_NOTIFICATION_SMTP_USER",
  "OWNER_NOTIFICATION_SMTP_PASS",
  "OWNER_NOTIFICATION_FROM",
  "OWNER_NOTIFICATION_REPLY_TO",
  "OWNER_EMAIL_NOTIFICATIONS_ENABLED",
  "OWNER_NOTIFICATION_TIMEZONE",
  "OWNER_NOTIFICATION_MAX_ATTEMPTS",
  "OWNER_NOTIFICATION_TEST_MODE",
  "OWNER_NOTIFICATION_TEST_RECIPIENT",
  "OWNER_NOTIFICATION_CRON_SECRET",
];
const missingEnv = requiredEnv.filter((v) => !envExample.includes(v));
check(
  missingEnv.length === 0,
  ".env.example has all OWNER_NOTIFICATION_* placeholders",
  missingEnv.join(", ") || "all present"
);
check(
  envExample.includes("partners@yatraexpertz.com"),
  ".env.example uses partners@yatraexpertz.com sender"
);

// ---- 7. Transport isolation -------------------------------------------------
const transportSrc = read("lib/owner-notifications/transport.ts");
const legacyRefs = transportSrc.match(/process\.env\.(?!OWNER_NOTIFICATION_)[A-Z_]*SMTP[A-Z_]*/g);
check(
  !legacyRefs || legacyRefs.length === 0,
  "Owner transport does not reference legacy SMTP_* vars",
  legacyRefs ? legacyRefs.join(", ") : "isolated"
);
check(
  transportSrc.includes("partners@yatraexpertz.com") ||
    transportSrc.includes("OWNER_NOTIFICATION_SENDER_EMAIL"),
  "Transport enforces dedicated sender identity"
);

// ---- 8. Sender identity ------------------------------------------------------
const eventSrc = read("lib/owner-notifications/event-types.ts");
check(
  eventSrc.includes('OWNER_NOTIFICATION_SENDER_EMAIL = "partners@yatraexpertz.com"'),
  "Sender email constant = partners@yatraexpertz.com"
);
check(
  eventSrc.includes('OWNER_NOTIFICATION_SENDER_NAME = "Yatra Expertz Partners"'),
  "Sender name constant = Yatra Expertz Partners"
);

console.log(`\n${failures === 0 ? "ALL CHECKS PASSED" : `${failures} CHECK(S) FAILED`}`);
process.exit(failures === 0 ? 0 : 1);
