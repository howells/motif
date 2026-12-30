/**
 * What a generation request bills and which body keys the caller owns. Both
 * read the body as sent, `params` included, because fal bills that body.
 */

import { estimateCost } from "./cost";
import type { TaskInput } from "./task-client";
import { isPresent, projected } from "./task-plan-shared";
import type { CarriedField } from "./task-plan-shared";
import type { ResolvedCost } from "./tool-cost";
import type { ModelConfig } from "./types";

/** Projected cost from the image count in the body as sent, `params` included. */
export function generationCost(
  model: string,
  config: ModelConfig,
  body: Record<string, unknown>
): ResolvedCost {
  const count =
    config.supportsNumImages && typeof body.num_images === "number"
      ? body.num_images
      : 1;

  return projected(estimateCost(model, count));
}

/** Body keys each TaskInput field sets, so `params` can't replace them. */
const GENERATION_KEYS: Readonly<
  Partial<Record<CarriedField, readonly string[]>>
> = {
  aspect: ["aspect_ratio", "image_size"],
  count: ["num_images"],
  lens: ["prompt"],
  look: ["prompt"],
  mood: ["prompt"],
  outputFormat: ["output_format"],
  prompt: ["prompt"],
  resolution: ["resolution", "image_size"],
  seed: ["seed"],
  shot: ["prompt"],
  transparent: ["background", "output_format"],
};

/**
 * Keys owned by the caller's fields, regardless of value: a caller who
 * passed `count: 1` has set `num_images`, even though 1 is also the default.
 * Source, mask and reference fields are URL keys, refused by `mergeParams`.
 */
export function ownedGenerationKeys(input: TaskInput): Set<string> {
  const owned = new Set(["prompt"]);

  for (const [field, keys] of Object.entries(GENERATION_KEYS)) {
    if (isCarriedField(field) && isPresent(input, field)) {
      for (const key of keys) {
        owned.add(key);
      }
    }
  }

  return owned;
}

function isCarriedField(field: string): field is CarriedField {
  return Object.hasOwn(GENERATION_KEYS, field);
}
