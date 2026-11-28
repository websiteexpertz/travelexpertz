import { getBankVerificationConfig } from "./config";

export interface CashfreeSyncVerificationRequest {
  name: string;
  phone?: string;
  bank_account: string;
  ifsc: string;
}

export interface CashfreeSyncVerificationResponse {
  account_status: "VALID" | "INVALID";
  account_status_code: string;
  name_at_bank?: string;
  name_match_score?: number;
  name_match_result?: "DIRECT_MATCH" | "PARTIAL_MATCH" | "NO_MATCH";
  utr?: string;
  reference_id?: number | string;
  message?: string;
}

export interface BankVerificationAdapterResult {
  success: boolean;
  accountValid: boolean;
  nameAtBank?: string;
  nameMatchScore?: number;
  nameMatchResult?: "DIRECT_MATCH" | "PARTIAL_MATCH" | "NO_MATCH";
  utr?: string;
  referenceId?: string;
  failureReason?: string;
}

/**
 * Validates a bank account with Cashfree Secure ID Verification API.
 */
export async function executeCashfreeBankVerification(
  req: CashfreeSyncVerificationRequest
): Promise<BankVerificationAdapterResult> {
  const config = getBankVerificationConfig();

  // Test / mock mode support
  if (config.provider === "mock" || process.env.MOCK_BANK_VERIFICATION === "true" || process.env.NODE_ENV === "test") {
    // Isolated deterministic mock provider for testing
    if (req.bank_account.endsWith("0000")) {
      return {
        success: true,
        accountValid: false,
        failureReason: "ACCOUNT_DOES_NOT_EXIST",
      };
    }

    return {
      success: true,
      accountValid: true,
      nameAtBank: req.name.toUpperCase(),
      nameMatchScore: 1.0,
      nameMatchResult: "DIRECT_MATCH",
      utr: `UTR_MOCK_${Date.now()}`,
      referenceId: `REF_${Date.now()}`,
    };
  }

  // Live provider check
  if (!config.isConfigured) {
    return {
      success: false,
      accountValid: false,
      failureReason: "Cashfree verification provider credentials are not configured.",
    };
  }

  const endpoint = `${config.baseUrl}/bank-account/sync`;

  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-client-id": config.clientId,
        "x-client-secret": config.clientSecret,
      },
      body: JSON.stringify({
        name: req.name,
        phone: req.phone || undefined,
        bank_account: req.bank_account,
        ifsc: req.ifsc,
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      return {
        success: false,
        accountValid: false,
        failureReason: `Cashfree API error (${res.status}): ${errText.slice(0, 200)}`,
      };
    }

    const data: CashfreeSyncVerificationResponse = await res.json();

    const accountValid = data.account_status === "VALID";

    return {
      success: true,
      accountValid,
      nameAtBank: data.name_at_bank,
      nameMatchScore: typeof data.name_match_score === "number" ? data.name_match_score : undefined,
      nameMatchResult: data.name_match_result,
      utr: data.utr,
      referenceId: data.reference_id ? String(data.reference_id) : undefined,
      failureReason: accountValid ? undefined : (data.message || data.account_status_code || "Account is invalid"),
    };
  } catch (err) {
    return {
      success: false,
      accountValid: false,
      failureReason: err instanceof Error ? err.message : "Failed to connect to Cashfree Verification API",
    };
  }
}
