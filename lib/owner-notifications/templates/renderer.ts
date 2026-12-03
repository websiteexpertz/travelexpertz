/**
 * Owner Email Notification System — template renderer.
 *
 * Renders the subject, HTML and plain-text body for any of the 82 registered
 * events from a validated payload. Unavailable values are omitted rather than
 * printed as fictional information.
 */
import { formatInr, formatIst, renderSubjectTemplate, sanitizeSubject } from "../escaping";
import { CURRENCY_FIELDS, PAYLOAD_FIELD_LABELS } from "../payload-validation";
import { getOwnerNotificationDefinition } from "../registry";
import { renderOwnerEmail, type OwnerEmailRow } from "./base";
import { getOwnerEventCopy } from "./content";

const DATE_FIELDS = new Set([
  "bookingDate",
  "checkIn",
  "checkOut",
  "dateTime",
  "reviewDate",
  "expiryDate",
  "periodStart",
  "periodEnd",
  "paidAt",
  "loginAt",
  "cancelledAt",
]);

const INTERNAL_KEYS = new Set([
  "ownerName",
  "eventType",
  "eventId",
  "consolidatedInto",
  "unavailableFields",
]);

/** Deterministic row order so every email of the same type looks identical. */
const ROW_ORDER = Object.keys(PAYLOAD_FIELD_LABELS);

function formatValue(key: string, value: unknown): string {
  if (value === null || value === undefined || value === "") return "";
  if (CURRENCY_FIELDS.has(key)) return formatInr(value);
  if (DATE_FIELDS.has(key)) return formatIst(value as string, { withTime: key !== "checkIn" && key !== "checkOut" });
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (Array.isArray(value)) return value.map((entry) => String(entry)).join(", ");
  if (typeof value === "object") return "";
  return String(value);
}

export function buildInformationRows(payload: Record<string, unknown>): OwnerEmailRow[] {
  const rows: OwnerEmailRow[] = [];
  const used = new Set<string>();

  for (const key of ROW_ORDER) {
    if (INTERNAL_KEYS.has(key)) continue;
    const formatted = formatValue(key, payload[key]);
    if (!formatted) continue;
    rows.push({ label: PAYLOAD_FIELD_LABELS[key], value: formatted });
    used.add(key);
  }

  // Any payload key without a registered label is rendered as a generic detail.
  for (const [key, value] of Object.entries(payload)) {
    if (used.has(key) || INTERNAL_KEYS.has(key)) continue;
    if (key in PAYLOAD_FIELD_LABELS) continue;
    const formatted = formatValue(key, value);
    if (!formatted) continue;
    const label = key
      .replace(/([A-Z])/g, " $1")
      .replace(/^./, (char) => char.toUpperCase())
      .trim();
    rows.push({ label, value: formatted });
  }

  return rows;
}

export function getOwnerDashboardUrl(route: string | null): string | null {
  if (!route) return null;
  const base = process.env.NEXT_PUBLIC_APP_URL || "https://www.yatraexpertz.com";
  return `${base.replace(/\/$/, "")}${route}`;
}

export interface RenderOwnerNotificationOptions {
  subjectPrefix?: string;
  /** Overrides the definition dashboard route (used for announcements/CTAs). */
  actionOverride?: { label: string; url: string } | null;
  footerNote?: string;
}

export interface RenderedOwnerNotification {
  subject: string;
  html: string;
  text: string;
  templateId: string;
}

export function renderOwnerNotificationEmail(
  eventType: string,
  payload: Record<string, unknown>,
  options: RenderOwnerNotificationOptions = {}
): RenderedOwnerNotification {
  const definition = getOwnerNotificationDefinition(eventType);

  const subjectBase = definition
    ? renderSubjectTemplate(definition.subjectTemplate, payload)
    : sanitizeSubject(payload.subjectTitle as string) || "Yatra Expertz Owner Notification";

  const subject = sanitizeSubject(`${options.subjectPrefix || ""}${subjectBase}`);

  const eventCopy = getOwnerEventCopy(eventType);
  const ownerName =
    (typeof payload.ownerName === "string" && payload.ownerName) || "Partner";

  const actionUrl = getOwnerDashboardUrl(definition?.dashboardRoute || null);
  const action = options.actionOverride
    ? options.actionOverride
    : actionUrl
      ? { label: eventCopy.actionLabel || "Open Owner Dashboard", url: actionUrl }
      : null;

  const { html, text } = renderOwnerEmail({
    title: subjectBase,
    tone: eventCopy.tone,
    ownerName,
    intro: eventCopy.intro,
    rows: buildInformationRows(payload),
    instructions: eventCopy.instructions,
    actionLabel: action?.label || null,
    actionUrl: action?.url || null,
    footerNote: options.footerNote,
  });

  return {
    subject,
    html,
    text,
    templateId: definition?.templateId || `owner.${eventType.toLowerCase()}`,
  };
}
