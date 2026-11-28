export interface SmsConfig {
  provider: string;
  apiKey: string;
  senderId: string;
  templateId?: string;
  isConfigured: boolean;
}

export interface BankVerificationConfig {
  provider: "cashfree" | "mock";
  clientId: string;
  clientSecret: string;
  env: "sandbox" | "production";
  baseUrl: string;
  isConfigured: boolean;
}

export interface EncryptionConfig {
  key: string;
  keyVersion: string;
  algorithm: "aes-256-gcm";
  isConfigured: boolean;
}

export function getSmsConfig(): SmsConfig {
  const provider = process.env.SMS_PROVIDER || "";
  const apiKey = process.env.SMS_API_KEY || "";
  const senderId = process.env.SMS_SENDER_ID || "";
  const templateId = process.env.SMS_OTP_TEMPLATE_ID || "";

  const isMock = process.env.MOCK_SMS === "true" || process.env.NODE_ENV === "test";
  const isConfigured = isMock || Boolean(provider && apiKey && senderId);

  return {
    provider,
    apiKey,
    senderId,
    templateId,
    isConfigured,
  };
}

export function getBankVerificationConfig(): BankVerificationConfig {
  const clientId = process.env.CASHFREE_VERIFICATION_CLIENT_ID || "";
  const clientSecret = process.env.CASHFREE_VERIFICATION_CLIENT_SECRET || "";
  const env = (process.env.CASHFREE_VERIFICATION_ENV === "production" ? "production" : "sandbox") as "sandbox" | "production";
  const isMock = process.env.MOCK_BANK_VERIFICATION === "true" || process.env.NODE_ENV === "test";

  const isConfigured = isMock || Boolean(clientId && clientSecret);
  const baseUrl = env === "production"
    ? "https://api.cashfree.com/verification"
    : "https://sandbox.cashfree.com/verification";

  return {
    provider: isMock ? "mock" : "cashfree",
    clientId,
    clientSecret,
    env,
    baseUrl,
    isConfigured,
  };
}

export function getEncryptionConfig(): EncryptionConfig {
  const key = process.env.OWNER_BANK_ENCRYPTION_KEY || "";
  const keyVersion = process.env.OWNER_BANK_ENCRYPTION_KEY_VERSION || "v1";

  // In test/dev environment, if key is missing, derive a deterministic 32-byte key from JWT_SECRET or default
  let effectiveKey = key;
  if (!effectiveKey) {
    if (process.env.NODE_ENV === "test" || process.env.NODE_ENV === "development") {
      effectiveKey = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"; // 32-byte hex key for dev/test
    }
  }

  const isConfigured = Boolean(effectiveKey && (effectiveKey.length === 64 || effectiveKey.length === 32));

  return {
    key: effectiveKey,
    keyVersion,
    algorithm: "aes-256-gcm",
    isConfigured,
  };
}

export function getOtpHmacSecret(): string {
  const secret = process.env.OWNER_BANK_OTP_HMAC_SECRET || process.env.JWT_SECRET || "yatraexpertz-owner-otp-secret-key-32b";
  return secret;
}
