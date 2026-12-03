/**
 * Owner Email Notification System — shared branded email template.
 *
 * Email-client compatible table layout, 600px max width, inline CSS, a
 * plain-text alternative, accessible image alt text and a graceful fallback
 * when images are blocked.
 */
import { escapeHtml, toPlainText } from "../escaping";

export const OWNER_EMAIL_LOGO_CID = "yatraexpertz-owner-logo";
const LOGO_URL = "https://www.yatraexpertz.com/logo-email.png";
const WEBSITE = "https://www.yatraexpertz.com";
const PARTNER_EMAIL = "partners@yatraexpertz.com";
const TAGLINE = "Har Yatra Banaye Yadgaar";

const COLORS = {
  primary: "#0066CC",
  secondary: "#0B1729",
  contentBg: "#FFFFFF",
  infoBg: "#F8FAFC",
  text: "#0F172A",
  muted: "#64748B",
  success: "#15803D",
  warning: "#B45309",
  critical: "#DC2626",
  border: "#E2E8F0",
};

export type BadgeTone = "info" | "success" | "warning" | "critical";

const TONE_MAP: Record<BadgeTone, { color: string; symbol: string; label: string }> = {
  info: { color: COLORS.primary, symbol: "i", label: "Information" },
  success: { color: COLORS.success, symbol: "✓", label: "Success" },
  warning: { color: COLORS.warning, symbol: "!", label: "Attention" },
  critical: { color: COLORS.critical, symbol: "!", label: "Important" },
};

export interface OwnerEmailRow {
  label: string;
  value: string;
}

export interface OwnerEmailContent {
  title: string;
  subtitle?: string;
  tone: BadgeTone;
  ownerName: string;
  intro: string;
  rows?: OwnerEmailRow[];
  instructions?: string;
  actionLabel?: string | null;
  actionUrl?: string | null;
  footerNote?: string;
}

export interface RenderedOwnerEmail {
  html: string;
  text: string;
}

function renderRowsHtml(rows: OwnerEmailRow[]): string {
  return rows
    .map(
      (row, index) => `
              <tr>
                <td style="padding:12px 16px;border-bottom:${
                  index === rows.length - 1 ? "none" : `1px solid ${COLORS.border}`
                };font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:20px;color:${COLORS.muted};width:44%;vertical-align:top;">${escapeHtml(
        row.label
      )}</td>
                <td style="padding:12px 16px;border-bottom:${
                  index === rows.length - 1 ? "none" : `1px solid ${COLORS.border}`
                };font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:20px;color:${
        COLORS.text
      };font-weight:bold;vertical-align:top;">${escapeHtml(row.value)}</td>
              </tr>`
    )
    .join("");
}

export function renderOwnerEmail(content: OwnerEmailContent): RenderedOwnerEmail {
  const tone = TONE_MAP[content.tone] || TONE_MAP.info;
  const hasRows = Boolean(content.rows && content.rows.length > 0);
  const hasAction = Boolean(content.actionLabel && content.actionUrl);

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escapeHtml(content.title)}</title>
</head>
<body style="margin:0;padding:0;background-color:#F1F5F9;">
<div style="display:none;font-size:1px;color:#F1F5F9;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;">${escapeHtml(
    content.title
  )}</div>
