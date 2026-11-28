/**
 * Official DigiLocker Requester Configuration Loader
 * Handles environment variables, endpoint resolution, and fail-closed readiness checks.
 */

import { DigiLockerConfig } from "./types";

export function getDigiLockerConfig(): DigiLockerConfig {
  const enabled = process.env.DIGILOCKER_KYC_ENABLED === "true";
  const clientId = process.env.DIGILOCKER_CLIENT_ID || "";
  const clientSecret = process.env.DIGILOCKER_CLIENT_SECRET || "";
  const redirectUri =
    process.env.DIGILOCKER_REDIRECT_URI ||
    `${process.env.NEXT_PUBLIC_APP_URL || "https://www.yatraexpertz.com"}/api/owner/kyc/callback`;
  const environment =
    process.env.DIGILOCKER_ENV === "sandbox" ? "sandbox" : "production";

  const isSandbox = environment === "sandbox";
  const baseUrl = isSandbox
    ? "https://api.sandbox.digitallocker.gov.in/public/oauth2/1"
    : "https://api.digitallocker.gov.in/public/oauth2/1";

  return {
    enabled,
    clientId,
    clientSecret,
    redirectUri,
    environment,
    authorizeUrl: `${baseUrl}/authorize`,
    tokenUrl: `${baseUrl}/token`,
    userUrl: `${baseUrl}/user`,
    documentUrl: `${baseUrl}/xml`,
  };
}

/**
 * Validates if DigiLocker live requester credentials are ready for use.
 * Fails closed if any essential parameter is missing or feature flag is disabled.
 */
export function isDigiLockerConfigured(config = getDigiLockerConfig()): boolean {
  return (
    config.enabled &&
    Boolean(config.clientId && config.clientId.trim().length > 0) &&
    Boolean(config.clientSecret && config.clientSecret.trim().length > 0) &&
    Boolean(config.redirectUri && config.redirectUri.trim().length > 0)
  );
}
