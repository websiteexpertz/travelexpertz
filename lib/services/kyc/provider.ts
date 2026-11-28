/**
 * KYC Provider Interface and Factory
 * Supports official DigiLocker requester and isolated mock provider for test environments.
 */

import { KycDocumentType } from "./types";

export interface VerifiedDocumentResult {
  success: boolean;
  documentType: KycDocumentType;
  verifiedName: string;
  maskedIdentifier: string;
  dob?: string;
  issuer: string;
  rawDocRef?: string;
  error?: string;
}

export interface IKycProvider {
  name: string;
  getAuthorizationUrl(params: {
    state: string;
    codeChallenge: string;
    documentType: KycDocumentType;
    redirectUri: string;
  }): string;

  exchangeCodeForToken(params: {
    code: string;
    codeVerifier?: string;
    redirectUri: string;
  }): Promise<{ accessToken: string; idToken?: string; error?: string }>;

  fetchAndVerifyDocument(params: {
    accessToken: string;
    documentType: KycDocumentType;
  }): Promise<VerifiedDocumentResult>;
}

export class MockDigiLockerProvider implements IKycProvider {
  name = "mock_provider";

  getAuthorizationUrl(params: {
    state: string;
    codeChallenge: string;
    documentType: KycDocumentType;
    redirectUri: string;
  }): string {
    return `${params.redirectUri}?code=mock_auth_code_12345&state=${params.state}&docType=${params.documentType}`;
  }

  async exchangeCodeForToken(params: {
    code: string;
    codeVerifier?: string;
    redirectUri: string;
  }): Promise<{ accessToken: string; idToken?: string; error?: string }> {
    if (params.code === "invalid_code") {
      return { accessToken: "", error: "Invalid authorization code" };
    }
    return {
      accessToken: "mock_digilocker_access_token_abcdef",
      idToken: "mock_id_token",
    };
  }

  async fetchAndVerifyDocument(params: {
    accessToken: string;
    documentType: KycDocumentType;
  }): Promise<VerifiedDocumentResult> {
    if (!params.accessToken || params.accessToken === "expired") {
      return {
        success: false,
        documentType: params.documentType,
        verifiedName: "",
        maskedIdentifier: "",
        issuer: "",
        error: "Access token is invalid or expired",
      };
    }

    if (params.documentType === "pan") {
      return {
        success: true,
        documentType: "pan",
        verifiedName: "Ramesh Chandra Sharma",
        maskedIdentifier: "ABCDE****F",
        dob: "1985-05-15",
        issuer: "INCOMETAX",
      };
    }

    return {
      success: true,
      documentType: "aadhaar",
      verifiedName: "Ramesh Chandra Sharma",
      maskedIdentifier: "XXXX XXXX 3210",
      dob: "1985-05-15",
      issuer: "UIDAI",
    };
  }
}
