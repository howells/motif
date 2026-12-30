import { describe, expect, it } from "vitest";

import type { TaskId, TaskInput } from "../src/index";
import { createMotif, TASK_IDS } from "../src/index";
import { MODELS } from "../src/models";
import { FAL_TOOLS } from "../src/tools";
import {
  IMAGE,
  jpegDataUrl,
  noNetwork,
  planned,
  pngDataUrl,
  REFERENCE,
  refused,
} from "./task-client-fixtures";

const at = (tier: "fast" | "quality") =>
  planned("erase", { image: IMAGE, prompt: "the car", tier }).model;

describe("createMotif plan", () => {
  it.each(TASK_IDS)("plans %s on a dry run without a key", (task) => {
    const needs: Partial<Record<TaskId, TaskInput>> = {
      ask: { prompt: "what is this?" },
      erase: { prompt: "the car" },
      generate: { prompt: "a red chair" },
      reframe: { aspect: "16:9" },
      relight: { prompt: "warm evening light" },
      restyle: { references: [REFERENCE] },
      segment: { prompt: "the chair" },
      tile: { prompt: "terracotta tiles" },
      "try-on": { references: [REFERENCE] },
    };

    const input: TaskInput = {
      ...(task === "generate" ? {} : { image: IMAGE }),
      ...needs[task],
    };

    // An empty key reads as no key, and never falls back to FAL_KEY.
    const motif = createMotif({ falKey: "", fetch: noNetwork.fetch });
    const result = motif.plan(task, input, { dryRun: true });

    expect(result.isOk()).toBe(true);

    const plan = result._unsafeUnwrap();

    expect(plan.task).toBe(task);
    expect(plan.endpoint).not.toBe("");
    expect(Object.keys(plan.body).length).toBeGreaterThan(0);
    expect(noNetwork.calls).toHaveLength(0);
  });

  it("carries a shot and a lens into the generation prompt", () => {
    const plan = planned("generate", {
      lens: "85mm",
      model: "muse-image-2",
      prompt: "a potter",
      shot: "low-angle",
    });

    expect(plan.body).toMatchObject({
      prompt:
        "A potter. Low-angle shot from near the ground, looking up at the subject. Shot on an 85mm lens, compressed perspective, shallow depth of field, soft background.",
    });
  });

  it("refuses shot and lens on vary", () => {
    const motif = createMotif({ fetch: noNetwork.fetch });

    for (const extra of [{ shot: "wide" }, { lens: "35mm" }]) {
      const result = motif.plan(
        "vary",
        {
          image: "https://example.com/vase.jpg",
          ...extra,
        },
        { dryRun: true }
      );

      expect(result.isErr()).toBe(true);

      if (result.isErr()) {
        expect(result.error.code).toBe("INVALID_OPTION");
      }
    }
  });

  it("maps a Muse Image 2 generation's ratio and count", () => {
    const plan = planned("generate", {
      aspect: "3:2",
      count: 2,
      model: "muse-image-2",
      prompt: "a red chair",
    });

    expect(plan.endpoint).toBe(MODELS["muse-image-2"]?.endpoint);
    expect(plan.body).toMatchObject({
      aspect_ratio: "3:2",
      num_images: 2,
      prompt: "a red chair",
    });
    expect(plan.cost.basis).toBe("projected");
  });

  it("asks for the picture again when vary is given no prompt", () => {
    const plan = planned("vary", { image: IMAGE, model: "banana3" });

    // An empty prompt is refused upstream with a 422, so vary must carry one.
    expect(plan.body.prompt).toEqual(expect.any(String));
    expect(String(plan.body.prompt).length).toBeGreaterThan(0);
  });

  it("keeps a prompt passed to vary", () => {
    const plan = planned("vary", {
      image: IMAGE,
      model: "banana3",
      prompt: "in cobalt blue",
    });

    expect(plan.body.prompt).toBe("in cobalt blue");
  });

  it("puts vary's source first in image_urls", () => {
    const reference = "https://example.com/reference.png";

    const plan = planned("vary", {
      image: IMAGE,
      model: "banana3",
      references: [reference],
    });

    expect(plan.endpoint).toBe(MODELS.banana3?.editEndpoint);
    expect(plan.body.image_urls).toStrictEqual([IMAGE, reference]);
  });

  it("plans queued for the Model, whatever callbacks the caller passes", () => {
    const input = {
      model: "muse-image-2",
      prompt: "a room",
      references: [IMAGE],
    };

    expect(planned("generate", input).queued).toBe(false);
    expect(
      planned("generate", {
        ...input,
        onProgress: () => {
          /* Callbacks decide the queue in run, not in plan. */
        },
      }).queued
    ).toBe(false);
  });

  it("tells an editing Model to erase only what is named", () => {
    const plan = planned("erase", { image: IMAGE, prompt: "the car" });

    expect(plan.model).toBe("sunburst");
    expect(plan.body).toMatchObject({ image_urls: [IMAGE] });
    expect(plan.body.prompt).toMatch(
      /^Remove what is named here .* Remove: the car$/u
    );
  });

  it("sends an eraser the name alone", () => {
    const plan = planned("erase", {
      image: IMAGE,
      model: "object-removal",
      prompt: "the car",
    });

    expect(plan.body).toMatchObject({ image_url: IMAGE, prompt: "the car" });
  });

  it("moves erase along its Tiers", () => {
    expect(at("fast")).toBe("muse-image-2");
    expect(at("quality")).toBe("sunburst2.5");
  });

  it("chooses a mask Model for an erase with a mask and sends mask_url", () => {
    const mask = "https://example.com/mask.png";
    const plan = planned("erase", { image: IMAGE, mask });

    expect(plan.model).toBe("object-removal-mask");
    expect(plan.body).toMatchObject({ image_url: IMAGE, mask_url: mask });
    expect(planned("erase", { image: IMAGE, mask, tier: "fast" }).model).toBe(
      "object-removal-mask"
    );
    expect(
      planned("erase", { image: IMAGE, mask, tier: "quality" }).model
    ).toBe("bria-eraser");
  });

  it("sends reframe's ratio to Ideogram as an exact image_size", () => {
    const plan = planned("reframe", {
      aspect: "2:3",
      image: IMAGE,
      model: "ideogram-reframe",
    });

    expect(plan.body.image_size).toStrictEqual({ height: 1536, width: 1024 });
  });

  it("sends Bria its required canvas_size alongside aspect_ratio", () => {
    const plan = planned("reframe", {
      aspect: "16:9",
      image: IMAGE,
      tier: "fast",
    });

    expect(plan.body).toMatchObject({
      aspect_ratio: "16:9",
      canvas_size: [1536, 864],
    });
  });

  it("converts a pixel box to fractions from a PNG data URL", () => {
    const plan = planned("erase", {
      boxes: [{ height: 100, width: 200, x: 100, y: 200 }],
      image: pngDataUrl(800, 400),
      mode: "boxes",
    });

    expect(plan.model).toBe("object-removal-bbox");
    expect(plan.body.box_prompts).toStrictEqual([
      { x_max: 0.375, x_min: 0.125, y_max: 0.75, y_min: 0.5 },
    ]);
  });

  it("converts a pixel box to fractions from a JPEG data URL", () => {
    const plan = planned("erase", {
      boxes: [{ height: 50, width: 50, x: 0, y: 150 }],
      image: jpegDataUrl(100, 200),
      mode: "boxes",
    });

    expect(plan.body.box_prompts).toStrictEqual([
      { x_max: 0.5, x_min: 0, y_max: 1, y_min: 0.75 },
    ]);
  });

  it("converts a pixel box on an https source using sourceSize", () => {
    const plan = planned("erase", {
      boxes: [{ height: 10, width: 10, x: 10, y: 10 }],
      image: IMAGE,
      mode: "boxes",
      sourceSize: { height: 100, width: 100 },
    });

    expect(plan.body.box_prompts).toStrictEqual([
      { x_max: 0.2, x_min: 0.1, y_max: 0.2, y_min: 0.1 },
    ]);
  });

  it("sends segment boxes in whole pixels", () => {
    const plan = planned("segment", {
      boxes: [{ height: 200, width: 100, x: 10, y: 20 }],
      image: IMAGE,
      model: "sam3-image",
    });

    expect(plan.body.box_prompts).toStrictEqual([
      { x_max: 110, x_min: 10, y_max: 220, y_min: 20 },
    ]);
  });

  it("sends a reframe margin as expand edges", () => {
    const plan = planned("reframe", {
      image: IMAGE,
      margin: { bottom: 0, left: 64, right: 64, top: 128 },
      mode: "margin",
    });

    expect(plan.model).toBe("flux-outpaint");
    expect(plan.body).toMatchObject({
      expand_bottom: 0,
      expand_left: 64,
      expand_right: 64,
      expand_top: 128,
    });
  });

  it("chooses a Model that returns the format asked for", () => {
    const gif = planned("generate", { outputFormat: "gif", prompt: "x" });

    expect(gif.model).toBe("sunburst");
    expect(gif.body.output_format).toBe("gif");

    const svg = planned("generate", { outputFormat: "svg", prompt: "x" });

    expect(svg.body.output_format).toBe("svg");
    expect(
      refused("generate", {
        model: "sunburst",
        outputFormat: "svg",
        prompt: "x",
        references: [IMAGE],
      }).message
    ).toMatch(/outputFormat|svg/u);
    expect(
      refused("generate", {
        model: "banana3",
        outputFormat: "gif",
        prompt: "x",
      }).message
    ).toMatch(/outputFormat|gif/u);
  });

  it("sends markup with a vary, choosing a Model that takes it", () => {
    const markup = "https://example.com/markup.png";
    const plan = planned("vary", { image: IMAGE, markup, prompt: "x" });

    expect(plan.model).toBe("sunburst");
    expect(plan.body).toMatchObject({
      image_urls: [IMAGE],
      markup_image_url: markup,
    });
    expect(
      refused("vary", { image: IMAGE, markup, model: "banana3" }).message
    ).toMatch(/markup/u);
    expect(refused("generate", { markup, prompt: "x" }).code).toBe(
      "INVALID_OPTION"
    );
    expect(
      refused("vary", {
        image: IMAGE,
        markup,
        mask: "https://example.com/mask.png",
        model: "sunburst",
      }).code
    ).toBe("INVALID_OPTION");
  });

  it("sends params.quality to GPT Image as quality", () => {
    const plan = planned("generate", {
      model: "sunburst",
      params: { quality: "xhigh" },
      prompt: "x",
    });

    expect(plan.body.quality).toBe("xhigh");
    expect(plan.body).not.toHaveProperty("reasoning_effort");

    const low = planned("generate", {
      model: "sunburst2.5",
      params: { quality: "low" },
      prompt: "x",
    });

    expect(low.body.quality).toBe("low");
    expect(low.body).not.toHaveProperty("reasoning_effort");
    expect(
      refused("generate", {
        model: "sunburst",
        params: { quality: "ultra" },
        prompt: "x",
      }).code
    ).toBe("INVALID_OPTION");
  });

  it("shapes an edit with no aspect like its source, not a square", () => {
    const wide = jpegDataUrl(1600, 900);

    const edit = (model: string, task: "generate" | "vary" = "vary") =>
      planned(
        task,
        task === "vary"
          ? { image: wide, model, prompt: "x" }
          : { model, prompt: "x", references: [wide] }
      ).body;

    // `auto` where the Model's own aspects list it, the nearest ratio where not.
    expect(edit("banana3").aspect_ratio).toBe("auto");
    expect(edit("sunburst").image_size).toBe("auto");
    // MAI 2.7 keeps the source's size when no size is sent.
    expect(edit("mai-image-2.7")).not.toHaveProperty("image_size");
    expect(edit("muse-image-2").aspect_ratio).toBe("16:9");
    expect(edit("muse-image-2", "generate").aspect_ratio).toBe("16:9");
    // An aspect the caller gave still wins, and text-to-image keeps its default.
    expect(
      planned("vary", { aspect: "1:1", image: wide, model: "banana3" }).body
        .aspect_ratio
    ).toBe("1:1");
    expect(
      planned("generate", { model: "banana3", prompt: "x" }).body.aspect_ratio
    ).toBe("1:1");
  });

  it("lets params override a Motif default the caller didn't set", () => {
    const plan = planned("cutout", {
      image: IMAGE,
      model: "birefnet",
      params: { model: "Portrait" },
    });

    expect(plan.body.model).toBe("Portrait");
  });

  it("sends reframe's ratio to Bria as aspect_ratio", () => {
    const plan = planned("reframe", { aspect: "16:9", image: IMAGE });

    expect(plan.model).toBe("bria-expand");
    expect(plan.body).toMatchObject({ aspect_ratio: "16:9" });
    expect(plan.body).not.toHaveProperty("image_size");
  });

  it("sends Clarity's scale as upscale_factor", () => {
    const plan = planned("upscale", { image: IMAGE, scale: 2 });

    expect(plan.model).toBe("clarity");
    expect(plan.endpoint).toBe(MODELS.clarity?.endpoint);
    expect(plan.body).toStrictEqual({ image_url: IMAGE, upscale_factor: 2 });
  });

  it("returns PNG when no format is asked for, whatever the endpoint's own default", () => {
    // Topaz Image and Flux Outpaint default to jpeg at the endpoint.
    const topaz = planned("upscale", { image: IMAGE, model: "topaz-image" });

    expect(topaz.body.output_format).toBe("png");

    const outpaint = planned("reframe", {
      image: IMAGE,
      margin: { bottom: 10, left: 10, right: 10, top: 10 },
      model: "flux-outpaint",
      mode: "margin",
    });

    expect(outpaint.body.output_format).toBe("png");
    // seedvr-upscale spells it by its own enum; a generation Model by Motif's.
    expect(
      planned("upscale", { image: IMAGE, model: "seedvr-upscale" }).body
        .output_format
    ).toBe("png");
    expect(
      planned("generate", { model: "muse-image-2", prompt: "x" }).body
        .output_format
    ).toBe("png");
    expect(
      planned("generate", { model: "sunburst", prompt: "x", transparent: true })
        .body.output_format
    ).toBe("png");
  });

  it("leaves a Model with no format parameter alone", () => {
    expect(
      planned("cutout", { image: IMAGE, model: "rembg" }).body
    ).not.toHaveProperty("output_format");
  });

  it("lets a format asked for, or params.output_format, replace the PNG default", () => {
    expect(
      planned("upscale", {
        image: IMAGE,
        model: "topaz-image",
        outputFormat: "jpeg",
      }).body.output_format
    ).toBe("jpeg");
    expect(
      planned("upscale", {
        image: IMAGE,
        model: "topaz-image",
        params: { output_format: "jpeg" },
      }).body.output_format
    ).toBe("jpeg");
    expect(
      planned("generate", {
        model: "muse-image-2",
        params: { output_format: "jpeg" },
        prompt: "x",
      }).body.output_format
    ).toBe("jpeg");
  });

  it("sends restore's colour mode to DDColor", () => {
    const plan = planned("restore", { image: IMAGE, mode: "colour" });

    expect(plan.model).toBe("ddcolor");
    expect(plan.endpoint).toBe(FAL_TOOLS.ddcolor.endpoint);
    expect(plan.mode).toBe("colour");
  });
});
