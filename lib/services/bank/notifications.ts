import nodemailer from "nodemailer";

/**
 * Sends a security notification email to the owner regarding bank account changes.
 * Masks account numbers and strictly avoids exposing sensitive financial data.
 */
export async function sendBankSecurityNotification(
  toEmail: string,
  ownerName: string,
  action: "ADDED" | "CHANGED",
  bankName: string,
  maskedAccountNumber: string,
  ifscCode: string
): Promise<boolean> {
  // If in test mode or no SMTP credentials, return true safely without erroring
  if (process.env.NODE_ENV === "test" || !process.env.SMTP_USER || !process.env.SMTP_PASS) {
    return true;
  }

  try {
    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST || "smtp.zoho.in",
      port: parseInt(process.env.SMTP_PORT || "465", 10),
      secure: true,
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      },
    });

    const actionText = action === "ADDED" ? "registered" : "updated";
    const subject = `Security Alert: Settlement Bank Account ${action === "ADDED" ? "Added" : "Updated"} - YatraExpertz`;

    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 8px;">
        <h2 style="color: #0F172A; margin-bottom: 16px;">Settlement Bank Account Security Notification</h2>
        <p style="color: #334155; font-size: 14px; line-height: 1.6;">Dear ${ownerName || "Partner"},</p>
        <p style="color: #334155; font-size: 14px; line-height: 1.6;">
          This is an official security alert from YatraExpertz. A settlement bank account was recently <strong>${actionText}</strong> for your property owner account using two-factor registered mobile authorization.
        </p>
        <div style="background-color: #f8fafc; border: 1px solid #cbd5e1; border-radius: 6px; padding: 16px; margin: 20px 0;">
          <p style="margin: 4px 0; font-size: 13px; color: #475569;"><strong>Bank Name:</strong> ${bankName}</p>
          <p style="margin: 4px 0; font-size: 13px; color: #475569;"><strong>Account Number:</strong> ${maskedAccountNumber}</p>
          <p style="margin: 4px 0; font-size: 13px; color: #475569;"><strong>IFSC Code:</strong> ${ifscCode}</p>
          <p style="margin: 4px 0; font-size: 13px; color: #475569;"><strong>Timestamp:</strong> ${new Date().toUTCString()}</p>
        </div>
        <p style="color: #b91c1c; font-size: 13px; line-height: 1.5;">
          <strong>Important:</strong> If you did not perform this change, please contact YatraExpertz Partner Support immediately at support@yatraexpertz.com to protect your payouts.
        </p>
        <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 24px 0;" />
        <p style="color: #94a3b8; font-size: 11px;">YatraExpertz Partner Security & Settlements Desk</p>
      </div>
    `;

    await transporter.sendMail({
      from: `"YatraExpertz Security" <${process.env.SMTP_FROM || process.env.SMTP_USER}>`,
      to: toEmail,
      subject,
      html,
    });

    return true;
  } catch (err) {
    console.error("[BANK_NOTIFICATION] Failed to send email alert:", err);
    return false;
  }
}
