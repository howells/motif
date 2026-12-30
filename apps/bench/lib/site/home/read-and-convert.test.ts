import { describe, expect, it } from "vitest";

import { HOME } from "./content";
import { READ_AND_CONVERT } from "./read-and-convert";

// The chapter is read from its own module, which is typed through relative
// imports; the page's `HOME` is checked only for containing it.
describe("the Read and convert chapter", () => {
  it("is one of the homepage's chapters", () => {
    expect(HOME).toHaveProperty(
      "chapters",
      expect.arrayContaining([READ_AND_CONVERT])
    );
  });

  it("sits on the mount with the intro the Paper file gives it", () => {
    const { intro, tone } = READ_AND_CONVERT;

    expect({ intro, tone }).toStrictEqual({
      intro: "Get captions, masks, layers and 3D models from your images.",
      tone: "mount",
    });
  });

  it("shows each Task in the Paper file's order, with its words and command", () => {
    expect(
      READ_AND_CONVERT.entries.map((entry) => [
        entry.headline,
        entry.body,
        entry.command.text,
      ])
    ).toStrictEqual([
      [
        "Ask about an image.",
        "Count objects, read a label or generate alt text.",
        "motif ask",
      ],
      [
        "Select an object.",
        "Use a phrase like “the white bowl” to mask part of a photo or video.",
        "motif segment",
      ],
      [
        "Split an image into layers.",
        "Move the pot, plinth and background independently.",
        "motif layers",
      ],
      [
        "Generate depth, pose and edge maps.",
        "Use a map from a reference photo to guide the composition of a new image.",
        "motif map",
      ],
      [
        "Create a 3D material.",
        "Turn a photo of linen into a set of texture maps.",
        "motif material",
      ],
      [
        "Convert to SVG.",
        "Trace a logo or illustration as a vector that stays sharp at any size.",
        "motif vectorize",
      ],
      [
        "Build a 3D model.",
        "Generate a textured mesh from one photo. Add a rig for animation.",
        "motif mesh",
      ],
      [
        "Make a contact sheet.",
        "Compare images side by side, labelled by filename or cost.",
        "motif sheet",
      ],
    ]);
  });
});

describe("the Ask entry", () => {
  it("shows the question and Motif's answer word for word", () => {
    const ask = READ_AND_CONVERT.entries.find(
      (entry) => entry.command.text === "motif ask"
    );

    expect(ask?.exchange).toStrictEqual({
      question: {
        speaker: "You",
        text: "How many blocks of clay are there, and where are they?",
      },
      answer: {
        speaker: "Motif",
        text: "There are four blocks of clay arranged on a wooden work surface.",
      },
    });
  });

  it("asks about the clay-blocks studio photo", () => {
    const ask = READ_AND_CONVERT.entries.find(
      (entry) => entry.command.text === "motif ask"
    );

    expect(ask?.figures.map((figure) => figure.image.src)).toStrictEqual([
      "/demo/series/02.jpg",
    ]);
  });
});

describe("the chapter's pictures", () => {
  it("captions the maps, materials, SVG and 3D pictures as the Paper file does", () => {
    expect(
      READ_AND_CONVERT.entries.map((entry) =>
        entry.figures.flatMap((figure) =>
          figure.caption === undefined ? [] : [figure.caption]
        )
      )
    ).toStrictEqual([
      [],
      [],
      [],
      ["Depth", "Pose", "Edges"],
      ["Base colour", "Normal", "Roughness"],
      ["Original, zoomed in", "SVG, zoomed in"],
      ["Photo", "Rigged 3D model"],
      [],
    ]);
  });

  it("shows the studio depth map, made with motif map and kept in the app", () => {
    const depth = READ_AND_CONVERT.entries
      .flatMap((entry) => entry.figures)
      .find((figure) => figure.caption === "Depth");

    expect(depth?.image.src).toBe("/demo/depth/studio.png");
  });
});
