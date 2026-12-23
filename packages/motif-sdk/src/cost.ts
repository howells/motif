import { MotifError } from "./errors";
import { MODELS } from "./models";
import type { Resolution } from "./types";

/**
 * Estimate cost based on model and settings. `editImages` is the number of
 * input images on an edit, for Models whose edits cost more than generation.
 * Null for a token-metered Model; throws for an id with no per-image price.
 */
export function estimateCost(
  model: string,
  resolution?: Resolution,
  numImages = 1,
  editImages = 0
): number | null {
  const config = MODELS[model];
  if (config === undefined) {
    throw new MotifError(`Unknown Model: ${model}`, 0, "UNKNOWN_MODEL");
  }
  const configuredPrice = config.pricePerImageUsd;
  if (configuredPrice === null) {
    return null;
  }
  if (configuredPrice === undefined) {
    throw new MotifError(`${model} has no per-image price`, 0);
  }
  if (model === "grok-image-2") {
    // fal tiers Grok Imagine Image 2.0 at medium quality: 1K $0.06, 2K $0.08
    // (Motif defaults to 2K when omitted), and edits add $0.01 per input image.
    const perImage = resolution === "1K" ? 0.06 : 0.08;
    return perImage * numImages + 0.01 * editImages;
  }
  if (model === "grok-image-quality") {
    // fal tiers Grok Imagine Image Quality: 1K $0.05, 2K $0.07 (Motif defaults
    // to 2K when omitted), and edits add $0.01 per input image.
    const perImage = resolution === "1K" ? 0.05 : 0.07;
    return perImage * numImages + 0.01 * editImages;
  }
  if (model === "banana" && resolution === "4K") {
    return configuredPrice * 2 * numImages;
  }
  if (model === "seedream5.5") {
    // fal tiers Seedream 5.5: 1K $0.03, 2K $0.0525, 4K $0.1185 (Motif defaults
    // to 2K when omitted), and each output of an edit adds $0.012 per input.
    const perImage =
      resolution === "1K" ? 0.03 : resolution === "4K" ? 0.1185 : 0.0525;
    return (perImage + 0.012 * editImages) * numImages;
  }
  if (model === "seedream5" && (resolution === "2K" || resolution === "4K")) {
    // fal tiers Seedream v5 Pro: $0.0675 up to 1536², $0.135 up to 2048²
    // (2K/4K settings map to the larger, doubled tier).
    return configuredPrice * 2 * numImages;
  }
  if (model === "banana2") {
    // fal tiers nano-banana-2 by resolution: 0.5K $0.06, 1K $0.08, 2K $0.12, 4K $0.16
    const multiplier =
      resolution === "4K"
        ? 2
        : resolution === "2K"
          ? 1.5
          : resolution === "0.5K"
            ? 0.75
            : 1;
    return configuredPrice * multiplier * numImages;
  }
  return configuredPrice * numImages;
}
