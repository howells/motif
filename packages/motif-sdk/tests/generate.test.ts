import { describe, expect, it } from "vitest";

import { estimateCost } from "../src/cost";
import { buildGenerateBody } from "../src/generate";
import { ImageSizeBoundsError } from "../src/index";
import { buildFalToolRequest } from "../src/tools";

describe(buildGenerateBody, () => {
  it.each([
    ["sunburst", "openai/gpt-image-2.6/sunburst"],
    ["sunburst2.5", "openai/gpt-image-2.5/sunburst"],
  ])("routes %s generation and masked editing", (model, route) => {
    const generated = buildGenerateBody({
      model,
      prompt: "A ceramic vase",
      quality: "xhigh",
      transparent: true,
    });

    expect(generated.endpoint).toBe(`${route}/text-to-image`);
    expect(generated.body).toMatchObject({
      quality: "xhigh",
      background: "transparent",
      output_format: "png",
    });
    expect(generated.body).not.toHaveProperty("reasoning_effort");

    const edited = buildGenerateBody({
      model,
      prompt: "Change the glaze",
      quality: "max",
      editImageUrls: ["https://example.com/vase.png"],
      maskImageUrl: "https://example.com/mask.png",
    });

    expect(edited.endpoint).toBe(`${route}/edit`);
    expect(edited.body).toMatchObject({
      quality: "max",
      mask_url: "https://example.com/mask.png",
      image_urls: ["https://example.com/vase.png"],
    });
    expect(edited.body).not.toHaveProperty("mask_image_url");
    // An edit with no aspect keeps the edited image's shape.
    expect(edited.body.image_size).toBe("auto");
    expect(
      buildGenerateBody({
        aspect: "16:9",
        editImageUrls: ["https://example.com/vase.png"],
        model,
        prompt: "Change the glaze",
      }).body.image_size
    ).not.toBe("auto");
    expect(estimateCost(model)).toBeNull();
    expect(() =>
      buildGenerateBody({
        model,
        prompt: "Change the glaze",
        editImageUrls: Array.from(
          { length: 17 },
          () => "https://example.com/vase.png"
        ),
      })
    ).toThrow("at most 16 reference images");
  });

  it.each(["sunburst", "sunburst2.5"])(
    "runs %s at high quality, with an explicit override",
    (model) => {
      expect(
        buildGenerateBody({ model, prompt: "A poster" }).body
      ).toMatchObject({ quality: "high" });

      const low = buildGenerateBody({
        model,
        prompt: "A poster",
        quality: "low",
      }).body;

      expect(low.quality).toBe("low");
      expect(low).not.toHaveProperty("reasoning_effort");
    }
  );

  it("routes Nano Banana 3 generation, 8K, references, and medium thinking", () => {
    const reference = "https://example.com/reference.png";

    const generated = buildGenerateBody({
      aspect: "16:9",
      model: "banana3",
      prompt: "A sunlit linen tabletop",
      resolution: "8K",
      thinkingLevel: "medium",
    });

    expect(generated.endpoint).toBe("google/nano-banana-3");
    expect(generated.body).toMatchObject({
      aspect_ratio: "16:9",
      output_format: "png",
      resolution: "8K",
      thinking_level: "medium",
    });

    const edited = buildGenerateBody({
      aspect: "8:1",
      editImageUrls: [reference],
      model: "banana3",
      prompt: "Change the glaze to cobalt",
      resolution: "4K",
    });

    expect(edited.endpoint).toBe("google/nano-banana-3/edit");
    expect(edited.body).toMatchObject({
      aspect_ratio: "8:1",
      image_urls: [reference],
      resolution: "4K",
    });
    expect(estimateCost("banana3")).toBeNull();
    expect(() =>
      buildGenerateBody({
        model: "banana3",
        prompt: "A poster",
        resolution: "0.5K",
      })
    ).toThrow("resolution must be one of 1K, 2K, 4K, 8K");
    expect(() =>
      buildGenerateBody({
        editImageUrls: Array.from({ length: 15 }, () => reference),
        model: "banana3",
        prompt: "A poster",
      })
    ).toThrow("at most 14 reference images");
  });

  it("routes MAI 2.7's edit in the source's own size", () => {
    const reference = "https://example.com/reference.png";

    const mai = buildGenerateBody({
      model: "mai-image-2.7",
      prompt: "A poster",
      editImageUrls: [reference],
    });

    expect(mai.endpoint).toBe("microsoft/mai-image-2.7/edit");
    expect(mai.body.image_urls).toEqual([reference]);
    expect(mai.body).not.toHaveProperty("image_size");
    expect(() =>
      buildGenerateBody({
        model: "mai-image-2.7",
        prompt: "A poster",
        editImageUrls: Array.from({ length: 6 }, () => reference),
      })
    ).toThrow("at most 5 reference");
  });

  it("enriches creative direction before building the fal request body", () => {
    const { body } = buildGenerateBody({
      creative: {
        mood: "nocturne",
      },
      model: "banana3",
      prompt: "luxury watch on black marble",
    });

    expect(body.prompt).toMatch(/^Luxury watch on black marble\. \S/);
    expect(body.prompt).not.toBe("luxury watch on black marble");
    expect(body).not.toHaveProperty("creative");
  });

  it("sends Muse Image 2 a ratio only when one is asked for", () => {
    const { endpoint, body } = buildGenerateBody({
      aspect: "4:1",
      model: "muse-image-2",
      prompt: "a banner",
    });

    expect(endpoint).toBe("meta/muse-image-2");
    expect(body).toMatchObject({ aspect_ratio: "4:1", prompt: "a banner" });
  });

  it("rejects transparent output on a model with no background parameter", () => {
    // A PNG container alone cannot carry alpha. Fail rather than bill for an
    // opaque image the caller asked to be transparent.
    expect(() =>
      buildGenerateBody({
        model: "muse-image-2",
        prompt: "isolated paint chip",
        transparent: true,
      })
    ).toThrow("does not support transparent output");
  });

  it("keeps transparent output on the model that does carry a background parameter", () => {
    const { body } = buildGenerateBody({
      model: "sunburst",
      prompt: "isolated paint chip",
      transparent: true,
    });

    expect(body).toMatchObject({
      background: "transparent",
      output_format: "png",
    });
  });

  it("sizes GPT Image 2.6 exactly at the requested resolution", () => {
    const { endpoint, body } = buildGenerateBody({
      aspect: "1:1",
      model: "sunburst",
      outputFormat: "png",
      prompt: "minimal square app icon",
    });

    expect(endpoint).toBe("openai/gpt-image-2.6/sunburst/text-to-image");
    expect(body).toMatchObject({
      image_size: { height: 2048, width: 2048 },
      output_format: "png",
      prompt: "minimal square app icon",
      quality: "high",
    });
  });

  it.each([
    ["4:3", "1K", { height: 1152, width: 1536 }],
    ["4:3", "4K", { height: 2448, width: 3264 }],
    ["16:9", "4K", { height: 2160, width: 3840 }],
    ["3:1", "4K", { height: 1280, width: 3840 }],
    ["1:1", "0.5K", { height: 816, width: 816 }],
  ] as const)(
    "keeps GPT Image 2.6 %s at %s inside fal's limits",
    (aspect, resolution, imageSize) => {
      const { body } = buildGenerateBody({
        aspect,
        model: "sunburst",
        prompt: "a room",
        resolution,
      });

      expect(body.image_size).toEqual(imageSize);
    }
  );

  it("refuses a GPT Image 2.6 edit resolution without an aspect", () => {
    expect(() =>
      buildGenerateBody({
        editImageUrls: ["https://example.com/room.png"],
        model: "sunburst",
        prompt: "extend the room",
        resolution: "4K",
      })
    ).toThrow("pass an aspect with resolution");
  });

  it("sizes a GPT Image 2.6 edit with an aspect at its resolution", () => {
    const { body } = buildGenerateBody({
      aspect: "4:3",
      editImageUrls: ["https://example.com/room.png"],
      model: "sunburst",
      prompt: "extend the room",
      resolution: "4K",
    });

    expect(body.image_size).toEqual({ height: 2448, width: 3264 });
  });

  it("normalizes GPT Image 2.6 edit masks, quality, sync mode, and custom image size", () => {
    const { endpoint, body } = buildGenerateBody({
      editImageUrls: ["https://example.com/interior.png"],
      imageSize: { height: 720, width: 1280 },
      maskImageUrl: "https://example.com/wall-mask.png",
      model: "sunburst",
      prompt: "change the wall color",
      quality: "auto",
      syncMode: true,
    });

    expect(endpoint).toBe("openai/gpt-image-2.6/sunburst/edit");
    expect(body).toMatchObject({
      image_size: { height: 720, width: 1280 },
      image_urls: ["https://example.com/interior.png"],
      mask_url: "https://example.com/wall-mask.png",
      prompt: "change the wall color",
      quality: "auto",
      sync_mode: true,
    });
  });

  it("sends Nano Banana 3's own controls", () => {
    const { endpoint, body } = buildGenerateBody({
      aspect: "auto",
      enableWebSearch: true,
      limitGenerations: false,
      model: "banana3",
      outputFormat: "webp",
      prompt: "grounded current product launch poster",
      resolution: "1K",
      safetyTolerance: "3",
      seed: 42,
      syncMode: true,
      thinkingLevel: "minimal",
    });

    expect(endpoint).toBe("google/nano-banana-3");
    expect(body).toStrictEqual({
      aspect_ratio: "auto",
      enable_web_search: true,
      limit_generations: false,
      num_images: 1,
      output_format: "webp",
      prompt: "grounded current product launch poster",
      resolution: "1K",
      safety_tolerance: "3",
      seed: 42,
      sync_mode: true,
      thinking_level: "minimal",
    });
  });

  it("rejects unsupported output formats before fal rejects the request", () => {
    expect(() =>
      buildGenerateBody({
        model: "sunburst2.5",
        outputFormat: "gif",
        prompt: "sharp packaging mockup",
      })
    ).toThrow(
      "GPT Image 2.5 Sunburst supports output formats: jpeg, png, webp"
    );
  });

  it("rejects options that the selected model does not support", () => {
    expect(() =>
      buildGenerateBody({
        model: "muse-image-2",
        prompt: "simple product render",
        quality: "high",
      })
    ).toThrow("Meta Muse Image 2 does not support quality");

    expect(() =>
      buildGenerateBody({
        maskImageUrl: "https://example.com/mask.png",
        model: "sunburst",
        prompt: "masked edit without edit image",
      })
    ).toThrow("maskImageUrl requires editImageUrls");

    expect(() =>
      buildGenerateBody({
        imageSize: { height: 720, width: 1280 },
        model: "banana3",
        prompt: "unsupported custom size",
      })
    ).toThrow("Nano Banana 3 does not support imageSize");
  });

  it("refuses a ratio outside a Model's limits rather than rounding it", () => {
    expect(() =>
      buildGenerateBody({
        aspect: "4:1",
        model: "sunburst",
        prompt: "a banner",
      })
    ).toThrow(ImageSizeBoundsError);
  });
});

