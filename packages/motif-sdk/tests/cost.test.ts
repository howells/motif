import { describe, expect, it } from "vitest";

import { estimateCost } from "../src/cost";
import { createMotif } from "../src/index";
import type { TaskInput } from "../src/index";
import { GENERATION_MODELS, MODELS } from "../src/models";
import { projectedToolCost, reportedCost } from "../src/tool-cost";

function price(model: string): number {
  const value = MODELS[model]?.pricePerImageUsd;
  if (value === undefined) {
    throw new Error(`missing configured price for ${model}`);
  }
  return value;
}

describe("estimateCost", () => {
  it("charges banana2 at fal's published resolution tiers", () => {
    const base = price("banana2");
    expect(estimateCost("banana2", "0.5K")).toBeCloseTo(base * 0.75);
    expect(estimateCost("banana2", "1K")).toBeCloseTo(base);
    expect(estimateCost("banana2", "2K")).toBeCloseTo(base * 1.5);
    expect(estimateCost("banana2", "4K")).toBeCloseTo(base * 2);
  });

  it("doubles banana at 4K only", () => {
    const base = price("banana");
    expect(estimateCost("banana", "1K")).toBeCloseTo(base);
    expect(estimateCost("banana", "2K")).toBeCloseTo(base);
    expect(estimateCost("banana", "4K")).toBeCloseTo(base * 2);
  });

  it("multiplies by image count", () => {
    expect(estimateCost("banana2", "4K", 3)).toBeCloseTo(
      price("banana2") * 2 * 3
    );
  });

  it("ignores resolution for models without tiered pricing", () => {
    expect(estimateCost("flux2-pro", "4K")).toBeCloseTo(price("flux2-pro"));
  });

  it("defaults grok-image-2 and grok-image-quality to 2K when resolution is omitted", () => {
    expect(estimateCost("grok-image-2")).toBeCloseTo(0.08);
    expect(estimateCost("grok-image-2", "1K")).toBeCloseTo(0.06);
    expect(estimateCost("grok-image-quality")).toBeCloseTo(0.07);
    expect(estimateCost("grok-image-quality", "1K")).toBeCloseTo(0.05);
  });

  it("prices seedream5 at the 2x tier when image_size exceeds 1536x1536", () => {
    const plan = createMotif()
      .plan(
        "generate",
        {
          model: "seedream5",
          params: { image_size: { height: 2048, width: 2048 } },
          prompt: "a stoneware pitcher",
        },
        { dryRun: true }
      )
      ._unsafeUnwrap();
    expect(plan.cost).toStrictEqual({ basis: "projected", usd: 0.135 });
  });
});

describe("estimateCost refusals", () => {
  it("refuses an id that is not a registry Model", () => {
    expect(() => estimateCost("nope")).toThrow("Unknown Model: nope");
  });

  it("takes the charge fal states over any rate, and nothing else as one", () => {
    expect(reportedCost({ usage: { cost: 0.21 } })).toStrictEqual({
      basis: "measured",
      usd: 0.21,
    });
    for (const result of [
      {},
      { usage: null },
      { usage: { cost: "0.2" } },
      { usage: { input_tokens: 30 } },
    ]) {
      expect(reportedCost(result)).toBeUndefined();
    }
  });

  it("prices every generation Model or marks it token-metered", () => {
    for (const id of GENERATION_MODELS) {
      expect(() => estimateCost(id)).not.toThrow();
    }
  });
});

describe("output-second price", () => {
  const kling = { audioUsd: 0.168, kind: "output-second", usd: 0.112 } as const;

  it("charges the audio rate unless generate_audio is false", () => {
    expect(projectedToolCost(kling, { duration: "5" }).usd).toBeCloseTo(0.84);
    expect(
      projectedToolCost(kling, { duration: "5", generate_audio: false }).usd
    ).toBeCloseTo(0.56);
  });

  it("charges the one rate of a Model with no audio switch", () => {
    expect(
      projectedToolCost({ kind: "output-second", usd: 0.14 }, { duration: "5" })
        .usd
    ).toBeCloseTo(0.7);
  });

  it("is unknown without a numeric duration", () => {
    expect(projectedToolCost(kling, { duration: "soon" })).toStrictEqual({
      basis: "unknown",
      usd: null,
    });
  });
});

function priced(task: "cutout" | "mesh", input: TaskInput): number | null {
  return createMotif().plan(task, input, { dryRun: true })._unsafeUnwrap().cost
    .usd;
}

describe("callPrice", () => {
  const image = "https://example.com/chair.png";

  it("adds each of Meshy 7.5's options to its base price", () => {
    const mesh = (params: Record<string, unknown>) =>
      priced("mesh", { image, model: "meshy-v7.5", params });

    expect(mesh({})).toBeCloseTo(1.2);
    expect(mesh({ should_texture: false })).toBeCloseTo(0.8);
    expect(mesh({ texture_resolution: "8k" })).toBeCloseTo(1.4);
    expect(
      mesh({ enable_rigging: true, geometry_resolution: "4k" })
    ).toBeCloseTo(1.6);
  });

  it("charges Bria more when a prompt says what to keep", () => {
    expect(priced("cutout", { image, model: "bria-rmbg" })).toBeCloseTo(0.018);
    expect(
      priced("cutout", { image, model: "bria-rmbg", prompt: "only the chair" })
    ).toBeCloseTo(0.03);
  });
});
