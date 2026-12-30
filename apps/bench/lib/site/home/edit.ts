import { taskCommand } from "@/lib/site/home/commands";
import type { Chapter, Entry } from "@/lib/site/home/types";

/** The Edit chapter, as the Paper file sets it on the desktop and phone
 * boards. The words follow that file exactly. */

const erase = {
  id: "remove-an-object",
  headline: "Remove an object.",
  body: "Ask Motif to remove the small bottle and fill in the gap.",
  command: taskCommand("erase", "motif erase"),
  figures: [
    {
      caption: "Before",
      image: {
        alt: "Three amber glass bottles, two tall and one small, beside a white bowl on a pale stone shelf, with sun slanting across a peach wall.",
        height: 781,
        src: "/demo/sources/apothecary.jpg",
        width: 1400,
      },
    },
    {
      caption: "After",
      image: {
        alt: "The same shelf with the small bottle gone: two tall amber bottles and the white bowl, and the stone and shadows filled in where it stood.",
        height: 781,
        src: "/demo/erase/apothecary.jpg",
        width: 1400,
      },
    },
  ],
} as const satisfies Entry;

const cutout = {
  id: "remove-the-background",
  headline: "Remove the background.",
  body: "Cut out the subject of a photo or video.",
  command: taskCommand("cutout", "motif cutout"),
  figures: [
    {
      image: {
        alt: "The original photo: a speckled cream stoneware vase standing on rumpled linen against a pale wall.",
        height: 1000,
        src: "/demo/vase/vase.jpg",
        width: 1000,
      },
    },
    {
      image: {
        alt: "The cut-out: the same vase on its own, with no background.",
        height: 505,
        src: "/demo/showcase/nobg-trim.png",
        width: 341,
      },
    },
  ],
} as const satisfies Entry;

const reframe = {
  id: "extend-the-frame",
  headline: "Extend the frame.",
  body: "Turn a landscape photo into a square without cropping the original.",
  command: taskCommand("reframe", "motif reframe"),
  figures: [
    {
      image: {
        alt: "A sunlit room with a wooden bench draped in a cream throw and a branch in a white vase, made square by painting in more wall above and more floorboards below the wide original.",
        height: 1400,
        src: "/demo/expand/interior-square.jpg",
        width: 1400,
      },
    },
  ],
  /** Words set inside the dashed outline that marks the wide original. The
   * phone's are shorter, to stay clear of the sun on the wall. */
  original: "The original photo",
  originalPhone: "Original",
} as const satisfies Entry & {
  readonly original: string;
  readonly originalPhone: string;
};

const upscale = {
  id: "upscale",
  headline: "Upscale an image.",
  body: "This photo went from 360 to 1,440 pixels wide.",
  command: taskCommand("upscale", "motif upscale"),
  figures: [
    {
      caption: "360 pixels",
      image: {
        alt: "A ribbed cream pot on a stone plinth, cropped from a picture 360 pixels wide.",
        height: 356,
        src: "/demo/showcase/cup-360.png",
        width: 268,
      },
    },
    {
      caption: "1,440 pixels",
      image: {
        alt: "The same crop at 1,440 pixels, the pot's ribs and rim sharp.",
        height: 1424,
        src: "/demo/showcase/cup-1440.jpg",
        width: 1072,
      },
    },
  ],
} as const satisfies Entry;

const relight = {
  id: "relight",
  headline: "Change the lighting.",
  body: "Swap daylight for warm lamplight or soften harsh shadows.",
  command: taskCommand("relight", "motif relight"),
  figures: [
    {
      before: {
        alt: "The whole living room in flat daylight.",
        height: 900,
        src: "/demo/relight/day.jpg",
        width: 1600,
      },
      image: {
        alt: "A panelled living room with a curved cream sofa, a marble table and cane chairs by tall windows, split down the middle: flat daylight on the left, lamplight and blue dusk on the right.",
        height: 900,
        src: "/demo/showcase/light-split.jpg",
        width: 1600,
      },
      phone: {
        before: {
          alt: "The whole living room in flat daylight.",
          height: 900,
          src: "/demo/relight/day-square.jpg",
          width: 900,
        },
        image: {
          alt: "A panelled living room with a curved cream sofa, a marble table and cane chairs by tall windows, split down the middle: flat daylight on the left, lamplight and blue dusk on the right.",
          height: 900,
          src: "/demo/showcase/light-split-square.jpg",
          width: 900,
        },
      },
    },
  ],
  /** The two halves of the split picture, left then right. */
  sides: ["Flat daylight", "Evening light"],
} as const satisfies Entry & { readonly sides: readonly [string, string] };

const restyle = {
  id: "match-the-style",
  headline: "Match a style.",
  body: "Use a reference image to turn a photo into an ink and watercolour illustration.",
  command: taskCommand("restyle", "motif restyle"),
  figures: [
    {
      image: {
        alt: "The sunlit room with its bench, throw and vases redrawn in ink and watercolour.",
        height: 1116,
        src: "/demo/restyle/room.jpg",
        width: 2000,
      },
    },
    {
      caption: "Original",
      image: {
        alt: "A sunlit room with a wooden bench, a cream throw and a branch in a white vase.",
        height: 781,
        src: "/demo/sources/interior.jpg",
        width: 1400,
      },
    },
    {
      caption: "Style reference",
      image: {
        alt: "An ink and watercolour drawing of a kitchen with dark green cabinets, pendant lamps and stools.",
        height: 1024,
        src: "/demo/restyle/reference.jpg",
        width: 1024,
      },
    },
  ],
} as const satisfies Entry;

const tryOn = {
  id: "put-on-a-garment",
  headline: "Try on clothes.",
  body: "Preview a jacket on someone using a portrait and a product photo.",
  command: taskCommand("try-on", "motif try-on"),
  figures: [
    {
      caption: "Result",
      image: {
        alt: "A woman standing barefoot in a plaster-walled room, wearing a rust cotton work jacket over linen trousers.",
        height: 2048,
        src: "/demo/try-on/dressed.jpg",
        width: 2048,
      },
    },
    {
      caption: "Person",
      image: {
        alt: "The same woman in a white T-shirt and linen trousers.",
        height: 2048,
        src: "/demo/try-on/person.jpg",
        width: 2048,
      },
    },
    {
      caption: "Jacket",
      image: {
        alt: "A rust cotton work jacket laid flat on a cream ground.",
        height: 1256,
        src: "/demo/showcase/garment-tall.jpg",
        width: 1000,
      },
    },
  ],
} as const satisfies Entry;

const restore = {
  id: "repair-a-damaged-photo",
  headline: "Restore a photo.",
  body: "Reduce blur and noise, and bring back faded colours.",
  command: taskCommand("restore", "motif restore"),
  figures: [
    {
      before: {
        alt: "The whole photo, blurred and faded.",
        height: 678,
        src: "/demo/restore/damaged-crop.jpg",
        width: 1024,
      },
      image: {
        alt: "A sage glazed jug and a folded linen cloth on a plaster shelf, split down the middle: blurred and faded on the left, sharp and clear on the right.",
        height: 678,
        src: "/demo/showcase/restore-split.jpg",
        width: 1024,
      },
    },
  ],
  /** The two halves of the split picture, left then right. */
  sides: ["Before", "After"],
} as const satisfies Entry & { readonly sides: readonly [string, string] };

export const EDIT = {
  id: "edit",
  title: "Edit",
  intro:
    "The CLI saves edits as new files by default, so you keep the original.",
  tone: "ground",
  entries: [erase, cutout, reframe, upscale, relight, restyle, tryOn, restore],
} as const satisfies Chapter;
