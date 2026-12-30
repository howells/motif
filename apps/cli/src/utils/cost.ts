import { formatCost } from "@howells/motif-sdk";
import type { ResolvedCost } from "@howells/motif-sdk";

import type { TotalCost } from "./config";

/** A stored entry can predate cost provenance. Every new result includes it. */
export interface CostFields {
  cost: number | null;
  costBasis?: ResolvedCost["basis"];
  costRate?: ResolvedCost["rate"];
  billableUnits?: number;
}

export function costFields({ basis, billableUnits, rate, usd }: ResolvedCost) {
  return {
    cost: usd,
    costBasis: basis,
    ...(rate !== undefined && { costRate: rate }),
    ...(billableUnits !== undefined && { billableUnits }),
  };
}

export function formatRunCost({
  cost,
  costBasis,
  costRate,
}: CostFields): string {
  if (cost === null && costRate !== undefined) {
    return `metered ($${costRate.usd}/${costRate.kind})`;
  }

  const amount = formatCost(
    cost,
    costBasis === "projected" ? "quote" : "amount"
  );

  return costBasis === "projected" ? `${amount} estimated` : amount;
}

/** Keep projections and unpriced calls visible alongside recorded spend. */
export function formatTotal(
  known: number,
  unknown: number,
  projected = 0
): string {
  const parts = [];

  if (known > 0 || (unknown === 0 && projected === 0)) {
    parts.push(formatCost(known, "total"));
  }

  if (projected > 0) {
    parts.push(`${formatCost(projected, "total")} estimated`);
  }

  if (unknown > 0) {
    parts.push(`${unknown} metered`);
  }

  return parts.join(" + ");
}

export function formatWindow(
  totals: TotalCost,
  window: "session" | "today" | "allTime"
): string {
  return formatTotal(
    totals[window],
    totals.unknown[window],
    totals.projected?.[window]
  );
}
