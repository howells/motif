/**
 * fal provider adapter.
 *
 * Builds a Vercel AI SDK `ImageModel` from `@ai-sdk/fal`. Building a model
 * performs no network I/O — the request only happens when `generateImage`
 * invokes `model.doGenerate`. This is the lightweight fal *image* adapter; the
 * Task client (`createMotif`) runs fal's queue, upload and tools.
 */

import { createFal } from "@ai-sdk/fal";
import type { ImageModel } from "ai";

import { MotifError } from "../errors";
import { MODELS } from "../models";
import type { FalFetch } from "../types";
import { toProviderFetch } from "./fetch";
import type { ImageProviderAdapter } from "./provider";

/** Env var read for the fal key when `apiKey` is not supplied in config. */
export const FAL_API_KEY_ENV = "FAL_KEY";

/**
 * Static fal USD/image, keyed by fal endpoint id (generation and edit).
 * Derived directly from `MODELS` (`../models`) so new models and edit routes
 * are priced automatically without maintaining a second hand-edited table.
 */
const FAL_IMAGE_PRICE_USD: Readonly<Record<string, number>> = (() => {
  const prices: Record<string, number> = {};

  for (const config of Object.values(MODELS)) {
    if (typeof config.pricePerImageUsd !== "number") {
      continue;
    }

    prices[config.endpoint] = config.pricePerImageUsd;

    if (config.editEndpoint !== undefined) {
      prices[config.editEndpoint] = config.pricePerImageUsd;
    }
  }

  return prices;
})();

/**
 * Build a fal `ImageModel`. Prefers the passed `apiKey`, else the `FAL_KEY` env
 * var. Throws `MotifError` when neither is present (callers translate this into
 * a `Result.err`).
 */
export function resolveModel(
  modelId: string,
  apiKey?: string,
  fetch?: FalFetch
): ImageModel {
  const key = apiKey ?? process.env[FAL_API_KEY_ENV];

  if (key === undefined || key === "") {
    throw new MotifError(
      `fal image generation requires an API key (config.fal.apiKey or ${FAL_API_KEY_ENV})`,
      0
    );
  }

  return createFal({ apiKey: key, ...toProviderFetch(fetch) }).image(modelId);
}

/**
 * Whether an endpoint is a registered fal edit route, all of which take
 * `image_urls`. `@ai-sdk/fal` sends only the first image as `image_url` unless
 * told otherwise, which silently drops every reference after the first.
 */
export function isFalEditEndpoint(modelId: string): boolean {
  return Object.values(MODELS).some((entry) => entry.editEndpoint === modelId);
}

/** The fal provider adapter registered in the provider registry. */
export const falAdapter: ImageProviderAdapter = {
  id: "fal",
  apiKeyEnv: FAL_API_KEY_ENV,
  resolveModel,
  priceUsdByModel: FAL_IMAGE_PRICE_USD,
};
