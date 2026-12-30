import { describe, expect, it } from "vitest";

import { createMotifImage } from "../src/image/index";
import type { ImageProviderId } from "../src/image/index";
import { MotifError } from "../src/index";
import { MODELS } from "../src/models";
import { fakeImageModel, fakeResult } from "./image-fixtures";

describe("createMotifImage — fal explicit-model pricing", () => {
  it("prices an explicit fal endpoint from the MODELS registry (source 'table')", async () => {
    const img = createMotifImage(
      { fal: { apiKey: "test-key" } },
      { resolveModel: () => fakeImageModel() }
    );

    const result = await img.generate({
      prompt: "x",
      provider: "fal",
      model: "meta/muse-image-2",
    });

    expect(result.isOk()).toBe(true);

    if (result.isOk()) {
      expect(result.value.model).toBe("meta/muse-image-2");
      expect(result.value.cost.source).toBe("table");
      // Muse Image 2's price comes from MODELS["muse-image-2"], not 0/"unknown".
      expect(result.value.cost.usd).toBe(
        MODELS["muse-image-2"]?.pricePerImageUsd
      );
      expect(result.value.cost.usd).toBeGreaterThan(0);
    }
  });
});

/**
 * Phase 1b providers. Each case documents a representative model id for that
 * provider, its static table price for that model, and the env var its real
 * adapter reads. All exercised offline via the injected fake `resolveModel`
 * (dispatch/cost) or the real adapter with the env var removed (missing-key).
 */
interface ProviderCase {
  provider: ImageProviderId;
  apiKeyEnv: string;
  config: Parameters<typeof createMotifImage>[0];
  /** A representative model id for this provider. */
  defaultModel: string;
  /** Whether the static table prices `defaultModel`. */
  priced: boolean;
}

const PROVIDER_CASES: ProviderCase[] = [
  {
    provider: "openai",
    apiKeyEnv: "OPENAI_API_KEY",
    config: { openai: { apiKey: "test-key" } },
    defaultModel: "gpt-image-2.6-flare",
    priced: false,
  },
  {
    provider: "replicate",
    apiKeyEnv: "REPLICATE_API_TOKEN",
    config: { replicate: { apiToken: "test-token" } },
    defaultModel: "black-forest-labs/flux-1.1-pro-ultra",
    priced: true,
  },
  {
    provider: "fal",
    apiKeyEnv: "FAL_KEY",
    config: { fal: { apiKey: "test-key" } },
    defaultModel: "meta/muse-image-2",
    priced: true,
  },
];

describe.each(PROVIDER_CASES)(
  "createMotifImage — $provider provider",
  ({ provider, apiKeyEnv, config, defaultModel, priced }) => {
    it("dispatches an explicit model through the registry to the right ImageModel", async () => {
      const seen: { provider: ImageProviderId; modelId: string }[] = [];

      const img = createMotifImage(config, {
        resolveModel: (resolvedProvider, modelId) => {
          seen.push({ provider: resolvedProvider, modelId });

          return fakeImageModel();
        },
      });

      const result = await img.generate({
        prompt: "x",
        provider,
        model: defaultModel,
      });

      expect(result.isOk()).toBe(true);
      expect(seen).toStrictEqual([{ provider, modelId: defaultModel }]);
    });

    it("dispatches edit through the registry to the right ImageModel", async () => {
      const seen: { provider: ImageProviderId; modelId: string }[] = [];

      const img = createMotifImage(config, {
        resolveModel: (resolvedProvider, modelId) => {
          seen.push({ provider: resolvedProvider, modelId });

          return fakeImageModel();
        },
      });

      const result = await img.edit({
        provider,
        model: defaultModel,
        images: [new Uint8Array([1, 2, 3])],
        instruction: "apply texture",
      });

      expect(result.isOk()).toBe(true);
      expect(seen).toStrictEqual([{ provider, modelId: defaultModel }]);

      if (result.isOk()) {
        expect(result.value.provider).toBe(provider);
        expect(result.value.model).toBe(defaultModel);
      }
    });

    it("reports a table price only when a per-image estimate is known", async () => {
      const img = createMotifImage(config, {
        resolveModel: () => fakeImageModel(),
      });

      const result = await img.generate({
        prompt: "x",
        provider,
        model: defaultModel,
      });

      expect(result.isOk()).toBe(true);

      if (result.isOk()) {
        expect(result.value.cost.source).toBe(priced ? "table" : "unknown");

        if (priced) {
          expect(result.value.cost.usd).toBeGreaterThan(0);
        } else {
          expect(result.value.cost.usd).toBeNull();
        }
      }
    });

    it("returns Result.err (no throw) when the real adapter finds no key", async () => {
      const previous = process.env[apiKeyEnv];
      Reflect.deleteProperty(process.env, apiKeyEnv);

      try {
        // No injected resolveModel: the REAL adapter runs and must throw a
        // MotifError for the missing key, captured as a Result.err.
        const img = createMotifImage(
          { defaultProvider: provider },
          {
            generateImage: async () => {
              await Promise.resolve();

              return fakeResult();
            },
          }
        );

        const result = await img.generate({ prompt: "x", model: defaultModel });

        expect(result.isErr()).toBe(true);

        if (result.isErr()) {
          expect(result.error).toBeInstanceOf(MotifError);
          expect(result.error.message).toContain(apiKeyEnv);
        }
      } finally {
        if (previous !== undefined) {
          process.env[apiKeyEnv] = previous;
        }
      }
    });
  }
);
