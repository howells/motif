import { describe, expect, it } from "vitest";

import { queueAppPath } from "../src/fal-parse";
import {
  createMotif,
  NO_MODEL_AVAILABLE,
  REQUEST_NOT_FOUND,
  runsQueued,
  TASK_IDS,
} from "../src/index";
import type { FalFetch, MotifClient, TaskId, TaskInput } from "../src/index";
import { MODELS } from "../src/models";
import { measuredToolCost } from "../src/tool-cost";
import { FAL_TOOLS } from "../src/tools";

interface RecordedCall {
  body: unknown;
  headers: Record<string, string>;
  method: string;
  url: string;
}

interface Reply {
  data: unknown;
  requestId?: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function stringHeaders(headers: unknown): Record<string, string> {
  if (!isRecord(headers)) {
    return {};
  }
  return Object.fromEntries(
    Object.entries(headers).filter(
      (entry): entry is [string, string] => typeof entry[1] === "string"
    )
  );
}

/** A fake fetch that records every call and answers from `respond`. */
function fakeFetch(respond: (call: RecordedCall) => Reply) {
  const calls: RecordedCall[] = [];
  const fetch: FalFetch = async (url, init) => {
    const { body } = init;
    const call: RecordedCall = {
      body: typeof body === "string" ? JSON.parse(body) : undefined,
      headers: stringHeaders(init.headers),
      method: init.method ?? "GET",
      url,
    };
    calls.push(call);
    const reply = respond(call);
    return await Promise.resolve(
      new Response(JSON.stringify(reply.data), {
        headers: {
          "Content-Type": "application/json",
          ...(reply.requestId !== undefined && {
            "x-fal-request-id": reply.requestId,
          }),
        },
        status: 200,
      })
    );
  };
  return { calls, fetch };
}

function noop(): void {
  // A callback that hears nothing.
}

const noNetwork = fakeFetch(() => {
  throw new Error("plan must not fetch");
});

function client(fetch: FalFetch = noNetwork.fetch): MotifClient {
  return createMotif({ falKey: "test", fetch, retries: 0 });
}

/** A Model's configured price, so cost maths is checked against the table, not copied from it. */
function price(model: string): number {
  const value = MODELS[model]?.pricePerImageUsd;
  if (value === undefined) {
    throw new Error(`missing configured price for ${model}`);
  }
  return value;
}

const IMAGE = "https://example.com/source.png";
const REFERENCE = "https://example.com/reference.png";

function dataUrl(mediaType: string, bytes: number[]): string {
  return `data:${mediaType};base64,${Buffer.from(bytes).toString("base64")}`;
}

function uint32(value: number): number[] {
  const bytes = Buffer.alloc(4);
  bytes.writeUInt32BE(value);
  return [...bytes];
}

function uint16(value: number): number[] {
  const bytes = Buffer.alloc(2);
  bytes.writeUInt16BE(value);
  return [...bytes];
}

/** The PNG signature and IHDR chunk: enough header to carry dimensions. */
function pngDataUrl(width: number, height: number): string {
  return dataUrl("image/png", [
    0x89,
    0x50,
    0x4e,
    0x47,
    0x0d,
    0x0a,
    0x1a,
    0x0a,
    ...uint32(13),
    ...Buffer.from("IHDR"),
    ...uint32(width),
    ...uint32(height),
    8,
    6,
    0,
    0,
    0,
  ]);
}

/** SOI, an APP0 segment to skip, then SOF0 with the frame size. */
function jpegDataUrl(width: number, height: number): string {
  return dataUrl("image/jpeg", [
    0xff,
    0xd8,
    0xff,
    0xe0,
    ...uint16(16),
    ...Buffer.from("JFIF\0"),
    1,
    1,
    0,
    0,
    1,
    0,
    1,
    0,
    0,
    0xff,
    0xc0,
    ...uint16(17),
    8,
    ...uint16(height),
    ...uint16(width),
    3,
    1,
    0x22,
    0,
    2,
    0x11,
    1,
    3,
    0x11,
    1,
  ]);
}

function planned(task: TaskId, input: TaskInput) {
  const result = client().plan(task, input);
  if (result.isErr()) {
    throw result.error;
  }
  return result.value;
}

function refused(task: TaskId, input: TaskInput) {
  const result = client().plan(task, input);
  if (result.isOk()) {
    throw new Error(`expected ${task} to be refused`);
  }
  return result.error;
}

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
      model: "flux2-pro",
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

  it("maps a banana generation's ratio and count", () => {
    const plan = planned("generate", {
      aspect: "3:2",
      count: 2,
      model: "banana",
      prompt: "a red chair",
    });

    expect(plan.endpoint).toBe(MODELS.banana?.endpoint);
    expect(plan.body).toMatchObject({
      aspect_ratio: "3:2",
      num_images: 2,
      prompt: "a red chair",
    });
    expect(plan.cost.basis).toBe("projected");
  });

  it("sends FLUX.2 Pro 3:2 as exact dimensions", () => {
    const plan = planned("generate", {
      aspect: "3:2",
      model: "flux2-pro",
      prompt: "a harbour",
    });

    expect(plan.body.image_size).toStrictEqual({ height: 672, width: 1008 });
  });

  it("projects a megapixel-priced Model's cost from the exact pixels", () => {
    const plan = planned("generate", {
      aspect: "3:2",
      model: "flux2-flex",
      prompt: "a harbour",
    });

    expect(plan.body.image_size).toStrictEqual({ height: 672, width: 1008 });
    expect(plan.cost.basis).toBe("projected");
    expect(plan.cost.usd).toBeCloseTo(
      (price("flux2-flex") * 1008 * 672) / 1_000_000
    );
  });

