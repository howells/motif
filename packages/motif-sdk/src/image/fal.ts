/**
 * fal provider adapter.
 *
 * Builds a Vercel AI SDK `ImageModel` from `@ai-sdk/fal`. Building a model
 * performs no network I/O — the request only happens when `generateImage`
 * invokes `model.doGenerate`. This is the lightweight fal *image* adapter; the
 * Task client (`createMotif`) runs fal's queue, upload and tools.
 *
 * ENDPOINT QUIRK (Phase 0): fal's gpt-image endpoint wants `image_size` as a
 * STRING enum (e.g. "1024x1024"), passed at generate time via
 * `providerOptions.fal.image_size` — NOT the AI SDK's generic `size` object.
 * This adapter does NOT auto-inject it; callers pass `providerOptions` when they
 * need a specific size. Example:
 *   img.generate({
 *     provider: "fal",
 *     model: "fal-ai/gpt-image-1.5",
 *     prompt: "...",
 *     providerOptions: { fal: { image_size: "1024x1024" } },
 *   });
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
 * How a registered fal edit endpoint takes its input images, from the
 * registry's `editImagesField` (default `image_urls`). `@ai-sdk/fal` sends only
 * the first image as `image_url` unless told otherwise, which list-only
 * endpoints reject and which silently drops every reference after the first.
 * Undefined for an endpoint the registry does not list as an edit route.
 */
export function falEditImagesField(
  modelId: string
): "image_urls" | "image_url" | undefined {
  const config = Object.values(MODELS).find(
    (entry) => entry.editEndpoint === modelId
  );
  return config === undefined
    ? undefined
    : (config.editImagesField ?? "image_urls");
}

/** The fal provider adapter registered in the provider registry. */
export const falAdapter: ImageProviderAdapter = {
  id: "fal",
  apiKeyEnv: FAL_API_KEY_ENV,
  resolveModel,
  priceUsdByModel: FAL_IMAGE_PRICE_USD,
};
