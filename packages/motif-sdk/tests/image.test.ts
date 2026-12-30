import { describe, expect, it } from "vitest";

import { createMotifImage } from "../src/image/index";
import type { ImageProviderId } from "../src/image/index";
import { MotifError } from "../src/index";
import { fakeImageModel, fakeResult } from "./image-fixtures";
import type { DoGenerateOptions, GenerateImageArgs } from "./image-fixtures";

/**
 * A minimal stand-in for the AI SDK's `APICallError`: an `Error` subclass that
 * carries the HTTP status on `statusCode` (a number) and NOT in the message —
 * exactly the shape the phase-A live spike confirmed. Used to prove
 * `toMotifError` lifts `statusCode` onto `MotifError.status`.
 */
class FakeApiCallError extends Error {
  readonly statusCode: number;
  constructor(message: string, statusCode: number) {
    super(message);
    // Mirrors the AI SDK APICallError name ("AI_APICallError"); `toMotifError`
    // keys off `statusCode`, not the name, so the exact string is immaterial.
    this.name = "FakeApiCallError";
    this.statusCode = statusCode;
  }
}

describe("createMotifImage.generate", () => {
  it("resolves ok against a fake ImageModel via the real generateImage seam", async () => {
    const img = createMotifImage(
      { openrouter: { apiKey: "test-key" } },
      { resolveModel: () => fakeImageModel() }
    );

    const result = await img.generate({
      prompt: "a bare concrete wall",
      model: "gemini-3.1-flash-image-preview",
    });

    expect(result.isOk()).toBe(true);

    if (result.isOk()) {
      expect(result.value.images).toHaveLength(1);
      expect(result.value.images[0]?.uint8Array.length).toBeGreaterThan(0);
      expect(result.value.provider).toBe("openrouter");
      expect(result.value.model).toBe("gemini-3.1-flash-image-preview");
      expect(result.value.cost.source).toBe("table");
      expect(result.value.cost.usd).toBeGreaterThan(0);
    }
  });

  it("surfaces a requestId when the provider metadata carries one", async () => {
    const img = createMotifImage(
      {},
      {
        resolveModel: () => fakeImageModel(),
        generateImage: async () => {
          await Promise.resolve();

          return fakeResult(
            {},
            {
              providerMetadata: {
                openrouter: { images: [], requestId: "req_123" },
              },
            }
          );
        },
      }
    );

    const result = await img.generate({
      prompt: "x",
      model: "gemini-3.1-flash-image-preview",
    });

    expect(result.isOk()).toBe(true);

    if (result.isOk()) {
      expect(result.value.requestId).toBe("req_123");
    }
  });

  it("passes the explicit model straight through to the resolved adapter", async () => {
    const seen: { provider: ImageProviderId; modelId: string }[] = [];

    const img = createMotifImage(
      {},
      {
        resolveModel: (provider, modelId) => {
          seen.push({ provider, modelId });

          return fakeImageModel();
        },
      }
    );

    const result = await img.generate({
      prompt: "x",
      model: "custom-model-x",
    });

    expect(result.isOk()).toBe(true);
    expect(seen).toStrictEqual([
      { provider: "openrouter", modelId: "custom-model-x" },
    ]);

    if (result.isOk()) {
      expect(result.value.model).toBe("custom-model-x");
    }
  });

  it("prefers a provider-metadata cost over the static table", async () => {
    const img = createMotifImage(
      {},
      {
        resolveModel: () => fakeImageModel(),
        generateImage: async () => {
          await Promise.resolve();

          return fakeResult(
            {},
            { providerMetadata: { openrouter: { images: [], cost: 0.5 } } }
          );
        },
      }
    );

    const result = await img.generate({
      prompt: "x",
      model: "gemini-2.5-flash-image",
    });

    expect(result.isOk()).toBe(true);

    if (result.isOk()) {
      expect(result.value.cost.source).toBe("provider-metadata");
      expect(result.value.cost.usd).toBe(0.5);
    }
  });

  it("returns Result.err when the model throws — no exception escapes", async () => {
    const img = createMotifImage(
      { openrouter: { apiKey: "test-key" } },
      { resolveModel: () => fakeImageModel({ throwErr: true }) }
    );

    const result = await img.generate({
      prompt: "x",
      model: "gemini-2.5-flash-image",
    });

    expect(result.isErr()).toBe(true);

    if (result.isErr()) {
      expect(result.error).toBeInstanceOf(MotifError);
    }
  });

  it("propagates a missing-key error as Result.err via the real adapter", async () => {
    // No apiKey in config and no env key — the openrouter adapter throws, which must
    // be captured as a Result.err rather than escaping.
    const previous = process.env.OPENROUTER_API_KEY;
    delete process.env.OPENROUTER_API_KEY;

    try {
      const img = createMotifImage(
        { defaultProvider: "openrouter" },
        {
          generateImage: async () => {
            await Promise.resolve();

            return fakeResult();
          },
        }
      );

      const result = await img.generate({
        prompt: "x",
        model: "gemini-2.5-flash-image",
      });

      expect(result.isErr()).toBe(true);

      if (result.isErr()) {
        expect(result.error).toBeInstanceOf(MotifError);
        expect(result.error.message).toContain("OPENROUTER_API_KEY");
      }
    } finally {
      if (previous !== undefined) {
        process.env.OPENROUTER_API_KEY = previous;
      }
    }
  });

  it("passes the generate prompt string down to the model's doGenerate", async () => {
    let captured: DoGenerateOptions | undefined;

    const img = createMotifImage(
      { openrouter: { apiKey: "test-key" } },
      {
        resolveModel: () =>
          fakeImageModel({
            onCall: (options) => {
              captured = options;
            },
          }),
      }
    );

    const result = await img.generate({
      prompt: "a bare concrete wall",
      model: "gemini-2.5-flash-image",
    });

    expect(result.isOk()).toBe(true);
    expect(captured?.prompt).toBe("a bare concrete wall");
    // A text→image call carries no input files.
    expect(captured?.files).toBeUndefined();
  });

  it("returns Result.err naming an unknown provider", async () => {
    // No injected resolveModel: the real adapter registry must run to reject
    // an unsupported provider id.
    const img = createMotifImage({});

    const result = await img.generate({
      prompt: "x",
      provider: "not-real",
      model: "some-model",
    });

    expect(result.isErr()).toBe(true);

    if (result.isErr()) {
      expect(result.error).toBeInstanceOf(MotifError);
      expect(result.error.message).toContain("not-real");
    }
  });

  it("forwards n, size, seed, signal, and providerOptions to generateImage", async () => {
    const controller = new AbortController();
    let call: GenerateImageArgs | undefined;

    const img = createMotifImage(
      {},
      {
        resolveModel: () => fakeImageModel(),
        generateImage: async (options) => {
          await Promise.resolve();
          call = options;

          return fakeResult();
        },
      }
    );

    const result = await img.generate({
      prompt: "x",
      model: "gemini-2.5-flash-image",
      n: 3,
      size: "512x512",
      seed: 42,
      signal: controller.signal,
      providerOptions: { openrouter: { style: "vivid" } },
    });

    expect(result.isOk()).toBe(true);
    expect(call?.n).toBe(3);
    expect(call?.size).toBe("512x512");
    expect(call?.seed).toBe(42);
    expect(call?.abortSignal).toBe(controller.signal);
    expect(call?.providerOptions).toStrictEqual({
      openrouter: { style: "vivid" },
    });
  });

  it("forwards aspectRatio to generateImage", async () => {
    let call: GenerateImageArgs | undefined;

    const img = createMotifImage(
      {},
      {
        resolveModel: () => fakeImageModel(),
        generateImage: async (options) => {
          await Promise.resolve();
          call = options;

          return fakeResult();
        },
      }
    );

    const result = await img.generate({
      prompt: "x",
      model: "gemini-2.5-flash-image",
      aspectRatio: "16:9",
    });

    expect(result.isOk()).toBe(true);
    expect(call?.aspectRatio).toBe("16:9");
  });

  it("extracts a requestId from an x-goog-request-id response header", async () => {
    const img = createMotifImage(
      {},
      {
        resolveModel: () => fakeImageModel(),
        generateImage: async () => {
          await Promise.resolve();

          return fakeResult(
            {},
            { headers: { "x-goog-request-id": "goog_req_9" } }
          );
        },
      }
    );

    const result = await img.generate({
      prompt: "x",
      model: "gemini-2.5-flash-image",
    });

    expect(result.isOk()).toBe(true);

    if (result.isOk()) {
      expect(result.value.requestId).toBe("goog_req_9");
    }
  });

  it("reports cost source 'unknown' for a model absent from the price table", async () => {
    const img = createMotifImage({}, { resolveModel: () => fakeImageModel() });

    const result = await img.generate({
      prompt: "x",
      model: "totally-unpriced-model",
    });

    expect(result.isOk()).toBe(true);

    if (result.isOk()) {
      expect(result.value.cost.source).toBe("unknown");
      expect(result.value.cost.usd).toBeNull();
    }
  });

  it("surfaces provider warnings on the result", async () => {
    const img = createMotifImage(
      {},
      {
        resolveModel: () => fakeImageModel(),
        generateImage: async () => {
          await Promise.resolve();

          return fakeResult({
            warnings: [
              {
                type: "unsupported",
                feature: "size",
                details: "ignored; aspectRatio wins",
              },
              { type: "other", message: "adjusted aspect ratio" },
            ],
          });
        },
      }
    );

    const result = await img.generate({
      prompt: "x",
      model: "gemini-2.5-flash-image",
    });

    expect(result.isOk()).toBe(true);

    if (result.isOk()) {
      expect(result.value.warnings).toHaveLength(2);
      expect(result.value.warnings?.[0]).toContain("size");
      expect(result.value.warnings?.[1]).toBe("adjusted aspect ratio");
    }
  });

  it("omits the warnings field when the provider returns none", async () => {
    const img = createMotifImage(
      { openrouter: { apiKey: "test-key" } },
      { resolveModel: () => fakeImageModel() }
    );

    const result = await img.generate({
      prompt: "x",
      model: "gemini-2.5-flash-image",
    });

    expect(result.isOk()).toBe(true);

    if (result.isOk()) {
      expect(result.value.warnings).toBeUndefined();
    }
  });

  it("returns Result.err when providerOptions carries a bigint (non-JSON)", async () => {
    const img = createMotifImage(
      { openrouter: { apiKey: "test-key" } },
      { resolveModel: () => fakeImageModel() }
    );

    const result = await img.generate({
      prompt: "x",
      model: "gemini-2.5-flash-image",
      providerOptions: { openrouter: { big: 10n } },
    });

    expect(result.isErr()).toBe(true);

    if (result.isErr()) {
      expect(result.error).toBeInstanceOf(MotifError);
      expect(result.error.message).toContain("providerOptions");
    }
  });

  it("returns Result.err when providerOptions carries a function (non-JSON)", async () => {
    const img = createMotifImage(
      { openrouter: { apiKey: "test-key" } },
      { resolveModel: () => fakeImageModel() }
    );

    const result = await img.generate({
      prompt: "x",
      model: "gemini-2.5-flash-image",
      providerOptions: { openrouter: { cb: () => 1 } },
    });

    expect(result.isErr()).toBe(true);

    if (result.isErr()) {
      expect(result.error).toBeInstanceOf(MotifError);
    }
  });

  it("lifts an AI-SDK APICallError statusCode onto MotifError.status", async () => {
    const img = createMotifImage(
      { openrouter: { apiKey: "test-key" } },
      {
        resolveModel: () => fakeImageModel(),
        generateImage: async () => {
          await Promise.resolve();
          throw new FakeApiCallError("Too Many Requests", 429);
        },
      }
    );

    const result = await img.generate({
      prompt: "x",
      model: "gemini-2.5-flash-image",
    });

    expect(result.isErr()).toBe(true);

    if (result.isErr()) {
      expect(result.error).toBeInstanceOf(MotifError);
      // Callers branch on `error.status === 429`, not the message text.
      expect(result.error.status).toBe(429);
      expect(result.error.message).toBe("Too Many Requests");
    }
  });

  it("maps a plain Error (no statusCode) to status 0", async () => {
    const img = createMotifImage(
      { openrouter: { apiKey: "test-key" } },
      {
        resolveModel: () => fakeImageModel(),
        generateImage: async () => {
          await Promise.resolve();
          throw new Error("local failure");
        },
      }
    );

    const result = await img.generate({
      prompt: "x",
      model: "gemini-2.5-flash-image",
    });

    expect(result.isErr()).toBe(true);

    if (result.isErr()) {
      expect(result.error.status).toBe(0);
      expect(result.error.message).toBe("local failure");
    }
  });

  it("forwards headers to generateImage (fal non-retained IO)", async () => {
    let call: GenerateImageArgs | undefined;

    const img = createMotifImage(
      {},
      {
        resolveModel: () => fakeImageModel(),
        generateImage: async (options) => {
          await Promise.resolve();
          call = options;

          return fakeResult();
        },
      }
    );

    const result = await img.generate({
      prompt: "x",
      model: "gemini-2.5-flash-image",
      headers: { "X-Fal-Store-IO": "0" },
    });

    expect(result.isOk()).toBe(true);
    expect(call?.headers).toStrictEqual({ "X-Fal-Store-IO": "0" });
  });
});
