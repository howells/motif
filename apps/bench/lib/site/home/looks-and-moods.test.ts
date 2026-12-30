import { CREATIVE_TAXONOMY, LOOKS } from "@howells/motif-sdk";
import { describe, expect, it } from "vitest";

import { HOME } from "./content";
import {
  CAMERA_PLATES,
  LOOK_PLATES,
  LOOKS_AND_MOODS,
  MOOD_PLATES,
} from "./looks-and-moods";

const lookIds = LOOKS.map((look) => look.id);
const moodIds = CREATIVE_TAXONOMY.mood.map((mood) => mood.id);
const shotIds = CREATIVE_TAXONOMY.shot.map((shot) => shot.id);
const lensIds = CREATIVE_TAXONOMY.lens.map((lens) => lens.id);

describe("the Looks and moods chapter", () => {
  it("shows a plate for every Look Motif has, and no other", () => {
    expect(LOOK_PLATES.map((plate) => plate.look).toSorted()).toStrictEqual(
      lookIds.toSorted()
    );
  });

  it("shows a plate for every Mood Motif has, and no other", () => {
    expect(MOOD_PLATES.map((plate) => plate.mood).toSorted()).toStrictEqual(
      moodIds.toSorted()
    );
  });

  it("uses real Shot and Lens ids on every camera plate", () => {
    for (const plate of CAMERA_PLATES) {
      if ("shot" in plate) {
        expect(shotIds).toContain(plate.shot);
      } else {
        expect(lensIds).toContain(plate.lens);
      }
    }
  });

  const chapter = LOOKS_AND_MOODS;

  it("is on the page, and the masthead links to it as Looks", () => {
    expect(HOME).toHaveProperty("chapters", expect.arrayContaining([chapter]));
    expect(chapter.nav).toBe("Looks");
  });

  it("captions the plates with the board's words, in its order", () => {
    expect(
      chapter.entries.map((entry) =>
        entry.figures.map((figure) => figure.caption)
      )
    ).toStrictEqual([
      [
        "Editorial",
        "Portrait",
        "Still life",
        "Architectural",
        "Interior",
        "Object",
        "Illustration",
        "Surface",
        "Abstract",
      ],
      ["Window", "Dawn", "Raking sun", "Overcast", "Lamplit", "Nocturne"],
      ["Wide", "Overhead", "85mm", "Macro"],
    ]);
  });

  it("shows --look, --mood and --shot with values Motif accepts", () => {
    const shown = chapter.entries.map((entry) => entry.command.text);

    expect(shown).toStrictEqual([
      "--look editorial",
      "--mood lamplit",
      "--shot overhead",
    ]);

    const look = shown[0]?.split(" ")[1];
    const mood = shown[1]?.split(" ")[1];
    const shot = shown[2]?.split(" ")[1];

    expect(lookIds).toContain(look);
    expect(moodIds).toContain(mood);
    expect(shotIds).toContain(shot);
  });
});
