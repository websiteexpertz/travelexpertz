import { BankVerificationStatus } from "./types";

const HONORIFICS = new Set([
  "mr",
  "mrs",
  "ms",
  "dr",
  "prof",
  "shri",
  "smt",
  "m/s",
  "messrs",
  "md",
  "shree",
  "kumar",
]);

function tokenizeAndClean(name: string): Set<string> {
  const normalized = name
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((token) => token.length > 1 && !HONORIFICS.has(token));

  return new Set(normalized);
}

export interface NameMatchEvaluation {
  status: BankVerificationStatus;
  score: number;
  matchType: "DIRECT_MATCH" | "BUSINESS_MATCH" | "PARTIAL_MATCH" | "MISMATCH";
  remarks: string;
}

/**
 * Matches the name returned by the bank against the owner's legal name and business name.
 * Supports individual savings accounts as well as corporate/business accounts.
 */
export function evaluateBankNameMatch(
  nameAtBank: string,
  ownerName: string,
  businessName?: string
): NameMatchEvaluation {
  if (!nameAtBank || !nameAtBank.trim()) {
    return {
      status: "REVIEW_REQUIRED",
      score: 0,
      matchType: "MISMATCH",
      remarks: "Bank returned empty account holder name.",
    };
  }

  const bankTokens = tokenizeAndClean(nameAtBank);
  const ownerTokens = tokenizeAndClean(ownerName);
  const businessTokens = businessName ? tokenizeAndClean(businessName) : new Set<string>();

  if (bankTokens.size === 0) {
    return {
      status: "REVIEW_REQUIRED",
      score: 0,
      matchType: "MISMATCH",
      remarks: "Unable to parse bank-registered name tokens.",
    };
  }

  // 1. Check direct personal name overlap
  let directMatches = 0;
  for (const token of bankTokens) {
    if (ownerTokens.has(token)) {
      directMatches++;
    }
  }

  const personalScore = directMatches / Math.max(1, Math.min(bankTokens.size, ownerTokens.size));

  if (personalScore >= 0.7 || directMatches >= 2) {
    return {
      status: "VERIFIED",
      score: personalScore,
      matchType: "DIRECT_MATCH",
      remarks: "Account holder name matches owner profile name.",
    };
  }

  // 2. Check business name overlap (for corporate/proprietorship accounts)
  if (businessTokens.size > 0) {
    let bizMatches = 0;
    for (const token of bankTokens) {
      if (businessTokens.has(token)) {
        bizMatches++;
      }
    }

    const bizScore = bizMatches / Math.max(1, Math.min(bankTokens.size, businessTokens.size));
    if (bizScore >= 0.6 || bizMatches >= 2) {
      return {
        status: "VERIFIED",
        score: bizScore,
        matchType: "BUSINESS_MATCH",
        remarks: "Account holder name matches registered property business name.",
      };
    }
  }

  // 3. Partial overlap -> Review required
  if (personalScore >= 0.33 || directMatches >= 1) {
    return {
      status: "REVIEW_REQUIRED",
      score: personalScore,
      matchType: "PARTIAL_MATCH",
      remarks: "Partial name overlap between bank account and registered name. Manual review required.",
    };
  }

  // 4. Mismatch
  return {
    status: "REVIEW_REQUIRED",
    score: personalScore,
    matchType: "MISMATCH",
    remarks: `Account holder name registered at bank ("${nameAtBank}") differs from owner name. Administrative verification required before settlement.`,
  };
}
