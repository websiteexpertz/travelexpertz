/**
 * Traveller Email Notification System — renderer.
 *
 * Combines the registry subject template with the branded base layout and the
 * per-event content model, and produces an accessible plain-text alternative.
 * All dynamic values are HTML-escaped before insertion (spec §24).
 */
import { escapeHtml, renderSubjectTemplate } from "../escaping";
import { getTravellerNotificationDefinition } from "../registry";
import { buildTravellerEmailContent } from "./content";
import { renderBaseLayout, renderDetailPanel } from "./base";

export interface RenderedTravellerEmail {
  subject: string;
  html: string;
  text: string;
  templateId: string;
}

export interface RenderOptions {
  subjectPrefix?: string;
  /** Optional CID attachments (e.g. voucher PDF) already attached by the sender. */
  footerNote?: string;
}

export function renderTravellerNotificationEmail(
  eventType: string,
  payload: Record<string, unknown>,
  options: RenderOptions = {}
): RenderedTravellerEmail {
  const definition = getTravellerNotificationDefinition(eventType);
  const content = buildTravellerEmailContent(eventType, payload);

  const subjectTemplate = definition?.subjectTemplate || content.heading;
  const subject = `${options.subjectPrefix || ""}${renderSubjectTemplate(subjectTemplate, payload)}`;

  const introHtml = `<p style="margin: 0 0 4px; font-size: 15px; line-height: 1.65; color: #334155;">${escapeHtml(
    content.intro
  )}</p>`;

  const detailPanelHtml = renderDetailPanel(content.rows);

  const noticeHtml = content.notice
    ? `<p style="margin: 0;">${escapeHtml(content.notice)}</p>`
    : undefined;

  const html = renderBaseLayout({
    heading: content.heading,
    introHtml,
    detailPanelHtml,
    noticeHtml,
    actionButton: content.actionButton,
    footerNote: content.footerNote || options.footerNote,
  });

  const text = buildPlainText(content);

  return {
    subject,
    html,
    text,
    templateId: definition?.templateId || `traveller.${eventType.toLowerCase()}`,
  };
}

function buildPlainText(content: {
  heading: string;
  intro: string;
  rows: Array<{ label: string; value: string | null | undefined }>;
  notice?: string;
  actionButton?: { text: string; url: string };
}): string {
  const lines: string[] = [];
  lines.push(content.heading);
  lines.push("".padEnd(Math.max(content.heading.length, 20), "="));
  lines.push("");
  lines.push(content.intro);
  lines.push("");

  for (const row of content.rows) {
    if (row.value === null || row.value === undefined || String(row.value).trim() === "") continue;
    lines.push(`${row.label}: ${row.value}`);
  }

  if (content.notice) {
    lines.push("");
    lines.push(content.notice);
  }

  if (content.actionButton) {
    lines.push("");
    lines.push(`${content.actionButton.text}: ${content.actionButton.url}`);
  }

  lines.push("");
  lines.push("—");
  lines.push("Yatra Expertz Travel & Hospitality Technologies");
  lines.push("Uttarakhand, India | www.yatraexpertz.com");
  lines.push("This is an automated traveller notification.");

  return lines.join("\n");
}