<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color:#F1F5F9;">
  <tr>
    <td align="center" style="padding:24px 12px;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="600" style="width:600px;max-width:600px;background-color:${
        COLORS.contentBg
      };border-radius:12px;overflow:hidden;">
        <tr>
          <td align="center" style="background-color:${
            COLORS.secondary
          };padding:28px 24px;">
            <img src="${LOGO_URL}" alt="Yatra Expertz" width="150" style="display:block;border:0;outline:none;text-decoration:none;height:auto;max-width:150px;" />
            <div style="font-family:Arial,Helvetica,sans-serif;font-size:20px;line-height:26px;font-weight:bold;color:#FFFFFF;margin-top:14px;letter-spacing:1px;">YATRA EXPERTZ</div>
            <div style="font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:18px;color:#CBD5E1;margin-top:4px;">${TAGLINE}</div>
          </td>
        </tr>
        <tr>
          <td style="padding:32px 28px 8px 28px;text-align:center;">
            <div style="display:inline-block;width:48px;height:48px;line-height:48px;border-radius:24px;background-color:${
              tone.color
            };color:#FFFFFF;font-family:Arial,Helvetica,sans-serif;font-size:24px;font-weight:bold;" role="img" aria-label="${escapeHtml(
    tone.label
  )}">${tone.symbol}</div>
            <h1 style="font-family:Arial,Helvetica,sans-serif;font-size:24px;line-height:32px;color:${
              COLORS.text
            };margin:18px 0 6px 0;">${escapeHtml(content.title)}</h1>
            ${
              content.subtitle
                ? `<div style="font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:20px;color:${COLORS.muted};">${escapeHtml(
                    content.subtitle
                  )}</div>`
                : ""
            }
          </td>
        </tr>
        <tr>
          <td style="padding:12px 28px 0 28px;">
            <p style="font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:24px;color:${
              COLORS.text
            };margin:0 0 14px 0;">Dear ${escapeHtml(content.ownerName)},</p>
            <p style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:24px;color:${
              COLORS.text
            };margin:0 0 20px 0;">${escapeHtml(content.intro)}</p>
          </td>
        </tr>
        ${
          hasRows
            ? `<tr>
          <td style="padding:0 28px;">
            <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="width:100%;background-color:${
              COLORS.infoBg
            };border-radius:10px;border:1px solid ${COLORS.border};">
              <tr>
                <td style="padding:14px 16px 4px 16px;font-family:Arial,Helvetica,sans-serif;font-size:12px;letter-spacing:1px;text-transform:uppercase;color:${
                  COLORS.muted
                };">Details</td>
              </tr>
              <tr>
                <td style="padding:0 16px 8px 16px;">
                  <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="width:100%;">${renderRowsHtml(
                    content.rows || []
                  )}</table>
                </td>
              </tr>
            </table>
          </td>
        </tr>`
            : ""
        }
        ${
          content.instructions
            ? `<tr>
          <td style="padding:20px 28px 0 28px;">
            <p style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:24px;color:${
              COLORS.text
            };margin:0;">${escapeHtml(content.instructions)}</p>
          </td>
        </tr>`
            : ""
        }
        ${
          hasAction
            ? `<tr>
          <td align="center" style="padding:26px 28px 4px 28px;">
            <a href="${escapeHtml(content.actionUrl)}" style="display:inline-block;background-color:${
              COLORS.primary
            };color:#FFFFFF;font-family:Arial,Helvetica,sans-serif;font-size:15px;font-weight:bold;text-decoration:none;padding:14px 28px;border-radius:10px;">${escapeHtml(
              content.actionLabel as string
            )}</a>
          </td>
        </tr>`
            : ""
        }
        <tr>
          <td style="padding:26px 28px 28px 28px;">
            <p style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:24px;color:${
              COLORS.text
            };margin:0 0 18px 0;">Thank you for being a valued partner of Yatra Expertz.</p>
            <p style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:24px;color:${
              COLORS.text
            };margin:0;">Best regards,<br />Team Yatra Expertz</p>
          </td>
        </tr>
        <tr>
          <td style="background-color:${
            COLORS.infoBg
          };padding:22px 28px;text-align:center;border-top:1px solid ${COLORS.border};">
            <div style="font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:20px;color:${
              COLORS.secondary
            };font-weight:bold;letter-spacing:1px;">YATRA EXPERTZ</div>
            <div style="font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:20px;color:${
              COLORS.muted
            };"><a href="${WEBSITE}" style="color:${COLORS.primary};text-decoration:none;">www.yatraexpertz.com</a></div>
            <div style="font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:20px;color:${
              COLORS.muted
            };">${PARTNER_EMAIL}</div>
            ${
              content.footerNote
                ? `<div style="font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:18px;color:${COLORS.muted};margin-top:8px;">${escapeHtml(
                    content.footerNote
                  )}</div>`
                : ""
            }
            <div style="font-family:Arial,Helvetica,sans-serif;font-size:11px;line-height:18px;color:${
              COLORS.muted
            };margin-top:8px;">Automated Owner Email Notification</div>
          </td>
        </tr>
      </table>
    </td>
  </tr>
</table>
</body>
</html>`;

  const textLines: string[] = [
    "YATRA EXPERTZ",
    TAGLINE,
    "",
    content.title.toUpperCase(),
    "",
    `Dear ${content.ownerName},`,
    "",
    content.intro,
  ];

  if (hasRows) {
    textLines.push("", "DETAILS");
    for (const row of content.rows || []) {
      textLines.push(`${row.label}: ${row.value}`);
    }
  }
  if (content.instructions) {
    textLines.push("", content.instructions);
  }
  if (hasAction) {
    textLines.push("", `${content.actionLabel}: ${content.actionUrl}`);
  }
  textLines.push(
    "",
    "Thank you for being a valued partner of Yatra Expertz.",
    "",
    "Best regards,",
    "Team Yatra Expertz",
    "",
    WEBSITE,
    PARTNER_EMAIL,
    "",
    "Automated Owner Email Notification"
  );

  return { html, text: toPlainText(textLines.join("\n")) };
}
