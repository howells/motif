import { describe, expect, it } from "vitest";

import { estimateCost } from "../src/cost";
import { createMotif, formatCost, sumCosts } from "../src/index";
import type { TaskInput } from "../src/index";
import { GENERATION_MODELS, MODELS } from "../src/models";
import { projectedToolCost, reportedUsd } from "../src/tool-cost";

describe("estimateCost", () => {
  it("multiplies a flat price by the image count", () => {
    const flat = MODELS["muse-image-2"]?.pricePerImageUsd;
    expect(flat).toBe(0.01);
    expect(estimateCost("muse-image-2")).toBeCloseTo(0.01);
    expect(estimateCost("muse-image-2", 3)).toBeCloseTo(0.03);
  });

  it("is null for a token-metered Model", () => {
    for (const id of ["sunburst", "sunburst2.5", "banana3", "mai-image-2.7"]) {
      expect(estimateCost(id)).toBeNull();
    }
  });
});

describe("estimateCost refusals", () => {
  it("refuses an id that is not a registry Model", () => {
    expect(() => estimateCost("nope")).toThrow("Unknown Model: nope");
  });

  it("takes the charge fal states over any rate, and nothing else as one", () => {
    expect(reportedUsd({ cost: 0.21 })).toBe(0.21);
    expect(reportedUsd({ cost: 0, currency: "USD" })).toBe(0);
    for (const usage of [
      undefined,
      null,
      { cost: "0.2" },
      { cost: -0.2 },
      { cost: 1, currency: "EUR" },
      { cost: Number.POSITIVE_INFINITY },
      { input_tokens: 30 },
    ]) {
      expect(reportedUsd(usage)).toBeUndefined();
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

describe("small costs", () => {
  it("keeps measured fractions and unknowns separate through display", () => {
    const { known, unknown } = sumCosts([
      0,
      0.00000001,
      null,
      0.00014375,
      null,
    ]);
    expect(unknown).toBe(2);
    expect(formatCost(known)).toBe("$0.00014376");
    expect(formatCost(1e-16)).toBe("$1e-16");
  });

  it("distinguishes unknowns, zeros, quotes and exact amounts", () => {
    expect(formatCost(0.0020448)).toBe("$0.002");
    expect(formatCost(0.001111111, "amount")).toBe("$0.001111111");
    expect(formatCost(1.00000001, "total")).toBe("$1.00000001");
    expect(formatCost(0)).toBe("$0.000");
    expect(formatCost(null)).toBe("metered");
  });
});
