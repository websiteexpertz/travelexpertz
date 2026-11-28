import { sendSMS } from "@/lib/services/sms";
import { getSmsConfig } from "./config";

export interface SmsSendResult {
  success: boolean;
  messageId?: string;
  error?: string;
}

/**
 * Sends a bank authorization OTP via the configured SMS gateway.
 * Strictly avoids logging the actual OTP value in server logs.
 */
export async function sendBankAuthorizationOtp(
  phone: string,
  maskedPhone: string,
  otp: string
): Promise<SmsSendResult> {
  const config = getSmsConfig();

  // If in mock or test mode
  if (process.env.MOCK_SMS === "true" || process.env.NODE_ENV === "test") {
    // Zero plaintext OTP logging to console in compliance with Step 8 security requirements
    return {
      success: true,
      messageId: `mock_sms_${Date.now()}`,
    };
  }

  // Fail closed if SMS provider is not configured
  if (!config.isConfigured) {
    return {
      success: false,
      error: "SMS provider is not configured. Live mobile authorization is currently unavailable.",
    };
  }

  const message = `Your YatraExpertz settlement bank authorization OTP is ${otp}. Valid for 5 minutes. Do not share with anyone.`;

  try {
    const res = await sendSMS(phone, message);
    if (!res.success) {
      return {
        success: false,
        error: res.message || "Failed to deliver SMS",
      };
    }
    return {
      success: true,
      messageId: res.messageId,
    };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "SMS delivery error",
    };
  }
}
