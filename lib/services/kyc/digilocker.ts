/**
 * Official DigiLocker Requester Client Implementation
 * Implements official OAuth 2.0 PKCE authorization, token exchange,
 * and authenticated document metadata extraction.
 */

import { DigiLockerConfig } from "./types";
import { getDigiLockerConfig } from "./config";
import { IKycProvider, VerifiedDocumentResult } from "./provider";
import { KycDocumentType } from "./types";

export function maskPan(rawPan: string): string {
  const cleaned = rawPan.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
  if (cleaned.length !== 10) return "XXXXX****X";
  return `${cleaned.slice(0, 5)}****${cleaned.slice(9)}`;
}

export function maskAadhaar(rawAadhaar: string): string {
  const cleaned = rawAadhaar.replace(/\D/g, "");
  if (cleaned.length < 4) return "XXXX XXXX 0000";
  const last4 = cleaned.slice(-4);
  return `XXXX XXXX ${last4}`;
}

export class OfficialDigiLockerProvider implements IKycProvider {
  name = "digilocker";
  private config: DigiLockerConfig;

  constructor(configOverride?: DigiLockerConfig) {
    this.config = configOverride || getDigiLockerConfig();
  }

  getAuthorizationUrl(params: {
    state: string;
    codeChallenge: string;
    documentType: KycDocumentType;
    redirectUri: string;
  }): string {
    const scope =
      params.documentType === "pan"
        ? "openid PANCR"
        : "openid ADHAR";

    const url = new URL(this.config.authorizeUrl);
    url.searchParams.set("response_type", "code");
    url.searchParams.set("client_id", this.config.clientId);
    url.searchParams.set("redirect_uri", params.redirectUri || this.config.redirectUri);
    url.searchParams.set("state", params.state);
    url.searchParams.set("code_challenge", params.codeChallenge);
    url.searchParams.set("code_challenge_method", "S256");
    url.searchParams.set("scope", scope);

    return url.toString();
  }

  async exchangeCodeForToken(params: {
    code: string;
    codeVerifier?: string;
    redirectUri: string;
  }): Promise<{ accessToken: string; idToken?: string; error?: string }> {
    try {
      const bodyParams = new URLSearchParams();
      bodyParams.set("grant_type", "authorization_code");
      bodyParams.set("code", params.code);
      bodyParams.set("client_id", this.config.clientId);
      bodyParams.set("client_secret", this.config.clientSecret);
      bodyParams.set("redirect_uri", params.redirectUri || this.config.redirectUri);
      if (params.codeVerifier) {
        bodyParams.set("code_verifier", params.codeVerifier);
      }

      const response = await fetch(this.config.tokenUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: bodyParams.toString(),
      });

      const data = await response.json();
      if (!response.ok || data.error) {
        return {
          accessToken: "",
          error: data.error_description || data.error || "DigiLocker token exchange failed",
        };
      }

      return {
        accessToken: data.access_token,
        idToken: data.id_token,
      };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to contact DigiLocker token endpoint";
      return { accessToken: "", error: msg };
    }
  }

  async fetchAndVerifyDocument(params: {
    accessToken: string;
    documentType: KycDocumentType;
  }): Promise<VerifiedDocumentResult> {
    try {
      // 1. Fetch user issued document data from DigiLocker API
      const userRes = await fetch(this.config.userUrl, {
        headers: {
          Authorization: `Bearer ${params.accessToken}`,
        },
      });

      const userData = await userRes.json();
      if (!userRes.ok || userData.error) {
        return {
          success: false,
          documentType: params.documentType,
          verifiedName: "",
          maskedIdentifier: "",
          issuer: "",
          error: userData.error_description || "Could not retrieve DigiLocker profile",
        };
      }

      const verifiedName = String(userData.name || "").trim();
      const dob = userData.dob ? String(userData.dob) : undefined;

      // 2. Extract and mask identifier depending on document type
      if (params.documentType === "pan") {
        const rawPan = String(userData.pan || userData.pan_number || "");
        if (!rawPan && !userData.eaadhaar) {
          return {
            success: false,
            documentType: "pan",
            verifiedName,
            maskedIdentifier: "",
            issuer: "INCOMETAX",
            error: "PAN document was not found or was not shared from DigiLocker",
          };
        }

        return {
          success: true,
          documentType: "pan",
          verifiedName,
          maskedIdentifier: maskPan(rawPan),
          dob,
          issuer: "INCOMETAX",
        };
      } else {
        const rawUid = String(userData.uid || userData.aadhaar_number || userData.masked_uid || "");
        return {
          success: true,
          documentType: "aadhaar",
          verifiedName,
          maskedIdentifier: maskAadhaar(rawUid),
          dob,
          issuer: "UIDAI",
        };
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Error communicating with DigiLocker API";
      return {
        success: false,
        documentType: params.documentType,
        verifiedName: "",
        maskedIdentifier: "",
        issuer: "",
        error: msg,
      };
    }
  }
}