  it("asks for the picture again when vary is given no prompt", () => {
    const plan = planned("vary", { image: IMAGE, model: "banana" });

    // An empty prompt is refused upstream with a 422, so vary must carry one.
    expect(plan.body.prompt).toEqual(expect.any(String));
    expect(String(plan.body.prompt).length).toBeGreaterThan(0);
  });

  it("keeps a prompt passed to vary", () => {
    const plan = planned("vary", {
      image: IMAGE,
      model: "banana",
      prompt: "in cobalt blue",
    });

    expect(plan.body.prompt).toBe("in cobalt blue");
  });

  it("puts vary's source first in image_urls", () => {
    const reference = "https://example.com/reference.png";
    const plan = planned("vary", {
      image: IMAGE,
      model: "banana",
      references: [reference],
    });

    expect(plan.endpoint).toBe(MODELS.banana?.editEndpoint);
    expect(plan.body.image_urls).toStrictEqual([IMAGE, reference]);
  });

  it("plans queued for the Model, whatever callbacks the caller passes", () => {
    const input = { model: "banana", prompt: "a room", references: [IMAGE] };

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

  it("sends a plain erase's prompt", () => {
    const plan = planned("erase", { image: IMAGE, prompt: "the car" });

    expect(plan.model).toBe("object-removal");
    expect(plan.body).toMatchObject({ image_url: IMAGE, prompt: "the car" });
  });

  it("chooses a mask Model for an erase with a mask and sends mask_url", () => {
    const mask = "https://example.com/mask.png";
    const plan = planned("erase", { image: IMAGE, mask });

    expect(plan.model).toBe("object-removal-mask");
    expect(plan.body).toMatchObject({ image_url: IMAGE, mask_url: mask });
  });

  it("sends reframe's ratio to Ideogram as an exact image_size", () => {
    const plan = planned("reframe", { aspect: "2:3", image: IMAGE });

    expect(plan.model).toBe("ideogram-reframe");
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
    expect(["sunburst", "flare"]).toContain(gif.model);
    expect(gif.body.output_format).toBe("gif");
    const svg = planned("generate", { outputFormat: "svg", prompt: "x" });
    expect(svg.body.output_format).toBe("svg");
    expect(
      refused("generate", {
        model: "flare",
        outputFormat: "svg",
        prompt: "x",
        references: [IMAGE],
      }).message
    ).toMatch(/outputFormat|svg/u);
    expect(
      refused("generate", { model: "banana", outputFormat: "gif", prompt: "x" })
        .message
    ).toMatch(/outputFormat|gif/u);
  });

  it("sends markup with a vary, choosing a Model that takes it", () => {
    const markup = "https://example.com/markup.png";
    const plan = planned("vary", { image: IMAGE, markup, prompt: "x" });
    expect(["sunburst", "flare"]).toContain(plan.model);
    expect(plan.body).toMatchObject({
      image_urls: [IMAGE],
      markup_image_url: markup,
    });
    expect(
      refused("vary", { image: IMAGE, markup, model: "banana" }).message
    ).toMatch(/markup/u);
    expect(refused("generate", { markup, prompt: "x" }).code).toBe(
      "INVALID_OPTION"
    );
    expect(
      refused("vary", {
        image: IMAGE,
        markup,
        mask: "https://example.com/mask.png",
        model: "flare",
      }).code
    ).toBe("INVALID_OPTION");
  });

  it("sends params.quality xhigh to GPT Image 2.6 as quality", () => {
    const plan = planned("generate", {
      model: "flare",
      params: { quality: "xhigh" },
      prompt: "x",
    });
    expect(plan.body.quality).toBe("xhigh");
    expect(plan.body).not.toHaveProperty("reasoning_effort");
    const low = planned("generate", {
      model: "sunburst",
      params: { quality: "low" },
      prompt: "x",
    });
    expect(low.body.quality).toBe("low");
    expect(low.body).not.toHaveProperty("reasoning_effort");
    expect(
      refused("generate", {
        model: "flare",
        params: { quality: "ultra" },
        prompt: "x",
      }).code
    ).toBe("INVALID_OPTION");
  });

  it("prices params that change the resolution", () => {
    const base = planned("generate", { model: "banana", prompt: "x" });
    const large = planned("generate", {
      model: "banana",
      params: { resolution: "4K" },
      prompt: "x",
    });

    expect(large.cost.usd).toBeCloseTo((base.cost.usd ?? 0) * 2);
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
    expect(edit("banana21").aspect_ratio).toBe("auto");
    expect(edit("sunburst").image_size).toBe("auto");
    expect(edit("seedream5.5").image_size).toBe("auto_2K");
    // MAI 2.7 keeps the source's size when no size is sent.
    expect(edit("mai-image-2.7")).not.toHaveProperty("image_size");
    expect(edit("muse-image-2").aspect_ratio).toBe("16:9");
    expect(edit("grok-image-2").aspect_ratio).toBe("16:9");
    expect(edit("banana2", "generate").aspect_ratio).toBe("16:9");
    expect(edit("flux2-pro").image_size).toBe("landscape_16_9");
    // An aspect the caller gave still wins, and text-to-image keeps its default.
    expect(
      planned("vary", { aspect: "1:1", image: wide, model: "banana21" }).body
        .aspect_ratio
    ).toBe("1:1");
    expect(
      planned("generate", { model: "banana21", prompt: "x" }).body.aspect_ratio
    ).toBe("1:1");
  });

  it("prices a megapixel Model's preset from the preset's pixels", () => {
    const plan = planned("generate", {
      aspect: "16:9",
      model: "flux2-pro",
      prompt: "a harbour",
    });

    expect(plan.body.image_size).toBe("landscape_16_9");
    expect(plan.cost.usd).toBeCloseTo(
      (price("flux2-pro") * 1024 * 576) / 1_000_000
    );
  });

  it("prices a params image_size inside the Model's bounds", () => {
    const plan = planned("generate", {
      model: "flux2-pro",
      params: { image_size: { height: 1600, width: 1600 } },
      prompt: "a harbour",
    });

    expect(plan.cost.usd).toBeCloseTo(
      (price("flux2-pro") * 1600 * 1600) / 1_000_000
    );
  });

  it("lets params override a Motif default the caller didn't set", () => {
    const plan = planned("cutout", {
      image: IMAGE,
      model: "birefnet",
      params: { model: "Portrait" },
    });

    expect(plan.body.model).toBe("Portrait");
  });

  it("sends a fast reframe's ratio to Bria as aspect_ratio", () => {
    const plan = planned("reframe", {
      aspect: "16:9",
      image: IMAGE,
      tier: "fast",
    });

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
      planned("generate", { model: "flux2-pro", prompt: "x" }).body
        .output_format
    ).toBe("png");
    expect(
      planned("generate", { model: "sunburst", prompt: "x", transparent: true })
        .body.output_format
    ).toBe("png");
  });

  it("leaves a Model with no format parameter, or a fixed format, alone", () => {
    expect(
      planned("cutout", { image: IMAGE, model: "rembg" }).body
    ).not.toHaveProperty("output_format");
    expect(
      planned("generate", { model: "seedream5", prompt: "x" }).body
    ).not.toHaveProperty("output_format");
    expect(
      planned("generate", {
        model: "ideogram3-transparent",
        prompt: "x",
        transparent: true,
      }).body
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
        model: "flux2-pro",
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

  it("relights to a mood on IC-Light, joined after the prompt", () => {
    const plan = planned("relight", {
      image: IMAGE,
      mood: "lamplit",
      prompt: "a kitchen table.",
    });

    expect(plan.model).toBe("iclight-v2");
    expect(plan.endpoint).toBe("fal-ai/iclight-v2");
    expect(plan.prompt).toMatch(/^A kitchen table\. \S/);
    expect(plan.body).toStrictEqual({
      image_url: IMAGE,
      output_format: "png",
      prompt: plan.prompt,
    });
  });

  it("relights to a mood alone, and takes a mask to IC-Light", () => {
    const mask = "https://example.com/mask.png";
    const plan = planned("relight", { image: IMAGE, mask, mood: "dawn" });

    expect(plan.model).toBe("iclight-v2");
    expect(plan.endpoint).toBe("fal-ai/iclight-v2");
    expect(plan.body).toStrictEqual({
      image_url: IMAGE,
      mask_image_url: mask,
      output_format: "png",
      prompt: plan.prompt,
    });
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

  it("prices a per-image call by num_images, projected and measured", () => {
    const plan = planned("try-on", {
      count: 2,
      image: IMAGE,
      references: [REFERENCE],
    });

    expect(plan.body).toMatchObject({ num_images: 2 });
    expect(plan.cost.basis).toBe("projected");
    expect(
      measuredToolCost(FAL_TOOLS["virtual-try-on"].price, [], plan.body)
    ).toStrictEqual({ basis: "measured", usd: plan.cost.usd });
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

  it("prices Seedream 5.5 by the size it makes and the images it edits", () => {
    const at = (resolution: "1K" | "2K" | "4K") =>
      planned("generate", { model: "seedream5.5", prompt: "x", resolution })
        .cost.usd;

    expect(at("1K")).toBeCloseTo(0.03);
    expect(at("2K")).toBeCloseTo(0.0525);
    expect(at("4K")).toBeCloseTo(0.1185);
    expect(
      planned("vary", {
        image: IMAGE,
        model: "seedream5.5",
        references: [REFERENCE],
      }).cost.usd
    ).toBeCloseTo(0.0525 + 2 * 0.012);
  });

  it("resolves a transparent generate to Nano Banana 3 with background: transparent", () => {
    const motif = createMotif({
      falKey: "test",
      fetch: noNetwork.fetch,
    });
    const plan = motif
      .plan("generate", { prompt: "a red chair", transparent: true })
      ._unsafeUnwrap();

    expect(plan.model).toBe("banana3");
    expect(plan.provider).toBe("fal");
    expect(plan.endpoint).toBe("google/nano-banana-3");
    expect(plan.body).toMatchObject({
      aspect_ratio: "1:1",
      background: "transparent",
      num_images: 1,
      output_format: "png",
      prompt: "a red chair",
      resolution: "2K",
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

  it("generates on Nano Banana 2 Lite without a resolution", () => {
    const plan = planned("generate", {
      model: "banana2-lite",
      prompt: "a red chair",
    });

    expect(plan.endpoint).toBe("google/nano-banana-2-lite");
    expect(plan.body).toStrictEqual({
      aspect_ratio: "1:1",
      num_images: 1,
      output_format: "png",
      prompt: "a red chair",
    });
    expect(plan.cost).toStrictEqual({ basis: "unknown", usd: null });
  });

  it("generates on Recraft V4.1 with an image_size", () => {
    const plan = planned("generate", {
      model: "recraft41",
      prompt: "a red chair",
    });

    expect(plan.endpoint).toBe("fal-ai/recraft/v4.1/text-to-image");
    expect(plan.body).toStrictEqual({
      image_size: "square_hd",
      prompt: "a red chair",
    });
  });

  it("sends Grok Imagine Image 2.0 a lower-case resolution and edits on v2.0", () => {
    const plan = planned("generate", {
      model: "grok-image-2",
      prompt: "a red chair",
    });

    expect(plan.endpoint).toBe("xai/grok-imagine-image/v2.0/text-to-image");
    expect(plan.body).toStrictEqual({
      aspect_ratio: "1:1",
      num_images: 1,
      output_format: "png",
      prompt: "a red chair",
      resolution: "2k",
    });

    const edit = planned("vary", { image: IMAGE, model: "grok-image-2" });
    expect(edit.endpoint).toBe("xai/grok-imagine-image/v2.0/edit");
    expect(edit.body).toMatchObject({ image_urls: [IMAGE] });
  });

  it("projects IC-Light's megapixel price from a data URL source", () => {
    const plan = planned("relight", {
      image: pngDataUrl(2000, 1000),
      mood: "dawn",
    });

    expect(plan.model).toBe("iclight-v2");
    expect(plan.cost.basis).toBe("projected");
    expect(plan.cost.usd).toBeCloseTo(0.1 * 2);
    expect(
      planned("relight", { image: IMAGE, mood: "dawn" }).cost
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

describe("createMotif refusals", () => {
  it("refuses params without a model", () => {
    const error = refused("generate", {
      params: { style: "vector" },
      prompt: "a chair",
    });

    expect(error.code).toBe("INVALID_OPTION");
    expect(error.details).toStrictEqual({ field: "params", requires: "model" });
  });

  it("refuses params that replace a field the request set", () => {
    const error = refused("generate", {
      aspect: "3:2",
      model: "banana",
      params: { aspect_ratio: "1:1" },
      prompt: "a chair",
    });

    expect(error.code).toBe("INVALID_OPTION");
    expect(error.details).toStrictEqual({
      field: "params",
      key: "aspect_ratio",
    });
  });

  it("refuses params for a field the caller set, whatever its value", () => {
    const error = refused("generate", {
      count: 1,
      model: "banana",
      params: { num_images: 4 },
      prompt: "x",
    });

    expect(error.details).toStrictEqual({ field: "params", key: "num_images" });
  });

  it("refuses a params image_size outside the Model's bounds", () => {
    const error = refused("generate", {
      model: "flux2-pro",
      params: { image_size: { height: 4096, width: 4096 } },
      prompt: "x",
    });

    expect(error.code).toBe("INVALID_OPTION");
    expect(error.details).toMatchObject({
      field: "params",
      key: "image_size",
      model: "flux2-pro",
    });
  });

  it("names the creative field an unknown mood came from", () => {
    const error = refused("generate", {
      look: "editorial",
      mood: "dusk",
      prompt: "x",
    });

    expect(error.code).toBe("INVALID_OPTION");
    expect(error.details).toMatchObject({ field: "mood", task: "generate" });
  });

  it("refuses params that set a source or reference URL", () => {
    const erase = refused("erase", {
      image: IMAGE,
      model: "object-removal",
      params: { image_url: "https://example.com/other.png" },
      prompt: "the car",
    });
    const mesh = refused("mesh", {
      image: IMAGE,
      model: "hunyuan3d-v3",
      params: { back_image_url: "https://example.com/back.png" },
    });

    expect(erase.details).toStrictEqual({ field: "params", key: "image_url" });
    expect(mesh.details).toStrictEqual({
      field: "params",
      key: "back_image_url",
    });
  });

  it("refuses a scale outside the endpoint's enum, and a scale no endpoint takes", () => {
    const extract = refused("material", {
      image: IMAGE,
      mode: "extract",
      prompt: "the rug",
      scale: 3,
    });
    const negative = refused("upscale", { image: IMAGE, scale: -1 });

    expect(extract.details).toStrictEqual({
      accepts: [2, 4],
      field: "scale",
      model: "patina-extract",
      task: "material",
    });
    expect(negative.details).toMatchObject({ field: "scale", task: "upscale" });
  });

  it("sizes a source-sized endpoint by its enum: auto, or auto_ plus the resolution", () => {
    const plan = (input: TaskInput) =>
      client().plan("layers", {
        image: IMAGE,
        model: "seedream-layerize",
        ...input,
      });

    expect(plan({ aspect: "auto" })._unsafeUnwrap().body.image_size).toBe(
      "auto"
    );
    expect(plan({ resolution: "2K" })._unsafeUnwrap().body.image_size).toBe(
      "auto_2K"
    );
    expect(
      plan({ aspect: "auto", resolution: "1K" })._unsafeUnwrap().body.image_size
    ).toBe("auto_1K");
    expect(
      refused("layers", {
        aspect: "3:2",
        image: IMAGE,
        model: "seedream-layerize",
      }).details
    ).toStrictEqual({
      accepts: ["auto"],
      field: "aspect",
      model: "seedream-layerize",
      task: "layers",
    });
    expect(
      refused("layers", {
        image: IMAGE,
        model: "seedream-layerize",
        resolution: "4K",
      }).details
    ).toMatchObject({
      accepts: ["1K", "1.5K", "2K"],
      field: "resolution",
    });
  });

  it("refuses a tool param its record does not list, and one that does not fit it", () => {
    const unknown = refused("cutout", {
      image: IMAGE,
      model: "birefnet",
      params: { bogus_key: 1 },
    });
    const wrongEnum = refused("cutout", {
      image: IMAGE,
      model: "birefnet",
      params: { model: "Nope" },
    });
    const wrongType = refused("cutout", {
      image: IMAGE,
      model: "birefnet",
      params: { refine_foreground: "yes" },
    });

    expect(unknown.details).toMatchObject({
      field: "params",
      key: "bogus_key",
      model: "birefnet",
    });
    expect(unknown.details?.accepts).toContain("output_format");
    expect(wrongEnum.message).toContain("must be one of General Use (Light)");
    expect(wrongType.message).toContain("must be true or false");
  });

  it("holds a generation param to the limit the Task option has", () => {
    const aspect = refused("generate", {
      model: "ideogram3-transparent",
      params: { aspect_ratio: "21:9" },
      transparent: true,
      prompt: "x",
    });
    const resolution = refused("generate", {
      model: "flux2-pro",
      params: { resolution: "4K" },
      prompt: "x",
    });
    const count = refused("generate", {
      model: "banana",
      params: { num_images: 0 },
      prompt: "x",
    });

    expect(aspect.details).toMatchObject({
      field: "params",
      key: "aspect_ratio",
    });
    expect(resolution.details).toMatchObject({
      field: "params",
      key: "resolution",
    });
    expect(count.details).toMatchObject({ field: "params", key: "num_images" });
    expect(
      planned("generate", {
        model: "banana",
        params: { aspect_ratio: "21:9" },
        prompt: "x",
      }).body.aspect_ratio
    ).toBe("21:9");
  });

  it("refuses a request missing a parameter fal requires", () => {
    const error = refused("erase", { image: IMAGE });

    expect(error.code).toBe("INVALID_OPTION");
    expect(error.details).toStrictEqual({
      field: "prompt",
      model: "object-removal",
      task: "erase",
    });
  });

  it("refuses an exact size outside the Model's limits", () => {
    const error = refused("generate", {
      aspect: "4:1",
      model: "sunburst",
      prompt: "a banner",
    });

    expect(error.code).toBe("INVALID_OPTION");
    expect(error.details).toMatchObject({
      field: "aspect",
      model: "sunburst",
      task: "generate",
    });
    expect(error.details?.bounds).toMatchObject({ maxRatio: 3 });
  });

  it("refuses a ratio outside Bria's aspect_ratio enum", () => {
    const error = refused("reframe", {
      aspect: "21:9",
      image: IMAGE,
      model: "bria-expand",
    });

    expect(error.details).toMatchObject({
      field: "aspect",
      model: "bria-expand",
    });
  });

  it("skips a ranked Model that cannot take the request for one that can", () => {
    const fast = client().plan("reframe", {
      aspect: "21:9",
      image: IMAGE,
      tier: "fast",
    });
    const prompted = client().plan("reframe", {
      aspect: "16:9",
      image: IMAGE,
      prompt: "extend the sky",
    });

    expect(fast._unsafeUnwrap().model).toBe("ideogram-reframe");
    expect(prompted._unsafeUnwrap().model).toBe("bria-expand");
  });

  it("refuses a resolution on a named Model that can't take one", () => {
    const error = refused("generate", {
      model: "flux2-pro",
      prompt: "a chair",
      resolution: "4K",
    });

    expect(error.code).toBe(NO_MODEL_AVAILABLE);
    expect(error.details).toMatchObject({
      blockedBy: "resolution",
      unblockedBy: ["option"],
    });
  });

  it("refuses a generation mask without references", () => {
    const error = refused("generate", {
      mask: "https://example.com/mask.png",
      model: "sunburst",
      prompt: "a chair",
    });

    expect(error.details).toStrictEqual({
      field: "mask",
      requires: "references",
    });
  });

  it("refuses boxes it can't place", () => {
    const noSize = refused("erase", {
      boxes: [{ height: 20, width: 20, x: 10, y: 10 }],
      image: IMAGE,
      mode: "boxes",
    });
    const twoBoxes = refused("erase", {
      boxes: [
        { height: 20, width: 20, x: 10, y: 10 },
        { height: 20, width: 20, x: 40, y: 40 },
      ],
      image: pngDataUrl(100, 100),
      mode: "boxes",
    });
    const fractions = refused("segment", {
      boxes: [{ height: 0.5, width: 0.5, x: 0, y: 0 }],
      image: IMAGE,
      model: "sam3-image",
    });
    const unsupported = refused("reframe", {
      aspect: "16:9",
      boxes: [{ height: 20, width: 20, x: 10, y: 10 }],
      image: IMAGE,
    });

    expect(noSize.details).toStrictEqual({
      field: "sourceSize",
      model: "object-removal-bbox",
      task: "erase",
    });
    expect(twoBoxes.details).toMatchObject({ field: "boxes" });
    expect(fractions.details).toMatchObject({ field: "boxes" });
    expect(unsupported.details).toMatchObject({ field: "boxes" });
  });

  it("refuses a margin on a Model with no expand edges", () => {
    const error = refused("reframe", {
      aspect: "16:9",
      image: IMAGE,
      margin: { bottom: 0, left: 0, right: 0, top: 64 },
    });

    expect(error.details).toMatchObject({
      field: "margin",
      model: "ideogram-reframe",
    });
  });

  it("refuses a prompt on a restore Model that takes none", () => {
    const error = refused("restore", { image: IMAGE, prompt: "fix it" });

    expect(error.code).toBe("INVALID_OPTION");
    expect(error.details).toStrictEqual({
      field: "prompt",
      model: "topaz-restore",
      task: "restore",
    });
  });

  it.each([
    ["restyle", []],
    ["restyle", [REFERENCE, REFERENCE]],
    ["try-on", []],
    ["try-on", [REFERENCE, REFERENCE]],
  ] as const)("refuses %s with references %j", (task, references) => {
    const error = refused(task, { image: IMAGE, references });

    expect(error.code).toBe("INVALID_OPTION");
    expect(error.details).toStrictEqual({ field: "references", task });
  });

  it("refuses a relight with no prompt and no mood", () => {
    const error = refused("relight", { image: IMAGE });

    expect(error.code).toBe("INVALID_OPTION");
    expect(error.details).toStrictEqual({ field: "prompt", task: "relight" });
  });

  it("refuses a mood on a Task other than relight", () => {
    const error = refused("erase", {
      image: IMAGE,
      mood: "dawn",
      prompt: "the car",
    });

    expect(error.details).toMatchObject({ field: "mood", task: "erase" });
  });

  it("refuses a tile upscale without an image", () => {
    const error = refused("tile", { mode: "upscale" });

    expect(error.details).toStrictEqual({ field: "image", task: "tile" });
  });

  it("refuses mesh objects without a prompt naming the objects", () => {
    const error = refused("mesh", { image: IMAGE, mode: "objects" });

    expect(error.code).toBe("INVALID_OPTION");
    expect(error.details).toMatchObject({
      field: "prompt",
      model: "sam3-3d-objects",
    });
  });

  it("refuses an erase without an image", () => {
    const error = refused("erase", { prompt: "the car" });

    expect(error.code).toBe("INVALID_OPTION");
    expect(error.details).toMatchObject({ field: "image" });
  });

  it("carries the resolution's details on NO_MODEL_AVAILABLE", () => {
    const error = refused("erase", { image: IMAGE, transparent: true });

    expect(error.code).toBe(NO_MODEL_AVAILABLE);
    expect(error.details).toMatchObject({
      blockedBy: "transparency",
      task: "erase",
    });
    expect(error.details?.unblockedBy).toBeInstanceOf(Array);
  });

  it("refuses to run without a fal key, before any request", async () => {
    const { calls, fetch } = fakeFetch(() => ({ data: {} }));
    const result = await createMotif({ falKey: "", fetch }).erase({
      image: IMAGE,
      prompt: "the car",
    });

    expect(result._unsafeUnwrapErr().code).toBe("MISSING_API_KEY");
    expect(calls).toHaveLength(0);
  });
});

describe("createMotif run", () => {
  it("runs a sync tool and splits files from data", async () => {
    const preview = "https://fal.media/files/preview.png";
    const objects = [{ x_max: 0.9, x_min: 0.1, y_max: 0.8, y_min: 0.2 }];
    const { calls, fetch } = fakeFetch(() => ({
      data: { image: { url: preview }, objects },
      requestId: "req-sync",
    }));
    const result = await client(fetch).ask({
      image: IMAGE,
      mode: "detect",
      prompt: "car",
    });

    const output = result._unsafeUnwrap();
    expect(calls[0]?.url).toBe(
      `https://fal.run/${FAL_TOOLS["moondream-detect"].endpoint}`
    );
    expect(calls[0]?.body).toStrictEqual({ image_url: IMAGE, prompt: "car" });
    expect(output.model).toBe("moondream-detect");
    expect(output.chosenBy).toBe("ranking");
    expect(output.files).toStrictEqual([{ key: "image", url: preview }]);
    expect(output.data).toStrictEqual({ objects });
    expect(output.requestId).toBe("req-sync");
  });

  it("hands back the request id as soon as the queue accepts the run", async () => {
    const endpoint = FAL_TOOLS["topaz-restore"].endpoint;
    const events: string[] = [];
    const { fetch } = fakeFetch((call) => {
      if (call.method === "POST") {
        events.push("submit");
        return {
          data: {
            request_id: "req-early",
            response_url: `https://queue.fal.run/${endpoint}/requests/req-early`,
          },
        };
      }
      if (call.url.includes("/status")) {
        events.push("status");
        return { data: { status: "COMPLETED" } };
      }
      return {
        data: {
          image: { height: 10, url: "https://fal.media/r.png", width: 10 },
        },
      };
    });
    const result = await client(fetch).restore({
      image: IMAGE,
      onSubmitted: (requestId) => {
        events.push(`submitted ${requestId}`);
      },
    });

    expect(result._unsafeUnwrap().requestId).toBe("req-early");
    expect(events.slice(0, 3)).toStrictEqual([
      "submit",
      "submitted req-early",
      "status",
    ]);
  }, 10_000);

  it("queues a Model planned as synchronous when the caller asks for the request id", async () => {
    // object-removal runs synchronously by default; onSubmitted needs an id
    // before the result, which only the queue gives.
    const endpoint = FAL_TOOLS["object-removal"].endpoint;
    const events: string[] = [];
    const { calls, fetch } = fakeFetch((call) => {
      if (call.method === "POST") {
        return {
          data: {
            request_id: "req-erase",
            response_url: `https://queue.fal.run/${endpoint}/requests/req-erase`,
          },
        };
      }
      if (call.url.includes("/status")) {
        return { data: { status: "COMPLETED" } };
      }
      return {
        data: {
          image: { height: 10, url: "https://fal.media/e.png", width: 10 },
        },
      };
    });
    const result = await client(fetch).erase({
      image: IMAGE,
      onSubmitted: (requestId) => {
        events.push(requestId);
      },
      prompt: "the car",
    });

    expect(result._unsafeUnwrap().requestId).toBe("req-erase");
    expect(events).toStrictEqual(["req-erase"]);
    expect(calls[0]?.url).toContain("queue.fal.run");
  }, 10_000);

  it("keeps a synchronous Model synchronous without onSubmitted", async () => {
    const { calls, fetch } = fakeFetch(() => ({
      data: {
        image: { height: 10, url: "https://fal.media/e.png", width: 10 },
      },
    }));
    const result = await client(fetch).erase({
      image: IMAGE,
      prompt: "the car",
    });

    expect(result.isOk()).toBe(true);
    expect(calls[0]?.url).not.toContain("queue.fal.run");
  });

  it("queues a generation Model when the caller asks for progress", async () => {
    const statuses: string[] = [];
    const { calls, fetch } = fakeFetch((call) => {
      if (call.method === "POST") {
        return {
          data: {
            request_id: "req-gen",
            response_url:
              "https://queue.fal.run/fal-ai/flux-2-pro/requests/req-gen",
          },
        };
      }
      if (call.url.includes("/status")) {
        return { data: { status: "COMPLETED" } };
      }
      return { data: { images: [{ url: "https://fal.media/g.png" }] } };
    });
    const result = await client(fetch).generate({
      model: "flux2-pro",
      onProgress: (status) => {
        statuses.push(status);
      },
      prompt: "a room",
    });

    expect(result.isOk()).toBe(true);
    expect(calls[0]?.url).toContain("queue.fal.run");
    expect(statuses).toStrictEqual(["completed"]);
  }, 10_000);

  it("runs a synchronous tool synchronously when the caller asks for progress", async () => {
    const statuses: string[] = [];
    const { calls, fetch } = fakeFetch(() => ({
      data: {
        image: { height: 10, url: "https://fal.media/e.png", width: 10 },
      },
    }));
    const result = await client(fetch).erase({
      image: IMAGE,
      onProgress: (status) => {
        statuses.push(status);
      },
      prompt: "the car",
    });

    expect(result.isOk()).toBe(true);
    expect(calls[0]?.url).not.toContain("queue.fal.run");
    expect(statuses).toStrictEqual([]);
  });

  it("resumes a submitted run by its id without submitting again", async () => {
    const endpoint = FAL_TOOLS["topaz-restore"].endpoint;
    const restored = "https://fal.media/files/resumed.png";
    const { calls, fetch } = fakeFetch((call) => {
      if (call.url.includes("/status")) {
        return { data: { status: "COMPLETED" } };
      }
      return { data: { image: { height: 10, url: restored, width: 10 } } };
    });
    const result = await client(fetch).resume(
      "restore",
      { image: IMAGE },
      "req-held"
    );

    const output = result._unsafeUnwrap();
    expect(calls.some((call) => call.method === "POST")).toBe(false);
    expect(calls[0]?.url).toContain(
      `${queueAppPath(endpoint)}/requests/req-held/status`
    );
    expect(output.files).toStrictEqual([{ key: "image", url: restored }]);
    expect(output.requestId).toBe("req-held");
  }, 10_000);

  it("resumes from a stored plan, naming the files as the original run would", async () => {
    const motif = client(
      fakeFetch((call) =>
        call.url.includes("/status")
          ? { data: { status: "COMPLETED" } }
          : { data: { image: { height: 10, url: "https://fal.media/r.png" } } }
      ).fetch
    );
    const original = motif
      .plan("restore", { image: IMAGE }, { dryRun: true })
      ._unsafeUnwrap();
    // A plan is JSON: stored when the run was accepted, read back after a restart.
    const stored = structuredClone(original);
    const resumed = await motif.resumePlan(stored, "req-stored");
    const output = resumed._unsafeUnwrap();

    expect(output.files).toStrictEqual([
      { key: "image", url: "https://fal.media/r.png" },
    ]);
    expect(output).toMatchObject({
      model: original.model,
      requestId: "req-stored",
      task: "restore",
    });
  }, 10_000);

  it("says fal has no record of a resumed request that answers 404", async () => {
    const motif = client(
      async () =>
        new Response('{"detail":"Request not found"}', {
          headers: { "content-type": "application/json" },
          status: 404,
        })
    );
    const original = motif
      .plan("restore", { image: IMAGE }, { dryRun: true })
      ._unsafeUnwrap();
    const resumed = await motif.resumePlan(original, "req-gone");
    const error = resumed._unsafeUnwrapErr();

    expect(error.code).toBe(REQUEST_NOT_FOUND);
    expect(error.status).toBe(404);
    expect(error.details).toMatchObject({ requestId: "req-gone" });
  });

  it("says a job fal reports failed is failed, not still running", async () => {
    const motif = client(
      fakeFetch(() => ({ data: { error: "out of memory", status: "FAILED" } }))
        .fetch
    );
    const original = motif
      .plan("restore", { image: IMAGE }, { dryRun: true })
      ._unsafeUnwrap();
    const resumed = await motif.resumePlan(original, "req-bad");
    const error = resumed._unsafeUnwrapErr();

    expect(error.message).toBe("out of memory");
    expect(error.details).toMatchObject({ jobFailed: true });
  });

  it("knows which runs go through the queue", () => {
    const motif = client(fakeFetch(() => ({ data: {} })).fetch);
    const sync = motif
      .plan("erase", { image: IMAGE, prompt: "the car" }, { dryRun: true })
      ._unsafeUnwrap();
    const queued = motif
      .plan("restore", { image: IMAGE }, { dryRun: true })
      ._unsafeUnwrap();

    expect(runsQueued(sync, { onProgress: noop })).toBe(false);
    expect(runsQueued(sync, { onSubmitted: noop })).toBe(true);
    expect(runsQueued(queued, {})).toBe(true);
  });

  it("resumes an edit run at its app's queue path, not the edit route", async () => {
    // fal reads `fal-ai/nano-banana-pro/edit` back at `fal-ai/nano-banana-pro`;
    // the full route answers 405 (measured against fal, 2026-10-05).
    const { calls, fetch } = fakeFetch((call) => {
      if (call.url.includes("/status")) {
        return { data: { status: "COMPLETED" } };
      }
      return { data: { images: [{ url: "https://fal.media/files/b.png" }] } };
    });
    const result = await client(fetch).resume(
      "generate",
      { model: "banana", prompt: "a flat lay", references: [IMAGE] },
      "req-edit"
    );

    expect(result.isOk()).toBe(true);
    expect(calls.map((call) => call.url)).toStrictEqual([
      "https://queue.fal.run/fal-ai/nano-banana-pro/requests/req-edit/status?logs=1",
      "https://queue.fal.run/fal-ai/nano-banana-pro/requests/req-edit",
    ]);
  }, 10_000);

  it("runs a queued tool through submit, status and result", async () => {
    const endpoint = FAL_TOOLS["topaz-restore"].endpoint;
    const restored = "https://fal.media/files/restored.png";
    const statuses = [
      { queue_position: 2, status: "IN_QUEUE" },
      { status: "COMPLETED" },
    ];
    const { calls, fetch } = fakeFetch((call) => {
      if (call.method === "POST") {
        return {
          data: {
            request_id: "req-q",
            response_url: `https://queue.fal.run/${endpoint}/requests/req-q`,
          },
        };
      }
      if (call.url.includes("/status")) {
        return { data: statuses.shift() };
      }
      return { data: { image: { height: 1000, url: restored, width: 1000 } } };
    });
    const progress: [string, number | undefined][] = [];
    const result = await client(fetch).restore({
      ephemeral: true,
      image: IMAGE,
      onProgress: (status, position) => {
        progress.push([status, position]);
      },
    });

    const output = result._unsafeUnwrap();
    expect(calls[0]?.url).toBe(`https://queue.fal.run/${endpoint}`);
    expect(calls[0]?.headers["X-Fal-Store-IO"]).toBe("0");
    expect(progress).toStrictEqual([
      ["queued", 2],
      ["completed", undefined],
    ]);
    expect(output.files).toStrictEqual([{ key: "image", url: restored }]);
    expect(output.requestId).toBe("req-q");
    expect(output.cost.basis).toBe("measured");
  }, 10_000);

  it("hands onProgress only the log lines fal wrote since the last poll", async () => {
    const endpoint = FAL_TOOLS["topaz-restore"].endpoint;
    const statuses = [
      {
        logs: [{ message: "loading", timestamp: "2026-11-01T10:00:00Z" }],
        status: "IN_PROGRESS",
      },
      {
        logs: [
          { message: "loading", timestamp: "2026-11-01T10:00:00Z" },
          { message: "denoising", timestamp: "2026-11-01T10:00:03Z" },
        ],
        status: "IN_PROGRESS",
      },
      {
        logs: [
          { message: "loading", timestamp: "2026-11-01T10:00:00Z" },
          { message: "denoising", timestamp: "2026-11-01T10:00:03Z" },
        ],
        status: "COMPLETED",
      },
    ];
    const { fetch } = fakeFetch((call) => {
      if (call.method === "POST") {
        return {
          data: {
            request_id: "req-l",
            response_url: `https://queue.fal.run/${endpoint}/requests/req-l`,
          },
        };
      }
      if (call.url.includes("/status")) {
        return { data: statuses.shift() };
      }
      return {
        data: {
          image: { height: 1000, url: "https://fal.media/f.png", width: 1000 },
        },
      };
    });
    const heard: (readonly string[] | undefined)[] = [];
    const result = await client(fetch).restore({
      image: IMAGE,
      onProgress: (_status, _position, logs) => {
        heard.push(logs?.map((line) => line.message));
      },
    });

    expect(result.isOk()).toBe(true);
    expect(heard).toStrictEqual([["loading"], ["denoising"], undefined]);
  }, 15_000);

  it("puts the rigged mesh first when a mesh run rigs", async () => {
    const endpoint = FAL_TOOLS["meshy-v7.5"].endpoint;
    const mesh = "https://fal.media/files/mesh.glb";
    const rigged = "https://fal.media/files/rigged.glb";
    const { fetch } = fakeFetch((call) => {
      if (call.method === "POST") {
        return {
          data: {
            request_id: "req-rig",
            response_url: `https://queue.fal.run/${endpoint}/requests/req-rig`,
          },
        };
      }
      if (call.url.includes("/status")) {
        return { data: { status: "COMPLETED" } };
      }
      return {
        data: {
          model_glb: { url: mesh },
          rigged_character_glb: { url: rigged },
        },
      };
    });
    const result = await client(fetch).mesh({ image: IMAGE, rig: true });

    const output = result._unsafeUnwrap();
    expect(output.files[0]).toStrictEqual({
      key: "rigged_character_glb",
      url: rigged,
    });
    expect(output.files[1]).toStrictEqual({ key: "model_glb", url: mesh });
  }, 10_000);

  it("merges params into a generation's sent body", async () => {
    const image = "https://fal.media/files/chair.png";
    const { calls, fetch } = fakeFetch(() => ({
      data: { images: [{ url: image }], seed: 7 },
    }));
    const result = await client(fetch).generate({
      model: "banana",
      params: { thinking_level: "high" },
      prompt: "a red chair",
    });

    const output = result._unsafeUnwrap();
    expect(calls[0]?.url).toBe(`https://fal.run/${MODELS.banana?.endpoint}`);
    expect(calls[0]?.body).toMatchObject({
      prompt: "a red chair",
      thinking_level: "high",
    });
    expect(output.files).toStrictEqual([{ key: "images", url: image }]);
    expect(output.data).toStrictEqual({ seed: 7 });
    expect(output.chosenBy).toBe("model");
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
      planned("generate", { model: "seedream5", prompt: "x" }).size
    ).toStrictEqual({ height: 1024, width: 1024 });
    expect(
      planned("generate", { model: "banana2", prompt: "x", resolution: "1K" })
        .size
    ).toBeNull();
  });
});
