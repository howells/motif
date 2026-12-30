import { MotifError } from "./errors";
import { MODELS } from "./models";

/**
 * What a generation Model charges for `numImages`, making or editing. Null for
 * a token-metered Model; throws for an id with no per-image price.
 */
export function estimateCost(model: string, numImages = 1): number | null {
  const config = MODELS[model];

  if (config === undefined) {
    throw new MotifError(`Unknown Model: ${model}`, 0, "UNKNOWN_MODEL");
  }

  if (config.pricePerImageUsd === undefined) {
    throw new MotifError(`${model} has no per-image price`, 0);
  }

  return config.pricePerImageUsd === null
    ? null
    : config.pricePerImageUsd * numImages;
}