describe(buildFalToolRequest, () => {
  it("normalizes SAM 3 image options into the fal request body", () => {
    const { endpoint, body } = buildFalToolRequest({
      input: "https://example.com/input.png",
      options: {
        apply_mask: false,
        max_masks: 5,
        prompt: "shoe",
      },
      tool: "sam3-image",
    });

    expect(endpoint).toBe("fal-ai/sam-3/image");
    expect(body).toMatchObject({
      apply_mask: false,
      image_url: "https://example.com/input.png",
      max_masks: 5,
      prompt: "shoe",
    });
  });

  it("uses batch image input for the NSFW checker", () => {
    const { endpoint, body } = buildFalToolRequest({
      inputs: ["https://example.com/a.png", "https://example.com/b.png"],
      tool: "nsfw",
    });

    expect(endpoint).toBe("fal-ai/x-ailab/nsfw");
    expect(body).toStrictEqual({
      image_urls: ["https://example.com/a.png", "https://example.com/b.png"],
    });
  });

  it("exposes fal image utility defaults for depth tools", () => {
    const { endpoint, body } = buildFalToolRequest({
      input: "https://example.com/input.png",
      tool: "marigold-depth",
    });

    expect(endpoint).toBe("fal-ai/imageutils/marigold-depth");
    expect(body).toMatchObject({
      ensemble_size: 10,
      image_url: "https://example.com/input.png",
      num_inference_steps: 10,
    });
  });
});
