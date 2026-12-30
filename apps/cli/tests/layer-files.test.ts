import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";

import sharp from "sharp";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { backgroundFirst } from "../src/utils/layer-files";
import type { WrittenFile } from "../src/utils/output-files";

let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "motif-layer-files-"));
});

afterEach(() => {
  rmSync(dir, { force: true, recursive: true });
});

/** A saved 2x2 layer, its red channel marking which one it is. */
async function layer(
  name: string,
  red: number,
  alpha: number
): Promise<WrittenFile> {
  const path = join(dir, name);
  await sharp({
    create: {
      background: { alpha, b: 0, g: 0, r: red },
      channels: 4,
      height: 2,
      width: 2,
    },
  })
    .png()
    .toFile(path);

  return { key: "layers", path, size: "1KB" };
}

const names = (files: readonly WrittenFile[]): string[] =>
  files.map((file) => basename(file.path));

describe(backgroundFirst, () => {
  it("moves an opaque layer that came last to the front, keeping the rest in order", async () => {
    const files = await backgroundFirst([
      await layer("layers.png", 10, 0),
      await layer("layers-2.png", 20, 0),
      await layer("layers-3.png", 30, 1),
    ]);

    expect(names(files)).toStrictEqual([
      "background.png",
      "layer-1.png",
      "layer-2.png",
    ]);
    expect(readdirSync(dir).sort()).toStrictEqual([
      "background.png",
      "layer-1.png",
      "layer-2.png",
    ]);

    const { channels } = await sharp(files[0]?.path).stats();

    expect(channels[0]?.max).toBe(30);
  });

  it("leaves the names alone when no single layer is the background", async () => {
    const none = [
      await layer("layers.png", 1, 0),
      await layer("layers-2.png", 2, 0),
    ];

    const both = [
      await layer("images.png", 1, 1),
      await layer("images-2.png", 2, 1),
    ];

    await expect(backgroundFirst(none)).resolves.toStrictEqual(none);
    await expect(backgroundFirst(both)).resolves.toStrictEqual(both);
    await expect(backgroundFirst(both.slice(0, 1))).resolves.toStrictEqual(
      both.slice(0, 1)
    );
  });
});
