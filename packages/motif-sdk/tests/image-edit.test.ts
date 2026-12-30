import { describe, expect, it } from "vitest";

import { createMotifImage } from "../src/image/index";
import { MotifError } from "../src/index";
import { fakeImageModel, fakeResult } from "./image-fixtures";
import type { DoGenerateOptions, GenerateImageArgs } from "./image-fixtures";

describe("createMotifImage.edit", () => {
  it("passes images + instruction (text) + mask into the underlying call", async () => {
    const roomBytes = new Uint8Array([1, 1, 1]);
    const tileBytes = new Uint8Array([2, 2, 2]);
    const maskBytes = new Uint8Array([3, 3, 3]);

    let lastCall: GenerateImageArgs | undefined;

    const img = createMotifImage(
      {},
      {
        resolveModel: () => fakeImageModel(),
        generateImage: async (options) => {
          await Promise.resolve();
          lastCall = options;

          return fakeResult();
        },
      }
    );

    const result = await img.edit({
      model: "gemini-3.1-flash-image-preview",
      images: [roomBytes, tileBytes],
      instruction:
        "Apply the oak texture from image 2 onto the wall in image 1.",
      mask: maskBytes,
    });

    expect(result.isOk()).toBe(true);

    if (!lastCall || typeof lastCall.prompt === "string") {
      throw new Error("expected an object prompt with images/text/mask");
    }

    const { prompt } = lastCall;

    expect(prompt.images).toStrictEqual([roomBytes, tileBytes]);
    expect(prompt.text).toBe(
      "Apply the oak texture from image 2 onto the wall in image 1."
    );
    expect(prompt.mask).toBe(maskBytes);
  });

  it("resolves ok end-to-end through the real generateImage seam", async () => {
    const img = createMotifImage(
      { openrouter: { apiKey: "test-key" } },
      { resolveModel: () => fakeImageModel() }
    );

    const result = await img.edit({
      model: "gemini-2.5-flash-image",
      images: [new Uint8Array([9, 9, 9])],
      instruction: "brighten the wall",
    });

    expect(result.isOk()).toBe(true);

    if (result.isOk()) {
      expect(result.value.images).toHaveLength(1);
      expect(result.value.provider).toBe("openrouter");
    }
  });

  it("maps edit images/text/mask to the model's files/prompt/mask (real generateImage)", async () => {
    const roomBytes = new Uint8Array([1, 1, 1]);
    const tileBytes = new Uint8Array([2, 2, 2]);
    const maskBytes = new Uint8Array([3, 3, 3]);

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

    const result = await img.edit({
      model: "gemini-2.5-flash-image",
      images: [roomBytes, tileBytes],
      instruction: "Apply the oak texture from image 2 onto image 1.",
      mask: maskBytes,
    });

    expect(result.isOk()).toBe(true);
    expect(captured?.prompt).toBe(
      "Apply the oak texture from image 2 onto image 1."
    );
    expect(captured?.files).toHaveLength(2);

    const file0 = captured?.files?.[0];

    expect(file0?.type).toBe("file");

    if (file0?.type === "file") {
      expect(file0.data).toStrictEqual(roomBytes);
    }

    const file1 = captured?.files?.[1];

    if (file1?.type === "file") {
      expect(file1.data).toStrictEqual(tileBytes);
    }

    const mask = captured?.mask;

    expect(mask?.type).toBe("file");

    if (mask?.type === "file") {
      expect(mask.data).toStrictEqual(maskBytes);
    }
  });

  it("sends every image to a fal list endpoint as image_urls", async () => {
    let lastCall: GenerateImageArgs | undefined;

    const img = createMotifImage(
      { fal: { apiKey: "test-key" } },
      {
        resolveModel: () => fakeImageModel(),
        generateImage: async (options) => {
          await Promise.resolve();
          lastCall = options;

          return fakeResult();
        },
      }
    );

    const result = await img.edit({
      provider: "fal",
      model: "openai/gpt-image-2.6/sunburst/edit",
      images: [new Uint8Array([1]), new Uint8Array([2])],
      instruction: "lay image 2 on the wall in image 1",
    });

    expect(result.isOk()).toBe(true);
    expect(lastCall?.providerOptions?.fal).toStrictEqual({
      useMultipleImages: true,
    });
  });

  it("returns Result.err when the model throws in edit()", async () => {
    const img = createMotifImage(
      { openrouter: { apiKey: "test-key" } },
      { resolveModel: () => fakeImageModel({ throwErr: true }) }
    );

    const result = await img.edit({
      model: "gemini-2.5-flash-image",
      images: [new Uint8Array([9, 9, 9])],
      instruction: "brighten the wall",
    });

    expect(result.isErr()).toBe(true);

    if (result.isErr()) {
      expect(result.error).toBeInstanceOf(MotifError);
    }
  });

  it("forwards headers to generateImage in edit()", async () => {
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

    const result = await img.edit({
      model: "gemini-2.5-flash-image",
      images: [new Uint8Array([9, 9, 9])],
      instruction: "brighten the wall",
      headers: { "X-Fal-Store-IO": "0" },
    });

    expect(result.isOk()).toBe(true);
    expect(call?.headers).toStrictEqual({ "X-Fal-Store-IO": "0" });
  });
});
