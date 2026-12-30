export interface Tile {
  readonly height: number;
  readonly name: string;
  readonly src: string;
  readonly width: number;
}

export const SAMPLE: Tile = {
  height: 1024,
  name: "Limestone wall",
  src: "/demo/tile/wall.jpg",
  width: 1024,
};

export const TILE_COMMAND = 'motif tile "a seamless limestone wall" --dry-run';

export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

/** The slider doubles the tile every 25 steps. Count the long edge of
 * the image along the short edge of the preview, so portraits fit too. */
export function repeatsAt(scale: number): number {
  return 8 / 2 ** (scale / 25);
}
