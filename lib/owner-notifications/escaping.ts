/**
 * Owner Email Notification System — HTML/text escaping and formatting helpers.
 *
 * Every dynamic value that reaches an email template must pass through these
 * helpers so that owner-supplied or guest-supplied content cannot inject HTML,
 * email headers or scripts.
 */

const HTML_ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
  "`": "&#96;",
};

export function escapeHtml(value: unknown): string {
  if (value === null || value === undefined) return "";
  return String(value).replace(/[&<>"'`]/g, (char) => HTML_ESCAPES[char] ?? char);
}

/** Strips CR/LF so a value can never inject extra email headers. */
export function sanitizeHeaderValue(value: unknown): string {
  if (value === null || value === undefined) return "";
  return String(value)
    .replace(/[\r\n\t]+/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim()
    .slice(0, 300);
}

export function sanitizeSubject(value: unknown): string {
  const sanitized = sanitizeHeaderValue(value);
  // Defensive: no control characters survive into a subject line.
  return sanitized.replace(/[\u0000-\u001f\u007f]/g, "");
}

/** Unicode-safe plain text: keeps content but removes control characters. */
export function toPlainText(value: unknown): string {
  if (value === null || value === undefined) return "";
  return String(value).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "");
}

export function maskEmail(email: string | null | undefined): string {
  if (!email) return "";
  const [local, domain] = email.split("@");
  if (!domain) return "***";
  const visible = local.slice(0, 2);
  return `${visible}${"*".repeat(Math.max(local.length - 2, 1))}@${domain}`;
}

export function maskAccountNumber(accountNumber: string | null | undefined): string {
  if (!accountNumber) return "";
  const digits = String(accountNumber).replace(/\s+/g, "");
  if (digits.length <= 4) return "****";
  return `${"*".repeat(digits.length - 4)}${digits.slice(-4)}`;
}

/** Indian currency formatting, e.g. 1025000 -> "₹10,25,000". */
export function formatInr(amount: unknown): string {
  const numeric = Number(amount);
  if (!Number.isFinite(numeric)) return "₹0";
  const rounded = Math.round(numeric);
  const negative = rounded < 0;
  const digits = Math.abs(rounded).toString();
  let formatted: string;
  if (digits.length <= 3) {
    formatted = digits;
  } else {
    const last3 = digits.slice(-3);
    const rest = digits.slice(0, -3);
    formatted = `${rest.replace(/\B(?=(\d{2})+(?!\d))/g, ",")},${last3}`;
  }
  return `${negative ? "-" : ""}₹${formatted}`;
}

/**
 * Formats a date/time in the Asia/Kolkata timezone (IST) for display.
 * Returns an empty string when the value is absent so callers can omit the
 * field instead of printing fictional information.
 */
export function formatIst(
  date: Date | string | number | null | undefined,
  options: { withTime?: boolean } = { withTime: true }
): string {
  if (!date) return "";
  const parsed = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(parsed.getTime())) return "";
  const datePart = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(parsed);
  if (!options.withTime) return datePart;
  const timePart = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(parsed);
  return `${datePart}, ${timePart} IST`;
}

/** Replaces {{token}} placeholders in subject templates. */
export function renderSubjectTemplate(
  template: string,
  payload: Record<string, unknown>
): string {
  const replaced = template.replace(/\{\{\s*([a-zA-Z0-9_.]+)\s*\}\}/g, (_match, key: string) => {
    const value = payload[key];
    return value === null || value === undefined ? "" : String(value);
  });
  // Collapse trailing separators left behind by empty tokens.
  return sanitizeSubject(replaced.replace(/[\s—–-]+$/g, ""));
}
