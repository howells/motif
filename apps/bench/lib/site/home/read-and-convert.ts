import { cliCommand, taskCommand } from "./commands";
import type { Chapter, Entry } from "./types";

/** The Read and convert chapter, on the mount: what Motif reads out of a
 * picture and what it turns a picture into. The words follow the Paper file
 * "Motif" exactly. */

const ASK = {
  id: "ask",
  headline: "Ask about an image.",
  body: "Count objects, read a label or generate alt text.",
  command: taskCommand("ask", "motif ask"),
  // From a real `motif ask` on this picture. If the picture or the question
  // changes, run it again and use the new answer word for word.
  exchange: {
    question: {
      speaker: "You",
      text: "How many blocks of clay are there, and where are they?",
    },
    answer: {
      speaker: "Motif",
      text: "There are four blocks of clay arranged on a wooden work surface.",
    },
  },
  figures: [
    {
      image: {
        alt: "Four blocks of raw clay on a board by a studio window, beside a clay pot on a round wooden turntable.",
        height: 1000,
        src: "/demo/series/02.jpg",
        width: 1000,
      },
    },
  ],
} as const satisfies Entry;

const SEGMENT = {
  id: "segment",
  headline: "Select an object.",
  body: "Use a phrase like “the white bowl” to mask part of a photo or video.",
  command: taskCommand("segment", "motif segment"),
  figures: [
    {
      image: {
        alt: "Three clear glass bottles, faded back, and a cream ceramic bowl picked out at full strength on a white stone ledge.",
        height: 781,
        src: "/demo/showcase/segment-focus.jpg",
        width: 1400,
      },
    },
  ],
} as const satisfies Entry;

const LAYERS = {
  id: "layers",
  headline: "Split an image into layers.",
  body: "Move the pot, plinth and background independently.",
  command: taskCommand("layers", "motif layers"),
  // Back to front. Each is its layer alone, on a square the size of the
  // tilted sheet it is drawn on.
  figures: [
    {
      image: {
        alt: "A still life pulled apart into three tilted sheets. The first shows the plaster wall behind it.",
        height: 869,
        src: "/demo/layers/sheet-wall.png",
        width: 869,
      },
    },
    {
      image: {
        alt: "The second sheet, transparent, shows the stone plinth.",
        height: 869,
        src: "/demo/layers/sheet-plinth.png",
        width: 869,
      },
    },
    {
      image: {
        alt: "The third sheet, transparent, shows the ribbed pot that stood on the plinth.",
        height: 869,
        src: "/demo/layers/sheet-pot.png",
        width: 869,
      },
    },
  ],
} as const satisfies Entry;

const MAPS = {
  id: "map",
  headline: "Generate depth, pose and edge maps.",
  body: "Use a map from a reference photo to guide the composition of a new image.",
  command: taskCommand("map", "motif map"),
  figures: [
    {
      caption: "Depth",
      image: {
        alt: "A depth map of a pottery studio: the kiln near the camera in pale grey, the shelves behind it fading to black.",
        height: 1000,
        src: "/demo/depth/studio.png",
        width: 1000,
      },
    },
    {
      caption: "Pose",
      image: {
        alt: "A standing figure drawn as a stick skeleton of coloured joints and limbs on black.",
        height: 1024,
        src: "/demo/pose/figure.jpg",
        width: 1024,
      },
    },
    {
      caption: "Edges",
      image: {
        alt: "The outlines of a ribbed pot on a plinth, traced in white lines on black.",
        height: 640,
        src: "/demo/showcase/edges-pot.jpg",
        width: 640,
      },
    },
  ],
} as const satisfies Entry;

const MATERIALS = {
  id: "material",
  headline: "Create a 3D material.",
  body: "Turn a photo of linen into a set of texture maps.",
  command: taskCommand("material", "motif material"),
  figures: [
    {
      caption: "Base colour",
      image: {
        alt: "Folds of natural cream linen, its weave visible, lit evenly.",
        height: 1400,
        src: "/demo/materials/basecolor.jpg",
        width: 1400,
      },
    },
    {
      caption: "Normal",
      image: {
        alt: "The same linen as a blue and violet normal map, its folds and weave as shifts of colour.",
        height: 1400,
        src: "/demo/materials/normal.jpg",
        width: 1400,
      },
    },
    {
      caption: "Roughness",
      image: {
        alt: "The same linen as a roughness map in dark greys.",
        height: 1400,
        src: "/demo/materials/roughness.jpg",
        width: 1400,
      },
    },
  ],
} as const satisfies Entry;

const VECTORIZE = {
  id: "vectorize",
  headline: "Convert to SVG.",
  body: "Trace a logo or illustration as a vector that stays sharp at any size.",
  command: taskCommand("vectorize", "motif vectorize"),
  figures: [
    {
      caption: "Original, zoomed in",
      image: {
        alt: "Close on an olive-green drawing of a sprig printed on textured paper, its edges soft with the paper's grain.",
        height: 840,
        src: "/demo/showcase/mark-pixels-zoom.png",
        width: 628,
      },
    },
    {
      caption: "SVG, zoomed in",
      image: {
        alt: "The same sprig traced as flat olive-green shapes with clean, sharp edges on a plain ground.",
        height: 840,
        src: "/demo/showcase/mark-vector-zoom.png",
        width: 628,
      },
    },
  ],
} as const satisfies Entry;

const MESH = {
  id: "mesh",
  headline: "Build a 3D model.",
  body: "Generate a textured mesh from one photo. Add a rig for animation.",
  command: taskCommand("mesh", "motif mesh"),
  figures: [
    {
      caption: "Photo",
      image: {
        alt: "A woman in a loose linen top and trousers standing in a bare room with a tall window.",
        height: 1400,
        src: "/demo/sources/figure.jpg",
        width: 939,
      },
    },
    {
      caption: "Rigged 3D model",
      image: {
        alt: "The same woman as a textured 3D model, standing on her own with no room around her.",
        height: 532,
        src: "/demo/showcase/rigged-trim.png",
        width: 380,
      },
    },
  ],
} as const satisfies Entry;

const SHEET = {
  id: "sheet",
  headline: "Make a contact sheet.",
  body: "Compare images side by side, labelled by filename or cost.",
  command: cliCommand("sheet", "motif sheet"),
  figures: [
    {
      image: {
        alt: "A contact sheet of six pictures, each labelled underneath with its file name.",
        height: 1192,
        src: "/demo/showcase/contact-sheet.jpg",
        width: 1632,
      },
      phone: {
        image: {
          alt: "A contact sheet of six pictures, each labelled underneath with its file name.",
          height: 1776,
          src: "/demo/showcase/contact-sheet-phone.jpg",
          width: 1096,
        },
      },
    },
  ],
} as const satisfies Entry;

export const READ_AND_CONVERT: Chapter = {
  id: "read-and-convert",
  title: "Read and convert",
  intro: "Get captions, masks, layers and 3D models from your images.",
  tone: "mount",
  entries: [ASK, SEGMENT, LAYERS, MAPS, MATERIALS, VECTORIZE, MESH, SHEET],
};
