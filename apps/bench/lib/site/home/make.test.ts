import { existsSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { HOME } from "./content";
import { MAKE } from "./make";

// The Create chapter, checked against the Paper file's words (desktop
// sections 03 to 05, phone 04 to 06), copied by hand from the artboards, so
// a change on either side shows up here.

describe("the Create chapter", () => {
  it("comes first, with its title, intro and masthead link", () => {
    // The homepage's own types are out of reach from here; reading it as
    // plain data is enough to find the chapter's place.
    const home: unknown = HOME;

    expect(home).toHaveProperty(["chapters", 0], MAKE);

    const { intro, nav, title, tone } = MAKE;

    expect({ intro, nav, title, tone }).toStrictEqual({
      intro: "Start with a prompt and add reference photos if you like.",
      nav: "Examples",
      title: "Create",
      tone: "ground",
    });
  });

  it("runs its entries in the artboards' order", () => {
    expect(MAKE.entries.map((entry) => entry.headline)).toStrictEqual([
      "Generate an image.",
      "Combine a few photos.",
      "Try a few variations.",
      "Create a series.",
      "Skip the background.",
      "Add text to an image.",
      "Animate a photo.",
      "Make a seamless texture.",
    ]);
  });

  it("uses shorter commands for the two longer examples on phones", () => {
    const phone = MAKE.entries.flatMap(({ id, phoneCommand }) =>
      phoneCommand === undefined ? [] : [{ command: phoneCommand.text, id }]
    );

    expect(phone).toStrictEqual([
      {
        command: 'motif "…" -e cup.jpg -e vase.jpg …',
        id: "from-your-photos",
      },
      {
        command: 'motif "a label that reads…"',
        id: "lettering",
      },
    ]);
  });

  it("plays a film that exists for the film entry", () => {
    const film = MAKE.entries.find((entry) => entry.id === "film")?.figures[0]
      ?.film;

    expect(film?.play).toBe("Play the film");

    const file = path.resolve(
      import.meta.dirname,
      "../../../public",
      `.${film?.src ?? ""}`
    );

    expect(film?.src.endsWith(".mp4")).toBe(true);
    expect(existsSync(file)).toBe(true);
  });

  it("prints each entry's command as the desktop board does", () => {
    expect(MAKE.entries.map((entry) => entry.command.text)).toStrictEqual([
      'motif "…"',
      'motif "…" -e cup.jpg -e linen.jpg -e vase.jpg -e bottle.jpg',
      "motif vary",
      "motif series run",
      'motif "…" --transparent',
      'motif "a bottle label that reads…"',
      "motif animate",
      "motif tile",
    ]);
  });

  it("captions only the variations, under each picture", () => {
    const captions = MAKE.entries.flatMap((entry) =>
      entry.figures.flatMap((figure) =>
        figure.caption === undefined ? [] : [`${entry.id}: ${figure.caption}`]
      )
    );

    expect(captions).toStrictEqual([
      "variations: Original",
      "variations: Variation 1",
      "variations: Variation 2",
    ]);
  });
});
