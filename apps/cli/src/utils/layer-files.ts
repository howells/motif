/**
 * Naming a saved stack of layers that came back unnamed.
 *
 * fal documents the background as the first layer, but has returned it last,
 * and nothing in the response says which is which. The pixels do: the
 * background is the one layer with no transparency.
 */

import { rename } from "node:fs/promises";
import { dirname, extname, join } from "node:path";

import { hasTransparentPixels } from "./alpha";
import type { WrittenFile } from "./output-files";

async function renamed(file: WrittenFile, stem: string): Promise<WrittenFile> {
  const path = join(dirname(file.path), `${stem}${extname(file.path)}`);
  await rename(file.path, path);

  return { ...file, path };
}

/**
 * The background moved to the front and saved as `background`, with the rest
 * as `layer-1`, `layer-2`... in the order they came. Unchanged unless exactly
 * one layer is opaque, since a mislabelled file is worse than a positional one.
 */
export async function backgroundFirst(
  files: readonly WrittenFile[]
): Promise<readonly WrittenFile[]> {
  const transparent = await Promise.all(
    files.map(async (file) => await hasTransparentPixels(file.path))
  );

  const background = files[transparent.indexOf(false)];

  if (
    files.length < 2 ||
    background === undefined ||
    transparent.filter((value) => !value).length !== 1
  ) {
    return files;
  }

  const foreground = files.filter((file) => file !== background);

  return await Promise.all([
    renamed(background, "background"),
    ...foreground.map(
      async (file, index) => await renamed(file, `layer-${index + 1}`)
    ),
  ]);
}
