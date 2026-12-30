import { join } from "node:path";

import sharp from "sharp";
import { describe, expect, it } from "vitest";

import { SAMPLE, repeatsAt } from "./checker";

describe("texture checker", () => {
  it("opens with the actual pixel dimensions of the sample", async () => {
    const image = await sharp(
      join(import.meta.dirname, "../../public", SAMPLE.src)
    ).metadata();

    expect([SAMPLE.width, SAMPLE.height]).toStrictEqual([
      image.width,
      image.height,
    ]);
  });

  it("doubles the tile size at each quarter of the zoom range", () => {
    expect([0, 25, 50, 75, 100].map(repeatsAt)).toStrictEqual([
      8, 4, 2, 1, 0.5,
    ]);
  });
});
