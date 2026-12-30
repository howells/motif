import { describe, expect, it } from "vitest";

import { createMotif, NO_MODEL_AVAILABLE } from "../src/index";
import { MODELS } from "../src/models";
import { measuredToolCost } from "../src/tool-cost";
import { FAL_TOOLS } from "../src/tools";
import {
  IMAGE,
  noNetwork,
  planned,
  pngDataUrl,
  REFERENCE,
  refused,
} from "./task-client-fixtures";

describe("createMotif plan", () => {
  it("relights on an editing Model, changing only the light, with the mood after the prompt", () => {
    const plan = planned("relight", {
      image: IMAGE,
      mood: "lamplit",
      prompt: "a warm lamp on the left.",
    });

    expect(plan.model).toBe("mai-image-2.7");
    expect(plan.prompt).toMatch(
      /^Relight this photograph .* candles or fires\. a warm lamp on the left\. \S/i
    );
    expect(plan.body).toMatchObject({
      image_urls: [IMAGE],
      output_format: "png",
      prompt: plan.prompt,
    });
  });

  it("relights to a mood alone, and sends a mask to a Model that takes one", () => {
    const mask = "https://example.com/mask.png";
    const plan = planned("relight", { image: IMAGE, mask, mood: "dawn" });

    expect(plan.model).toBe("banana3");
    expect(plan.body).toMatchObject({ image_urls: [IMAGE], mask_url: mask });
  });

  it("restyles the source first and the style reference second", () => {
    const plan = planned("restyle", {
      image: IMAGE,
      prompt: "Leave the paper white.",
      references: [REFERENCE],
    });

    expect(plan.model).toBe("banana3");
    expect(plan.body.image_urls).toStrictEqual([IMAGE, REFERENCE]);
    expect(plan.body.prompt).toMatch(
      /^Redraw the first image in the style of the second image\..* Leave the paper white\.$/
    );
    expect(
      planned("restyle", {
        image: IMAGE,
        references: [REFERENCE],
        tier: "fast",
      }).model
    ).toBe("muse-image-2");
  });

  it("refuses a look or a mood on restyle, whose style is the reference", () => {
    for (const extra of [{ look: "portrait" }, { mood: "dawn" }]) {
      expect(
        refused("restyle", { image: IMAGE, references: [REFERENCE], ...extra })
          .code
      ).toBe("INVALID_OPTION");
    }
  });

  it("reads the text in an image on Moondream with its own instruction", () => {
    const plan = planned("ask", { image: IMAGE, mode: "read" });

    expect(plan.model).toBe("moondream-query");
    expect(plan.body.prompt).toMatch(/^Transcribe the text in this image/);
    // The plain job sends only the caller's question.
    expect(
      planned("ask", { image: IMAGE, prompt: "How many chairs?" }).body.prompt
    ).toBe("How many chairs?");
  });

  it("makes a tile from a prompt with no source", () => {
    const plan = planned("tile", { prompt: "terracotta tiles" });

    expect(plan.model).toBe("ideogram-tiling");
    expect(plan.body).toStrictEqual({
      output_format: "png",
      prompt: "terracotta tiles",
    });
  });

  it("ranks past a Model that can't take the resolution asked for", () => {
    const plan = planned("generate", {
      prompt: "a red chair",
      resolution: "1K",
      tier: "fast",
    });

    expect(MODELS[plan.model]?.supportsResolution).toBe(true);

    // No Model takes both, so the refusal names resolution, not qwen3's.
    const error = refused("generate", {
      negativePrompt: "dogs",
      prompt: "a red chair",
      resolution: "1K",
    });

    expect(error.code).toBe(NO_MODEL_AVAILABLE);
  });

  it("brightens a dark photo at its own size in restore's dark mode", () => {
    const plan = planned("restore", { image: IMAGE, mode: "dark" });

    expect(plan.model).toBe("mai-image-2.7");
    expect(plan.endpoint).toBe("microsoft/mai-image-2.7/edit");
    expect(plan.prompt).toMatch(/^Brighten this dark/);
    expect(plan.body).toStrictEqual({
      image_urls: [IMAGE],
      output_format: "png",
      prompt: plan.prompt,
    });
  });

  it("keeps a per-image call projected when only num_images is known", () => {
    const plan = planned("try-on", {
      count: 2,
      image: IMAGE,
      references: [REFERENCE],
    });

    expect(plan.body).toMatchObject({ num_images: 2 });
    expect(plan.cost.basis).toBe("projected");
    expect(
      measuredToolCost(FAL_TOOLS["virtual-try-on"].price, [], plan.body)
    ).toStrictEqual(plan.cost);
  });

  it("sends nothing for rig: false and plans it on a Model that can't rig", () => {
    const plan = planned("mesh", { image: IMAGE, rig: false });

    expect(plan.model).toBe("trellis-2");
    expect(plan.body).toStrictEqual({ image_url: IMAGE });
  });

  it("dresses the person in the garment on Google's try-on", () => {
    const plan = planned("try-on", { image: IMAGE, references: [REFERENCE] });

    expect(plan.model).toBe("virtual-try-on");
    expect(plan.endpoint).toBe("google/virtual-try-on");
    expect(plan.queued).toBe(true);
    expect(plan.body).toStrictEqual({
      person_image_url: IMAGE,
      product_image_url: REFERENCE,
    });
  });

  it("makes a quality mesh on Meshy v7.5", () => {
    const plan = planned("mesh", { image: IMAGE, tier: "quality" });

    expect(plan.model).toBe("meshy-v7.5");
    expect(plan.endpoint).toBe(FAL_TOOLS["meshy-v7.5"].endpoint);
    expect(plan.body).toStrictEqual({ image_url: IMAGE, should_remesh: true });
  });

  it("rigs a mesh on Meshy v7.5 at any tier and prices the rig", () => {
    const plan = planned("mesh", { image: IMAGE, rig: true });

    expect(plan.model).toBe("meshy-v7.5");
    expect(plan.body).toStrictEqual({
      enable_rigging: true,
      image_url: IMAGE,
      should_remesh: true,
    });
    expect(plan.cost.usd).toBeGreaterThan(
      planned("mesh", { image: IMAGE, tier: "quality" }).cost.usd ?? 0
    );
  });

  it("queues animate and sends the image as start_image_url", () => {
    const plan = planned("animate", { image: IMAGE, prompt: "slow pan" });

    expect(plan.model).toBe("kling");
    expect(plan.queued).toBe(true);
    expect(plan.body).toMatchObject({
      duration: "5",
      prompt: "slow pan",
      start_image_url: IMAGE,
    });
  });

  it("sends a fast animate to Kling v3 Turbo Pro as image_url", () => {
    const plan = planned("animate", {
      image: IMAGE,
      prompt: "slow pan",
      tier: "fast",
    });

    expect(plan.model).toBe("kling-turbo");
    expect(plan.endpoint).toBe(
      "fal-ai/kling-video/v3/turbo/pro/image-to-video"
    );
    expect(plan.queued).toBe(true);
    expect(plan.body).toStrictEqual({
      duration: "5",
      image_url: IMAGE,
      prompt: "slow pan",
    });
  });

  it("generates and edits on MAI Image 2.7, sized only when asked", () => {
    const plan = planned("generate", {
      aspect: "3:2",
      model: "mai-image-2.7",
      prompt: "a red chair",
    });

    expect(plan.endpoint).toBe("microsoft/mai-image-2.7/text-to-image");
    expect(plan.body).toStrictEqual({
      image_size: { height: 1344, width: 2016 },
      output_format: "png",
      prompt: "a red chair",
    });

    const edit = planned("vary", { image: IMAGE, model: "mai-image-2.7" });

    expect(edit.endpoint).toBe("microsoft/mai-image-2.7/edit");
    expect(edit.body).toMatchObject({ image_urls: [IMAGE] });
    expect(edit.body).not.toHaveProperty("image_size");
  });

  it("resolves a transparent generate to GPT Image 2.6 Sunburst with background: transparent", () => {
    const motif = createMotif({
      falKey: "test",
      fetch: noNetwork.fetch,
    });

    const plan = motif
      .plan("generate", { prompt: "a red chair", transparent: true })
      ._unsafeUnwrap();

    expect(plan.model).toBe("sunburst");
    expect(plan.provider).toBe("fal");
    expect(plan.endpoint).toBe("openai/gpt-image-2.6/sunburst/text-to-image");
    expect(plan.body).toMatchObject({
      background: "transparent",
      num_images: 1,
      output_format: "png",
      prompt: "a red chair",
      quality: "high",
    });
    expect(plan.cost.basis).toBe("unknown");
  });

  it("sends a Nano Banana 3 masked edit to /edit with mask_url and layers to layer-decomposition", () => {
    const mask = "https://example.com/mask.png";

    const edit = planned("generate", {
      mask,
      model: "banana3",
      prompt: "swap the backsplash tile",
      references: [REFERENCE],
    });

    expect(edit.endpoint).toBe("google/nano-banana-3/edit");
    expect(edit.body).toMatchObject({
      image_urls: [REFERENCE],
      mask_url: mask,
    });

    const layers = planned("layers", {
      image: IMAGE,
      prompt: "background, bench, vases",
      resolution: "2K",
      tier: "quality",
    });

    expect(layers.model).toBe("banana3-layers");
    expect(layers.endpoint).toBe("google/nano-banana-3/layer-decomposition");
    expect(layers.body).toStrictEqual({
      image_url: IMAGE,
      prompt: "background, bench, vases",
      resolution: "2K",
    });
  });

  it("picks a Model that takes described layers, whatever the tier", () => {
    const names = ["the wall", "the plinth", "the pot"];
    const plan = planned("layers", { image: IMAGE, layers: names });

    expect(plan.model).toBe("banana3-layers");
    expect(plan.body).toStrictEqual({ image_url: IMAGE, layers: names });
  });

  it("refuses described layers fal would refuse, or a Model cannot take", () => {
    for (const layers of [
      [],
      ["wall", "pot"],
      ["1", "2", "3", "4", "5", "6", "7"],
      ["wall", " ", "pot"],
    ]) {
      expect(refused("layers", { image: IMAGE, layers }).details).toMatchObject(
        { field: "layers", range: { max: 6, min: 3 } }
      );
    }

    expect(
      refused("layers", {
        image: IMAGE,
        layers: ["wall", "plinth", "pot"],
        model: "qwen-layered",
      }).details
    ).toMatchObject({ field: "layers", model: "qwen-layered" });
  });

  it("sends a GPT Image 2.6 edit to /edit with mask_url", () => {
    const mask = "https://example.com/mask.png";

    const plan = planned("generate", {
      mask,
      model: "sunburst",
      prompt: "a red chair",
      references: [REFERENCE],
    });

    expect(plan.endpoint).toBe("openai/gpt-image-2.6/sunburst/edit");
    expect(plan.body).toMatchObject({
      image_urls: [REFERENCE],
      mask_url: mask,
    });
    expect(plan.body).not.toHaveProperty("mask_image_url");
  });

  it("projects a megapixel price from a data URL source", () => {
    const plan = planned("relight", {
      image: pngDataUrl(2000, 1000),
      mode: "even",
    });

    expect(plan.model).toBe("lighting-restoration");
    expect(plan.cost.basis).toBe("projected");
    expect(plan.cost.usd).toBeCloseTo(0.035 * 2);
    expect(
      planned("relight", { image: IMAGE, mode: "even" }).cost
    ).toStrictEqual({ basis: "unknown", usd: null });
  });

  it("sends mesh objects the prompt naming the objects", () => {
    const plan = planned("mesh", {
      image: IMAGE,
      mode: "objects",
      prompt: "chair",
    });

    expect(plan.model).toBe("sam3-3d-objects");
    expect(plan.body).toStrictEqual({ image_url: IMAGE, prompt: "chair" });
  });

  it("cuts out a video on Bria VRMBG 3.0", () => {
    const plan = planned("cutout", { video: "https://example.com/clip.mp4" });

    expect(plan.model).toBe("bria-video-rmbg-v3");
    expect(plan.endpoint).toBe("bria/video/background-removal/v3");
    expect(plan.body).toMatchObject({
      video_url: "https://example.com/clip.mp4",
    });
  });
});

describe("plan size", () => {
  it("carries the exact size asked for, and null where the Model decides", () => {
    expect(
      planned("generate", {
        aspect: "3:2",
        model: "sunburst",
        prompt: "x",
        resolution: "4K",
      }).size
    ).toStrictEqual({ height: 2336, width: 3504 });
    expect(
      planned("generate", { model: "banana3", prompt: "x", resolution: "1K" })
        .size
    ).toBeNull();
  });
});
