import type { GenerateImageResult } from "ai";

import { billableUnitsOf, isRecord } from "../fal-parse";
import { MODELS } from "../models";
import { computeCost, reportedUsd } from "../tool-cost";
import { COMPUTE, DOLLAR_TOOLS } from "../tool-registry/billing";
import { PROVIDERS } from "./provider";
import type { ImageCost, ImageCostTotals, ImageProviderId } from "./types";

/** A provider reports the whole call's USD, including all images in it. */
export function costFromProviderMetadata(
  providerMetadata: unknown
): number | undefined {
  if (!isRecord(providerMetadata)) {
    return undefined;
  }

  for (const value of Object.values(providerMetadata)) {
    if (isRecord(value)) {
      const amount = reportedUsd(value.usage) ?? reportedUsd(value);

      if (amount !== undefined) {
        return amount;
      }
    }
  }

  return undefined;
}

export function providerPricePerImageUsd(
  provider: ImageProviderId,
  modelId: string
): number | undefined {
  return PROVIDERS[provider]?.priceUsdByModel[modelId];
}

function billsInDollars(modelId: string): boolean {
  return (
    Object.values(DOLLAR_TOOLS).some((tool) => tool.endpoint === modelId) ||
    Object.values(MODELS).some(
      (model) =>
        model.billedInDollars === true &&
        (model.endpoint === modelId || model.editEndpoint === modelId)
    )
  );
}

/** Apply the same response precedence as the Task client, by endpoint id. */
export function costForImages(
  provider: ImageProviderId,
  modelId: string,
  providerMetadata: unknown,
  imageCount: number,
  headers?: Record<string, string>
): ImageCost {
  const reported = costFromProviderMetadata(providerMetadata);

  if (reported !== undefined) {
    return { source: "provider-metadata", usd: reported };
  }

  if (provider === "fal") {
    const units = billableUnitsOf(
      new Headers(headers).get("x-fal-billable-units")
    );

    const compute = Object.values(COMPUTE).find(
      (item) => item.endpoint === modelId
    );

    if (compute !== undefined) {
      const { usd, rate, billableUnits } = computeCost(compute.price, units);

      return {
        source: usd === null ? "unknown" : "billable-units",
        rate,
        ...(billableUnits !== undefined && { billableUnits }),
        usd,
      };
    }

    if (units !== undefined && billsInDollars(modelId)) {
      return { source: "billable-units", usd: units };
    }
  }

  const perImage = providerPricePerImageUsd(provider, modelId);

  return perImage === undefined
    ? { source: "unknown", usd: null }
    : { source: "table", usd: perImage * Math.max(imageCount, 1) };
}

export function imageCostTotals(costs: readonly ImageCost[]): ImageCostTotals {
  const sums = { measured: 0, projected: 0, unknown: 0 };

  for (const cost of costs) {
    if (cost.totals !== undefined) {
      sums.measured += cost.totals.measured;
      sums.projected += cost.totals.projected;
      sums.unknown += cost.totals.unknown;
    } else if (cost.usd === null) {
      sums.unknown += 1;
    } else if (cost.source === "table") {
      sums.projected += cost.usd;
    } else {
      sums.measured += cost.usd;
    }
  }

  return sums;
}

/** The AI SDK may split a generation into separately billed calls. */
export function costForCalls(
  provider: ImageProviderId,
  modelId: string,
  calls: GenerateImageResult["calls"]
): ImageCost {
  const costs = calls.map((call) =>
    costForImages(
      provider,
      modelId,
      call.providerMetadata,
      call.images.length,
      call.response.headers
    )
  );

  const first = costs[0];

  if (first === undefined) {
    return { source: "unknown", usd: null };
  }

  if (costs.length === 1) {
    return first;
  }

  const totals = imageCostTotals(costs);

  const source = (["unknown", "table", "billable-units"] as const).find(
    (kind) => costs.some((cost) => cost.source === kind)
  );

  return {
    source: source ?? "provider-metadata",
    totals,
    usd: totals.unknown > 0 ? null : totals.measured + totals.projected,
  };
}
