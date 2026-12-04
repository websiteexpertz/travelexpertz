/**
 * Traveller Email Notification System — shared branded base layout.
 *
 * Follows the approved common email layout (spec §18): official logo, brand
 * tagline, dynamic heading, detail panel, action button and footer. Maximum
 * width 600px, inline CSS, email-client compatible, with a matching plain-text
 * rendering produced by the renderer.
 */
import { escapeHtml } from "../escaping";
import {
  TRAVELLER_NOTIFICATION_SENDER_EMAIL,
  TRAVELLER_NOTIFICATION_SUPPORT_EMAIL,
} from "../event-types";

export interface BaseLayoutOptions {
  heading: string;
  badge?: string;
  introHtml: string;
  detailPanelHtml?: string;
  noticeHtml?: string;
  actionButton?: { text: string; url: string };
  footerNote?: string;
}

export function renderBaseLayout(options: BaseLayoutOptions): string {
  const portalUrl = "https://www.yatraexpertz.com";
  const actionButton = options.actionButton
    ? `
      <table role="presentation" border="0" cellpadding="0" cellspacing="0" style="margin: 26px 0 6px;">
        <tr>
          <td align="center">
            <a href="${escapeHtml(options.actionButton.url)}" target="_blank" style="display: inline-block; background-color: #0066CC; color: #ffffff; text-decoration: none; font-size: 15px; font-weight: 700; padding: 14px 30px; border-radius: 8px;">
              ${escapeHtml(options.actionButton.text)} &rarr;
            </a>
          </td>
        </tr>
      </table>`
    : "";

  const badge = options.badge
    ? `<td align="right" valign="middle">
         <span style="background: rgba(255,255,255,0.15); color: #ffffff; padding: 6px 14px; border-radius: 20px; font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.5px; border: 1px solid rgba(255,255,255,0.25);">${escapeHtml(options.badge)}</span>
       </td>`
    : "";

  const notice = options.noticeHtml
    ? `<table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="margin-top: 8px;">
         <tr>
           <td style="background-color: #F8FAFC; border: 1px solid #e2e8f0; border-radius: 8px; padding: 14px 18px;">
             <p style="margin: 0; font-size: 13px; color: #475467; line-height: 1.55;">${options.noticeHtml}</p>
           </td>
         </tr>
       </table>`
    : "";

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(options.heading)}</title>
  <!--[if mso]>
  <style type="text/css">body, table, td {font-family: Arial, Helvetica, sans-serif !important;}</style>
  <![endif]-->
</head>
<body style="margin: 0; padding: 0; background-color: #f1f5f9; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #0F172A; -webkit-font-smoothing: antialiased;">
  <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="background-color: #f1f5f9; padding: 30px 15px;">
    <tr>
      <td align="center">
        <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="max-width: 600px; background-color: #FFFFFF; border-radius: 12px; overflow: hidden; box-shadow: 0 10px 25px rgba(15, 23, 42, 0.08); border: 1px solid #e2e8f0;">
          <!-- Header -->
          <tr>
            <td style="background: linear-gradient(135deg, #0B1729 0%, #1e3a8a 100%); padding: 22px 32px; text-align: left; border-bottom: 3px solid #0066CC;">
              <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%">
                <tr>
                  <td valign="middle">
                    <table role="presentation" border="0" cellpadding="0" cellspacing="0">
                      <tr>
                        <td valign="middle" style="padding-right: 14px;">
                          <img src="cid:yatraexpertz-logo" alt="Yatra Expertz" width="62" style="display: block; max-height: 44px; width: auto; border: 0;" />
                        </td>
                        <td valign="middle">
                          <span style="font-size: 22px; font-weight: 800; color: #ffffff; letter-spacing: -0.5px;">Yatra Expertz</span>
                          <span style="display: block; font-size: 12px; color: #93c5fd; margin-top: 2px; font-weight: 500;">Har Yatra Banaye Yadgaar</span>
                        </td>
                      </tr>
                    </table>
                  </td>
                  ${badge}
                </tr>
              </table>
            </td>
          </tr>
          <!-- Body -->
          <tr>
            <td style="padding: 32px 32px 24px;">
              <h1 style="margin: 0 0 14px; font-size: 22px; font-weight: 800; color: #0F172A; line-height: 1.3;">${escapeHtml(options.heading)}</h1>
              ${options.introHtml}
              ${options.detailPanelHtml || ""}
              ${notice}
              ${actionButton}
            </td>
          </tr>
          <!-- Support notice -->
          <tr>
            <td style="padding: 0 32px 24px;">
              <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="background-color: #F8FAFC; border-radius: 8px; border: 1px solid #e2e8f0;">
                <tr>
                  <td style="padding: 16px 20px;">
                    <p style="margin: 0; font-size: 13px; color: #64748B; line-height: 1.5;">
                      <strong>Need assistance?</strong> Contact our support team at <a href="mailto:${TRAVELLER_NOTIFICATION_SUPPORT_EMAIL}" style="color: #0066CC; text-decoration: none; font-weight: 600;">${TRAVELLER_NOTIFICATION_SUPPORT_EMAIL}</a>.
                    </p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <!-- Footer -->
          <tr>
            <td style="background-color: #0B1729; padding: 24px 32px; text-align: center; color: #94a3b8; font-size: 12px; line-height: 1.6;">
              <p style="margin: 0 0 8px; font-weight: 600; color: #e2e8f0;">Yatra Expertz Travel &amp; Hospitality Technologies</p>
              <p style="margin: 0 0 12px;">Uttarakhand, India &bull; <a href="${portalUrl}" style="color: #38bdf8; text-decoration: none;">www.yatraexpertz.com</a></p>
              <p style="margin: 0 0 6px; color: #64748B;">${TRAVELLER_NOTIFICATION_SENDER_EMAIL}</p>
              <p style="margin: 0; font-size: 11px; color: #64748B;">${escapeHtml(options.footerNote || "This is an automated traveller notification. Please do not reply directly to this email.")}</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

/** Renders a label/value information panel from ordered rows. Omit empty rows. */
export function renderDetailPanel(
  rows: Array<{ label: string; value: string | null | undefined }>
): string {
  const visible = rows.filter(
    (row) => row.value !== null && row.value !== undefined && String(row.value).trim() !== ""
  );
  if (visible.length === 0) return "";

  const cells = visible
    .map(
      (row, index) => `
      <tr>
        <td style="padding: 10px 20px; border-bottom: ${index === visible.length - 1 ? "0" : "1px solid #e2e8f0"};" width="45%">
          <span style="font-size: 12px; text-transform: uppercase; color: #64748B; font-weight: 700; letter-spacing: 0.4px;">${escapeHtml(row.label)}</span>
        </td>
        <td style="padding: 10px 20px; border-bottom: ${index === visible.length - 1 ? "0" : "1px solid #e2e8f0"};">
          <span style="font-size: 14px; color: #0F172A; font-weight: 600;">${escapeHtml(row.value)}</span>
        </td>
      </tr>`
    )
    .join("");

  return `
    <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="background-color: #F8FAFC; border-radius: 8px; border: 1px solid #e2e8f0; margin: 18px 0 6px; border-collapse: separate;">
      ${cells}
    </table>`;
}
