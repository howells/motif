import { describe, expect, it } from "vitest";

import type { TaskInput } from "../src/index";
import { createMotif, NO_MODEL_AVAILABLE } from "../src/index";
import {
  client,
  fakeFetch,
  IMAGE,
  planned,
  pngDataUrl,
  REFERENCE,
  refused,
} from "./task-client-fixtures";

const plan = (input: TaskInput) =>
  client().plan("layers", {
    image: IMAGE,
    model: "seedream-layerize",
    ...input,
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
      model: "banana3",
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
      model: "banana3",
      params: { num_images: 4 },
      prompt: "x",
    });

    expect(error.details).toStrictEqual({ field: "params", key: "num_images" });
  });

  it("refuses a params image_size outside the Model's bounds", () => {
    const error = refused("generate", {
      model: "sunburst",
      params: { image_size: { height: 4096, width: 4096 } },
      prompt: "x",
    });

    expect(error.code).toBe("INVALID_OPTION");
    expect(error.details).toMatchObject({
      field: "params",
      key: "image_size",
      model: "sunburst",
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
      model: "muse-image-2",
      params: { aspect_ratio: "8:1" },
      prompt: "x",
    });

    const resolution = refused("generate", {
      model: "muse-image-2",
      params: { resolution: "4K" },
      prompt: "x",
    });

    const count = refused("generate", {
      model: "banana3",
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
        model: "banana3",
        params: { aspect_ratio: "21:9" },
        prompt: "x",
      }).body.aspect_ratio
    ).toBe("21:9");
  });

  it("refuses a request missing a parameter fal requires", () => {
    const error = refused("erase", { image: IMAGE });

    expect(error.code).toBe("INVALID_OPTION");
    expect(error.details).toStrictEqual({ field: "prompt", task: "erase" });
    expect(
      refused("erase", { image: IMAGE, model: "object-removal" }).details
    ).toStrictEqual({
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
    const wide = client().plan("reframe", { aspect: "21:9", image: IMAGE });

    const prompted = client().plan("reframe", {
      aspect: "16:9",
      image: IMAGE,
      prompt: "extend the sky",
    });

    expect(wide._unsafeUnwrap().model).toBe("ideogram-reframe");
    expect(prompted._unsafeUnwrap().model).toBe("bria-expand");
  });

  it("refuses a resolution on a named Model that can't take one", () => {
    const error = refused("generate", {
      model: "muse-image-2",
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
      model: "bria-expand",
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
    const error = refused("reframe", { image: IMAGE, transparent: true });

    expect(error.code).toBe(NO_MODEL_AVAILABLE);
    expect(error.details).toMatchObject({
      blockedBy: "transparency",
      task: "reframe",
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
