import type {
  GenerateImageResult,
  ImageModel,
  ImageModelProviderMetadata,
} from "ai";

import type { MotifImageDeps } from "../src/image/deps";

/** The options object the underlying `generateImage` (or its fake) receives. */
export type GenerateImageArgs = Parameters<
  NonNullable<MotifImageDeps["generateImage"]>
>[0];

/**
 * The options object an AI SDK `ImageModelV4`'s `doGenerate` receives. Derived
 * from the `ImageModel` union (no `@ai-sdk/provider` import, which is nested).
 */
export type DoGenerateOptions = Parameters<
  Extract<ImageModel, { specificationVersion: "v4" }>["doGenerate"]
>[0];

/**
 * A cast-free fake `ImageModel` (ImageModelV4 shape). It performs no network
 * I/O — `doGenerate` resolves (or rejects) locally — so the REAL `generateImage`
 * from `ai` can be driven fully offline (mirroring bench/test/runner.test.ts).
 */
export function fakeImageModel(
  opts: {
    throwErr?: boolean;
    onCall?: (options: DoGenerateOptions) => void;
  } = {}
): ImageModel {
  return {
    specificationVersion: "v4",
    provider: "openrouter",
    modelId: "fake",
    maxImagesPerCall: 4,
    async doGenerate(options: DoGenerateOptions) {
      await Promise.resolve();
      opts.onCall?.(options);

      if (opts.throwErr === true) {
        throw new Error("fake provider failure");
      }

      // PNG signature bytes so `generateImage` detects an image/png media type.
      return {
        images: [
          new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
        ],
        warnings: [],
        response: {
          timestamp: new Date(0),
          modelId: "fake",
          headers: undefined,
        },
      };
    },
  };
}

/** Per-call provider metadata and response headers for a fake result. */
export interface FakeCall {
  providerMetadata?: ImageModelProviderMetadata;
  headers?: Record<string, string>;
}

/** Build a typed `GenerateImageResult` for fake `generateImage` injections. */
export function fakeResult(
  overrides: Partial<GenerateImageResult> = {},
  call: FakeCall = {}
): GenerateImageResult {
  const file = {
    base64: "AAAA",
    uint8Array: new Uint8Array([1, 2, 3]),
    mediaType: "image/png",
  };

  const response = {
    timestamp: new Date(0),
    modelId: "fake",
    headers: call.headers,
  };

  const providerMetadata = call.providerMetadata ?? {};
  // The AI SDK still returns its deprecated aggregate fields; built untyped so
  // the fake stays a complete `GenerateImageResult` without reading them.
  const aggregate = { responses: [response], providerMetadata };

  return {
    image: file,
    images: [file],
    calls: [{ images: [file], providerMetadata, response, warnings: [] }],
    warnings: [],
    ...aggregate,
    usage: {
      inputTokens: undefined,
      outputTokens: undefined,
      totalTokens: undefined,
    },
    ...overrides,
  };
}
