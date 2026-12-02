export interface FreeNightConfigDisplay {
  paidNights: number;
  freeNights: number;
  applicationMode: "once" | "repeat";
  minimumEligibleStay: number;
}

export interface PublicActiveDeal {
  _id: string;
  title: string;
  description?: string;
  additionalTerms?: string;
  roomScope: "all" | "selected";
  applicableRoomIds: string[];
  discountType: "percentage" | "fixed" | "free_night";
  discountValue: number;
  freeNightConfig?: FreeNightConfigDisplay | null;
  bookingStartDate: string;
  bookingEndDate: string;
  stayStartDate: string;
  stayEndDate: string;
  minimumNights?: number | null;
  applicableDays: "all" | "weekdays" | "weekends";
}

export interface RoomDealDisplay {
  deal: PublicActiveDeal;
  originalPrice: number;
  discountedPrice: number;
  savingsPerNight: number;
  badgeText: string;
  conditionsSummary: string;
  isFreeNight: boolean;
  freeNightHeadline?: string;
  freeNightSubtext?: string;
  eligibleCycleTotal?: number;
  eligibleCycleOriginal?: number;
  eligibleCycleSavings?: number;
  minimumStayRequired?: number;
}

export function getRoomDealDisplay(
  activeDeals: PublicActiveDeal[] | undefined,
  roomId: string,
  basePrice: number,
): RoomDealDisplay | null {
  if (!Array.isArray(activeDeals) || activeDeals.length === 0 || !Number.isFinite(basePrice) || basePrice <= 0) {
    return null;
  }

  let best: RoomDealDisplay | null = null;
  for (const deal of activeDeals) {
    if (
      deal.roomScope === "selected" &&
      !(deal.applicableRoomIds || []).map(String).includes(String(roomId))
    ) {
      continue;
    }

    const condParts: string[] = [];
    if (deal.minimumNights && deal.minimumNights > 1) {
      condParts.push(`Min ${deal.minimumNights} nights`);
    }
    if (deal.applicableDays === "weekdays") condParts.push("Weekdays only");
    else if (deal.applicableDays === "weekends") condParts.push("Weekends only");
    if (deal.stayStartDate && deal.stayEndDate) {
      condParts.push(`Stay: ${deal.stayStartDate} to ${deal.stayEndDate}`);
    }
    if (deal.bookingEndDate) {
      condParts.push(`Book by ${deal.bookingEndDate}`);
    }
    if (deal.additionalTerms) {
      condParts.push(deal.additionalTerms);
    }

    if (deal.discountType === "free_night" && deal.freeNightConfig) {
      const { paidNights, freeNights, minimumEligibleStay, applicationMode } = deal.freeNightConfig;
      const eligibleCycleOriginal = Math.round(basePrice * minimumEligibleStay);
      const eligibleCycleTotal = Math.round(basePrice * paidNights);
      const eligibleCycleSavings = Math.round(basePrice * freeNights);
      const effectiveNightly = Math.round(eligibleCycleTotal / minimumEligibleStay);
      const badgeText = `${freeNights} ${freeNights === 1 ? "NIGHT" : "NIGHTS"} FREE`;
      const freeNightHeadline = `Book ${paidNights} ${paidNights === 1 ? "Night" : "Nights"}, Get ${freeNights} Free!`;
      const freeNightSubtext = `Stay ${minimumEligibleStay} nights, pay for only ${paidNights}.${
        applicationMode === "repeat" ? " Repeats on longer stays." : ""
      }`;

      if (!best || effectiveNightly < best.discountedPrice) {
        best = {
          deal,
          originalPrice: basePrice,
          discountedPrice: effectiveNightly,
          savingsPerNight: Math.round(eligibleCycleSavings / minimumEligibleStay),
          badgeText,
          conditionsSummary: condParts.join(" · "),
          isFreeNight: true,
          freeNightHeadline,
          freeNightSubtext,
          eligibleCycleTotal,
          eligibleCycleOriginal,
          eligibleCycleSavings,
          minimumStayRequired: deal.minimumNights ?? minimumEligibleStay,
        };
      }
      continue;
    }

    let discountedPrice = basePrice;
    if (deal.discountType === "percentage") {
      const pct = Math.min(Math.max(Number(deal.discountValue || 0), 0), 99.99);
      const savings = Math.round((basePrice * pct) / 100);
      discountedPrice = Math.max(1, basePrice - savings);
    } else {
      const savings = Math.min(Number(deal.discountValue || 0), Math.max(0, basePrice - 1));
      discountedPrice = basePrice - savings;
    }

    const savingsPerNight = Math.max(0, basePrice - discountedPrice);
    if (savingsPerNight <= 0) continue;

    const badgeText =
      deal.discountType === "percentage"
        ? `${Math.round(deal.discountValue)}% OFF`
        : `₹${Math.round(deal.discountValue).toLocaleString("en-IN")} OFF`;

    if (!best || discountedPrice < best.discountedPrice) {
      best = {
        deal,
        originalPrice: basePrice,
        discountedPrice,
        savingsPerNight,
        badgeText,
        conditionsSummary: condParts.join(" · "),
        isFreeNight: false,
      };
    }
  }

  return best;
}
