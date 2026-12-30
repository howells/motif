// Relative, not `@/`, so the Make tests (outside the app's tsconfig) can
// read the chapter's type.
import { CHECKER_PATH } from "../content";
import { cliCommand, taskCommand } from "./commands";
import type { Chapter, Figure, ImageRef } from "./types";

/** The Create chapter, as the Paper file "Motif" sets it: desktop sections 03
 * (Create), 04 (Seamless textures) and 05 (Create, continued); phone 04 to 06. */

const VASE: ImageRef = {
  alt: "A cream stoneware vase on a linen cloth by a window.",
  height: 1000,
  src: "/demo/vase/vase.jpg",
  width: 1000,
};

function picture(image: ImageRef): Figure {
  return { image };
}

function seriesFrame(number: string, alt: string): Figure {
  return picture({
    alt,
    height: 1000,
    src: `/demo/series/${number}.jpg`,
    width: 1000,
  });
}

export const MAKE: Chapter = {
  id: "make",
  title: "Create",
  intro: "Start with a prompt and add reference photos if you like.",
  nav: "Examples",
  tone: "ground",
  entries: [
    {
      id: "from-a-sentence",
      headline: "Generate an image.",
      body: "Switch models without changing how you set the aspect ratio or resolution.",
      command: taskCommand("generate", 'motif "…"'),
      figures: [
        picture({
          alt: "A stone barn beside a field of ripe wheat under low grey cloud, with clipped hedges along the gravel.",
          height: 2048,
          src: "/demo/showcase/barn.jpg",
          width: 2048,
        }),
        picture({
          alt: "A blank sketchbook, a pencil with its shavings and a steel ruler on a grey desk by a window.",
          height: 1024,
          src: "/demo/showcase/desk.jpg",
          width: 768,
        }),
        picture({
          alt: "A woman in a linen shirt against a pale plaster wall, looking at the camera.",
          height: 2048,
          src: "/demo/looks/portrait.jpg",
          width: 2048,
        }),
      ],
    },
    {
      id: "from-your-photos",
      headline: "Combine a few photos.",
      body: "The cup, vase, bottle and linen each came from a different photo.",
      command: taskCommand(
        "generate",
        'motif "…" -e cup.jpg -e linen.jpg -e vase.jpg -e bottle.jpg'
      ),
      phoneCommand: taskCommand(
        "generate",
        'motif "…" -e cup.jpg -e vase.jpg …'
      ),
      figures: [
        picture({
          alt: "A still life of a ribbed cup, a cream vase and an amber bottle on folded linen against an olive wall.",
          height: 2048,
          src: "/demo/showcase/still-life.jpg",
          width: 1632,
        }),
        picture({
          alt: "A ribbed cream cup on a white stone plinth.",
          height: 1400,
          src: "/demo/sources/vessel.jpg",
          width: 1400,
        }),
        picture({
          alt: "Folds of plain cream linen.",
          height: 1400,
          src: "/demo/sources/linen.jpg",
          width: 1400,
        }),
        picture(VASE),
        picture({
          alt: "Three amber glass bottles and a white bowl on a stone shelf.",
          height: 781,
          src: "/demo/sources/apothecary.jpg",
          width: 1400,
        }),
      ],
    },
    {
      id: "variations",
      headline: "Try a few variations.",
      body: "Keep the original prompt or change a detail, like the shape of the vase.",
      command: taskCommand("vary", "motif vary"),
      figures: [
        { caption: "Original", image: VASE },
        {
          caption: "Variation 1",
          image: {
            alt: "A rounder stoneware vase holding dried flowers, on a linen cloth by a window.",
            height: 1000,
            src: "/demo/vase/vary-1.jpg",
            width: 1000,
          },
        },
        {
          caption: "Variation 2",
          image: {
            alt: "A pale green vase holding dried grasses and honesty, on linen in front of a curtain.",
            height: 1000,
            src: "/demo/vase/vary-2.jpg",
            width: 1000,
          },
        },
      ],
    },
    {
      id: "matching-set",
      headline: "Create a series.",
      body: "Pick a theme and generate a set of images in the same style.",
      command: cliCommand("series", "motif series run"),
      figures: [
        seriesFrame(
          "01",
          "A potter's workshop with shelves of pots, a long workbench and a kiln."
        ),
        seriesFrame(
          "02",
          "Blocks of clay and a thrown pot on a wooden bench beside a wheel."
        ),
        seriesFrame(
          "03",
          "A lump of clay, a small bowl and wooden tools on a worn table."
        ),
        seriesFrame("04", "Unglazed pots crowded on a workbench by a window."),
        seriesFrame(
          "05",
          "A brick kiln with its door open in the corner of the workshop."
        ),
        seriesFrame("06", "A dark stoneware pot on a long bench by a window."),
      ],
    },
    {
      id: "no-background",
      headline: "Skip the background.",
      body: "Generate a cutout you can drop straight into a design.",
      command: taskCommand("generate", 'motif "…" --transparent'),
      figures: [
        picture({
          alt: "A sprig of eucalyptus on a transparent background.",
          height: 1024,
          src: "/demo/showcase/eucalyptus-cutout.png",
          width: 1024,
        }),
      ],
    },
    {
      id: "lettering",
      headline: "Add text to an image.",
      body: "Put the exact wording for a label or sign in your prompt.",
      command: taskCommand("generate", 'motif "a bottle label that reads…"'),
      phoneCommand: taskCommand("generate", 'motif "a label that reads…"'),
      figures: [
        picture({
          alt: "An amber bottle whose cream label reads “Motif”, beside a sprig of dried herb against a terracotta wall.",
          height: 2048,
          src: "/demo/showcase/bottle-label.jpg",
          width: 1632,
        }),
      ],
    },
    {
      id: "film",
      headline: "Animate a photo.",
      body: "Ask for the sunlight to move across the shelf while the bottles stay still.",
      command: taskCommand("animate", "motif animate"),
      figures: [
        {
          film: { play: "Play the film", src: "/demo/video/apothecary.mp4" },
          image: {
            alt: "Three amber bottles and a white bowl on a stone shelf, with sunlight falling across the wall.",
            height: 781,
            src: "/demo/video/poster.jpg",
            width: 1400,
          },
        },
      ],
    },
    {
      id: "seamless-textures",
      headline: "Make a seamless texture.",
      body: "The same travertine tile repeats four times without a visible seam.",
      command: taskCommand("tile", "motif tile"),
      link: { href: CHECKER_PATH, label: "Check your own tile" },
      figures: [
        picture({
          alt: "A tile of pale travertine, laid four times side by side with no visible join.",
          height: 1024,
          src: "/demo/showcase/travertine.jpg",
          width: 1024,
        }),
      ],
    },
  ],
};
