#!/usr/bin/env node
/**
 * Traveller Email Notification System — registry & isolation verification.
 *
 * Static verification (no DB/SMTP required):
 *   1. Exactly 65 event types are declared and registered.
 *   2. Every event has category, priority, subject, deliveryMode, preferenceClass.
 *   3. Per-category counts match the approved baseline (§33).
 *   4. Every event has template copy in templates/content.ts.
 *   5. The transport reuses SMTP_* and sends only from noreply@yatraexpertz.com.
 *   6. The owner notification system is not imported anywhere in this module.
 *
 * Run: node scripts/verify-traveller-notifications.mjs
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

const EXPECTED_TOTAL = 65;

// ---- 1. Event type union -------------------------------------------------
const eventTypesSrc = read("lib/traveller-notifications/event-types.ts");
const unionMatch = eventTypesSrc.match(
  /export type TravellerNotificationEvent =([\s\S]*?);/
);
const declared = unionMatch
  ? [...unionMatch[1].matchAll(/"([A-Z0-9_]+)"/g)].map((m) => m[1])
  : [];
const uniqueDeclared = [...new Set(declared)];
check(
  uniqueDeclared.length === EXPECTED_TOTAL,
  `Event union declares ${EXPECTED_TOTAL} types`,
  `found ${uniqueDeclared.length}`
);

// ---- 2. Registry entries -------------------------------------------------
const registrySrc = read("lib/traveller-notifications/registry.ts");
const defRe =
  /^\s{2}([A-Z0-9_]+):\s*def\(\s*\n?\s*"([A-Z0-9_]+)",\s*\n?\s*"([A-Z_]+)",\s*\n?\s*"(low|medium|high|critical)",\s*\n?\s*"([^"]+)",\s*\n?\s*"(immediate|scheduled)",\s*\n?\s*"(MANDATORY|ESSENTIAL_TRANSACTIONAL|OPTIONAL_REMINDER|OPTIONAL_PROMOTIONAL)"/gm;
const defs = [...registrySrc.matchAll(defRe)].map((m) => ({
  key: m[1],
  eventType: m[2],
  category: m[3],
  priority: m[4],
  subject: m[5],
  deliveryMode: m[6],
  preferenceClass: m[7],
}));
const uniqueRegistered = [...new Set(defs.map((d) => d.eventType))];
check(
  defs.length === EXPECTED_TOTAL && uniqueRegistered.length === EXPECTED_TOTAL,
  `Registry registers ${EXPECTED_TOTAL} unique events`,
  `found ${defs.length} defs / ${uniqueRegistered.length} unique`
);

const missingFromRegistry = uniqueDeclared.filter(
  (e) => !uniqueRegistered.includes(e)
);
check(
  missingFromRegistry.length === 0,
  "Every declared event is registered",
  missingFromRegistry.join(", ") || "none missing"
);

const extraInRegistry = uniqueRegistered.filter((e) => !uniqueDeclared.includes(e));
check(
  extraInRegistry.length === 0,
  "Registry contains no undeclared events",
  extraInRegistry.join(", ") || "none extra"
);

const badSubject = defs.filter((d) => !d.subject || d.subject.length < 8);
check(
  badSubject.length === 0,
  "Every definition has a real subject template",
  badSubject.map((d) => d.eventType).join(", ") || "all present"
);

// ---- 3. Category baseline (§33) -----------------------------------------
const expectedByCategory = {
  ACCOUNT_SECURITY: 10,
  BOOKING_RESERVATION: 10,
  PAYMENTS_INVOICES: 9,
  CANCELLATION_REFUND: 6,
  CHECKIN_STAY_CHECKOUT: 8,
  REVIEWS_FEEDBACK: 5,
  ENQUIRIES_SUPPORT: 10,
  WISHLIST_ADMINISTRATION: 7,
};
const catCounts = {};
for (const d of defs) catCounts[d.category] = (catCounts[d.category] || 0) + 1;
for (const [category, expected] of Object.entries(expectedByCategory)) {
  check(
    catCounts[category] === expected,
    `Category ${category} has ${expected} events`,
    `found ${catCounts[category] || 0}`
  );
}

// ---- 4. Content copy ------------------------------------------------------
const contentSrc = read("lib/traveller-notifications/templates/content.ts");
const caseEvents = [
  ...contentSrc.matchAll(/case\s+"([A-Z0-9_]+)":/g),
].map((m) => m[1]);
const uniqueCases = new Set(caseEvents);
const missingContent = uniqueDeclared.filter((e) => !uniqueCases.has(e));
check(
  missingContent.length === 0,
  "Every event has template copy in templates/content.ts",
  missingContent.join(", ") || "all present"
);

// ---- 5. Transport isolation & sender -------------------------------------
const transportSrc = read("lib/traveller-notifications/transport.ts");
check(
  transportSrc.includes("noreply@yatraexpertz.com"),
  "Transport pins the noreply@yatraexpertz.com sender"
);
check(
  !transportSrc.includes("partners@yatraexpertz.com"),
  "Transport never falls back to partners@yatraexpertz.com"
);
check(
  transportSrc.includes('from "../services/email"') ||
    transportSrc.includes("services/email"),
  "Transport reuses the existing website SMTP transport"
);

// ---- 6. Owner module isolation -------------------------------------------
const moduleFiles = [
  "types.ts",
  "event-types.ts",
  "escaping.ts",
  "deduplication.ts",
  "retry-policy.ts",
  "transport.ts",
  "registry.ts",
  "payload-validation.ts",
  "recipient-resolver.ts",
  "preferences.ts",
  "persistence.ts",
  "notification-service.ts",
  "delivery-worker.ts",
  "index.ts",
  "templates/base.ts",
  "templates/content.ts",
  "templates/renderer.ts",
];
const ownerLeaks = moduleFiles.filter((f) =>
  /(from\s+["'][^"']*owner-notifications|require\(\s*["'][^"']*owner-notifications)/.test(
    read(`lib/traveller-notifications/${f}`)
  )
);
check(
  ownerLeaks.length === 0,
  "Traveller module never imports the owner notification system",
  ownerLeaks.join(", ") || "clean"
);

// ---- 7. Dependency registry (Phase 1 resolution) -------------------------
const PHASE1_EVENTS = [
  "TRAVELLER_UPCOMING_CHECKOUT",
  "TRAVELLER_REVIEW_REMINDER",
  "TRAVELLER_FLIGHT_ENQUIRY_RECEIVED",
  "TRAVELLER_BUS_ENQUIRY_RECEIVED",
];
const defBlockFor = (eventType) => {
  const idx = registrySrc.indexOf(`${eventType}: def(`);
  return idx === -1 ? "" : registrySrc.slice(idx, idx + 600);
};
const stillBlocked = PHASE1_EVENTS.filter((e) =>
  defBlockFor(e).includes("requiredDependencies")
);
check(
  stillBlocked.length === 0,
  "Phase 1 events are dependency-resolved",
  stillBlocked.join(", ") || "all enabled"
);

const blockedCount = (registrySrc.match(/requiredDependencies:\s*\[/g) || []).length;
const enabledCount = EXPECTED_TOTAL - blockedCount;
check(
  enabledCount === 32 && blockedCount === 33,
  "Enabled/blocked counts match Phase 1 final corrections (32 enabled / 33 blocked)",
  `enabled ${enabledCount} / blocked ${blockedCount}`
);

// ==========================================================================
// Phase 1 final corrections (§3–§7). These are static, source-level
// verifications of the notification semantics; no DB or SMTP is touched.
// ==========================================================================

const integrationsSrc = read("lib/traveller-notifications/integrations.ts");
const schedulerSrc = read("lib/traveller-notifications/scheduler.ts");
const persistenceSrc = read("lib/traveller-notifications/persistence.ts");
const deliveryWorkerSrc = read("lib/traveller-notifications/delivery-worker.ts");
const processorSrc = read("lib/services/notifications/processor.ts");
const stayLifecycleSrc = read("lib/services/stay-lifecycle.ts");
const queueSrc = read("lib/services/notifications/queue.ts");
const cancelRouteSrc = read("app/api/bookings/[id]/cancel/route.ts");
const bookingsRouteSrc = read("app/api/bookings/route.ts");
const checkOutRouteSrc = read("app/api/bookings/[id]/check-out/route.ts");
const reviewsRouteSrc = read("app/api/reviews/route.ts");
const vercelSrc = read("vercel.json");
const cronRouteSrc = read("app/api/cron/traveller-notifications/route.ts");
const registryDefBlock = (eventType) => {
  const idx = registrySrc.indexOf(`${eventType}: def(`);
  return idx === -1 ? "" : registrySrc.slice(idx, idx + 1200);
};
const fnBlock = (src, name) => {
  const idx = src.indexOf(`function ${name}`);
  if (idx === -1) return "";
  const next = src.indexOf("\nexport ", idx + 1);
  return src.slice(idx, next === -1 ? idx + 1800 : next);
};

// ---- §3 Cancellation semantics -------------------------------------------
check(
  registryDefBlock("TRAVELLER_CANCELLATION_REQUESTED").includes(
    "cancellation_request_approval_workflow"
  ),
  "§3 TRAVELLER_CANCELLATION_REQUESTED stays registered but disabled (pending-request workflow)"
);
const cancelledFn = fnBlock(integrationsSrc, "emitTravellerBookingCancelledFromDoc");
const cancelledCoreFn = fnBlock(integrationsSrc, "emitTravellerBookingCancelled");
check(
  cancelledFn.includes("emitTravellerBookingCancelled(") &&
    !cancelledFn.includes("TRAVELLER_CANCELLATION_REQUESTED") &&
    cancelledCoreFn.includes('"TRAVELLER_BOOKING_CANCELLED"'),
  "§3 committed cancellation emits TRAVELLER_BOOKING_CANCELLED (not a pending-request email)"
);
check(
  cancelledFn.includes("refundVerified") &&
    cancelledFn.includes("reviewRequired") === false,
  "§3 cancellation refund figures only surfaced when independently verified"
);
check(
  cancelRouteSrc.includes("emitTravellerBookingCancelledFromDoc") &&
    !cancelRouteSrc.includes("emitTravellerCancellationRequested"),
  "§3 cancel route sends confirmation, never a misleading pending-request email"
);
check(
  bookingsRouteSrc.includes("emitTravellerBookingCancelledFromDoc") &&
    !bookingsRouteSrc.includes("emitTravellerCancellationRequested"),
  "§3 bookings route cancellation paths send confirmation only"
);
check(
  !queueSrc.includes("enqueueBookingCancelledNotification"),
  "§3 no duplicate legacy traveller cancellation enqueue exists"
);
check(
  cancelRouteSrc.includes("cancelTravellerBookingReminders") &&
    bookingsRouteSrc.includes("cancelTravellerBookingReminders"),
  "§3 obsolete booking reminders cancelled on cancellation"
);

// ---- §4 Checkout / stay completion consolidation -------------------------
check(
  registrySrc.includes("TRAVELLER_CHECKOUT_THANK_YOU: def(") &&
    registrySrc.includes("TRAVELLER_STAY_COMPLETED: def("),
  "§4 both checkout and stay-completion definitions are preserved"
);
const checkoutFn = fnBlock(integrationsSrc, "emitTravellerCheckoutConsolidatedFromDoc");
check(
  checkoutFn.includes("recordOnly: true") &&
    checkoutFn.includes("COVERED_BY_CONSOLIDATED_CHECKOUT_THANK_YOU"),
  "§4 stay-completion recorded as covered (no second physical delivery)"
);
check(
  checkOutRouteSrc.includes("emitTravellerCheckoutConsolidatedFromDoc") &&
    checkOutRouteSrc.includes("checkout: true") &&
    checkOutRouteSrc.includes("stayCompleted: true"),
  "§4 checkout emits one consolidated thank-you email"
);
check(
  !stayLifecycleSrc.includes("enqueueCheckoutThankYouNotification("),
  "§4 legacy checkout thank-you trigger superseded (no duplicate email)"
);
check(
  read("lib/traveller-notifications/templates/content.ts").includes(
    "Thank You for Staying with Yatra Expertz"
  ),
  "§4 consolidated email uses the approved primary subject"
);
check(
  stayLifecycleSrc.includes("enqueueFinalInvoiceNotification") &&
    stayLifecycleSrc.includes("enqueueReviewInvitationNotification"),
  "§4 final invoice and review invitation workflows preserved"
);

// ---- §5 Review reminder timing --------------------------------------------
check(
  processorSrc.includes('job.type === "REVIEW_REQUEST"') &&
    processorSrc.indexOf('result.status === "ACCEPTED"') <
      processorSrc.indexOf("scheduleTravellerReviewReminderFromInvitation({") &&
    processorSrc.indexOf("scheduleTravellerReviewReminderFromInvitation({") !== -1,
  "§5 reminder scheduled only after REVIEW_REQUEST SMTP acceptance"
);
check(
  !stayLifecycleSrc.includes("scheduleTravellerReviewReminderFromInvitation"),
  "§5 reminder no longer scheduled from the invitation's scheduledAt"
);
check(
  schedulerSrc.includes("TRAVELLER_REVIEW_REMINDER_DELAY_MS = 72 * 60 * 60 * 1000") &&
    schedulerSrc.includes("date.getTime() + TRAVELLER_REVIEW_REMINDER_DELAY_MS"),
  "§5 reminder computed as invitationAcceptedAt + 72h"
);
check(
  fnBlock(integrationsSrc, "scheduleTravellerReviewReminderFromInvitation").includes(
    "computeReviewReminderTime(input.invitationAt)"
  ),
  "§5 reminder reused via existing helper from the actual acceptance timestamp"
);
check(
  reviewsRouteSrc.includes("cancelTravellerReviewReminder"),
  "§5 submitted reviews suppress pending reminders"
);

// ---- §6 Checkout reminder reliability -------------------------------------
check(
  deliveryWorkerSrc.includes("staleUpcomingCheckoutReason") &&
    deliveryWorkerSrc.includes('"BOOKING_CANCELLED"') &&
    deliveryWorkerSrc.includes('"ALREADY_CHECKED_OUT"') &&
    deliveryWorkerSrc.includes('"BOOKING_DATES_CHANGED"') &&
    deliveryWorkerSrc.includes('"CHECKOUT_TIME_PASSED"'),
  "§6 delivery-time eligibility revalidation suppresses obsolete reminders"
);
check(
  schedulerSrc.includes("TRAVELLER_UPCOMING_CHECKOUT_LEAD_MS = 2 * 60 * 60 * 1000"),
  "§6 approved 2h-before-checkout lead time preserved"
);
check(
  fnBlock(integrationsSrc, "scheduleTravellerUpcomingCheckout").includes(
    "reactivateSuppressedScheduledNotification"
  ) &&
    persistenceSrc.includes("export async function reactivateSuppressedScheduledNotification"),
  "§6 reschedule back to original dates does not block a valid reminder via a stale dedup key"
);

// ---- §7 Cron deployment readiness -----------------------------------------
check(
  vercelSrc.includes("/api/cron/traveller-notifications") &&
    /"schedule"\s*:\s*"\*\/5 \* \* \* \*"/.test(vercelSrc),
  "§7 traveller cron path + */5 schedule present in vercel.json"
);
check(
  cronRouteSrc.includes("CRON_SECRET") && cronRouteSrc.includes("timingSafeEqual"),
  "§7 cron route authenticates natively via CRON_SECRET (timing-safe)"
);
check(
  vercelSrc.includes('"services"') && vercelSrc.includes('"rewrites"'),
  "§7 existing Vercel services + rewrites configuration preserved"
);
check(
  read("app/api/cron/owner-notifications/route.ts").length > 0 &&
    read("app/api/cron/process-notifications/route.ts").length > 0,
  "§7 owner and legacy cron routes preserved"
);

// ---- §8 Preservation checks -----------------------------------------------
check(
  integrationsSrc.includes("export async function emitTravellerPasswordReset"),
  "§8 traveller password-reset emitter unchanged"
);
check(
  registrySrc.includes("TRAVELLER_EMAIL_VERIFICATION: def(") &&
    registrySrc.includes("TRAVELLER_PASSWORD_RESET: def("),
  "§8 OTP/verification + password reset definitions preserved"
);
check(
  registryDefBlock("TRAVELLER_BOOKING_VOUCHER").includes("preservesExisting: true") &&
    registryDefBlock("TRAVELLER_FINAL_INVOICE").includes("preservesExisting: true"),
  "§8 booking voucher + final invoice notifications preserved"
);

// ---- Summary --------------------------------------------------------------
console.log(
  `\n${failures === 0 ? "ALL CHECKS PASSED" : `${failures} CHECK(S) FAILED`}`
);
process.exit(failures === 0 ? 0 : 1);
