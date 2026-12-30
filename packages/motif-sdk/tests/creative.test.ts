import { describe, expect, it } from "vitest";

import {
  ASPECT_RATIOS,
  CREATIVE_FIELDS,
  CREATIVE_TAXONOMY,
  enrichPrompt,
  getLook,
  LOOKS,
  validateCreativeDirection,
} from "../src/index";
import type { CreativeField } from "../src/index";
import { GENERATION_MODELS } from "../src/models";

/** The clause the taxonomy holds for an option id. */
function clauseOf(field: CreativeField, id: string): string {
  const option = CREATIVE_TAXONOMY[field].find((entry) => entry.id === id);

  if (option === undefined) {
    throw new Error(`no ${field} option ${id}`);
  }

  return option.clause;
}

const INTERIOR_CLAUSE = clauseOf("look", "interior");
const OVERCAST_CLAUSE = clauseOf("mood", "overcast");

/** Upper-case the first letter, as the sentence join does. */
function capitalise(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** A flat look paired with a mood, which the SDK must refuse. */
function flatWithMood() {
  return enrichPrompt({
    creative: { look: "surface", mood: "lamplit" },
    prompt: "oak veneer",
  });
}

describe(enrichPrompt, () => {
  it("returns the sanitized base prompt unchanged without creative direction", () => {
    const result = enrichPrompt({
      prompt: "  studio portrait\r\n",
    });

    expect(result).toStrictEqual({
      basePrompt: "studio portrait",
      creative: {
        clauses: [],
        selected: {},
      },
      prompt: "studio portrait",
    });
  });

  it("joins the base prompt, look, look defaults, mood and exclusions in order", () => {
    const interior = getLook("interior");

    const result = enrichPrompt({
      creative: {
        mood: "overcast",
        look: "interior",
      },
      prompt: "a green kitchen",
    });

    expect(result).toStrictEqual({
      basePrompt: "a green kitchen",
      creative: {
        clauses: [
          INTERIOR_CLAUSE,
          interior?.defaultShot,
          interior?.defaultLens,
          OVERCAST_CLAUSE,
          interior?.exclusions,
        ],
        selected: {
          look: "interior",
          mood: "overcast",
        },
      },
      prompt: `A green kitchen. ${INTERIOR_CLAUSE}. ${capitalise(interior?.defaultShot ?? "")}. ${capitalise(interior?.defaultLens ?? "")}. ${capitalise(OVERCAST_CLAUSE)}. ${interior?.exclusions}.`,
    });
  });

  it("does not double a period the base prompt already ends with", () => {
    const result = enrichPrompt({
      creative: { mood: "dawn" },
      prompt: "a quiet hallway.",
    });

    expect(result.prompt).toBe(
      `A quiet hallway. ${capitalise(clauseOf("mood", "dawn"))}.`
    );
  });

  it("throws a structured error for unknown creative option ids", () => {
    expect(() =>
      enrichPrompt({
        creative: {
          look: "cinematic",
        },
        prompt: "studio portrait",
      })
    ).toThrow(
      expect.objectContaining({
        availableIds: CREATIVE_TAXONOMY.look.map((option) => option.id),
        code: "INVALID_OPTION",
        field: "look",
        value: "cinematic",
      })
    );
  });

  it("refuses a shot, lens or mood on a flat look with a structured look error", () => {
    const photographicLooks = LOOKS.filter((look) => look.photographic).map(
      (look) => look.id
    );

    expect(flatWithMood).toThrow(
      expect.objectContaining({
        availableIds: photographicLooks,
        code: "INVALID_OPTION",
        field: "look",
        incompatibleFields: ["mood"],
        value: "surface",
      })
    );
    expect(() =>
      validateCreativeDirection({ look: "object", mood: "window" })
    ).toThrow(
      expect.objectContaining({
        field: "look",
        incompatibleFields: ["mood"],
        value: "object",
      })
    );
    expect(() =>
      validateCreativeDirection({
        look: "surface",
        mood: "lamplit",
        shot: "wide",
      })
    ).toThrow(
      expect.objectContaining({
        availableIds: photographicLooks,
        code: "INVALID_OPTION",
        field: "look",
        incompatibleFields: ["shot", "mood"],
        value: "surface",
      })
    );
    expect(() =>
      validateCreativeDirection({ lens: "85mm", look: "illustration" })
    ).toThrow(
      expect.objectContaining({
        availableIds: photographicLooks,
        code: "INVALID_OPTION",
        field: "look",
        incompatibleFields: ["lens"],
        value: "illustration",
      })
    );
  });

  it("replaces a look's default framing and lens when shot or lens are set", () => {
    const interior = enrichPrompt({
      creative: {
        lens: "24mm",
        look: "interior",
        shot: "overhead",
      },
      prompt: "a green kitchen",
    });

    expect(interior.prompt).not.toContain("eye level");
    expect(interior.prompt).not.toContain("35mm");
    expect(interior.prompt).toContain("Overhead");
    expect(interior.prompt).toContain("24mm");

    const portraitDefault = enrichPrompt({
      creative: { look: "portrait" },
      prompt: "a ceramicist",
    });

    expect(portraitDefault.prompt).toContain("Framed waist-up. No text.");

    const portraitWide = enrichPrompt({
      creative: { look: "portrait", shot: "wide" },
      prompt: "a ceramicist",
    });

    expect(portraitWide.prompt).not.toContain("waist-up");
    expect(portraitWide.prompt).toMatch(/No text\.$/);

    const editorial24 = enrichPrompt({
      creative: { lens: "24mm", look: "editorial" },
      prompt: "a studio",
    });

    expect(editorial24.prompt).not.toContain("shallow depth of field");
  });

  it("never emits two camera framing or lens instructions for any photographic combination", () => {
    const photographic = LOOKS.filter((look) => look.photographic);

    for (const look of photographic) {
      for (const shot of CREATIVE_TAXONOMY.shot) {
        for (const lens of CREATIVE_TAXONOMY.lens) {
          const { prompt } = enrichPrompt({
            creative: { lens: lens.id, look: look.id, shot: shot.id },
            prompt: "a room",
          });

          const focalLengths = prompt.match(/\b\d+mm\b/g) ?? [];

          expect(focalLengths.length).toBeLessThanOrEqual(1);
          expect(prompt.toLowerCase()).not.toContain("eye level");
          expect(prompt.toLowerCase()).not.toContain("waist-up");
          expect(prompt.toLowerCase()).not.toContain("editorial distance");

          if (lens.id === "24mm") {
            expect(prompt.toLowerCase()).not.toContain(
              "shallow depth of field"
            );
          }
        }
      }
    }
  });

  it("accepts a mood on a look that takes one, and a mood on its own", () => {
    expect(
      enrichPrompt({
        creative: { look: "editorial", mood: "lamplit" },
        prompt: "a reading chair",
      }).creative.selected
    ).toStrictEqual({ look: "editorial", mood: "lamplit" });
    expect(
      validateCreativeDirection({ mood: "nocturne" }).selected
    ).toStrictEqual({
      mood: "nocturne",
    });
  });

  it("appends look, shot, lens, mood and exclusions in that order", () => {
    const interior = getLook("interior");

    expect(
      enrichPrompt({
        creative: {
          lens: "85mm",
          look: "interior",
          mood: "overcast",
          shot: "low-angle",
        },
        prompt: "a green kitchen",
      }).prompt
    ).toBe(
      `A green kitchen. ${INTERIOR_CLAUSE}. ${capitalise(clauseOf("shot", "low-angle"))}. ${capitalise(clauseOf("lens", "85mm"))}. ${capitalise(OVERCAST_CLAUSE)}. ${interior?.exclusions}.`
    );
  });

  it("enriches every creative option id", () => {
    for (const field of CREATIVE_FIELDS) {
      for (const option of CREATIVE_TAXONOMY[field]) {
        const result = enrichPrompt({
          creative: { [field]: option.id },
          prompt: "a room",
        });

        expect(result.creative.selected).toStrictEqual({ [field]: option.id });

        const expected = [
          "a room",
          option.clause,
          ...("defaultShot" in option && option.defaultShot !== undefined
            ? [option.defaultShot]
            : []),
          ...("defaultLens" in option && option.defaultLens !== undefined
            ? [option.defaultLens]
            : []),
          ...("exclusions" in option && option.exclusions !== undefined
            ? [option.exclusions]
            : []),
        ]
          .map((part) => capitalise(part))
          .join(". ");

        expect(result.prompt).toBe(`${expected}.`);
      }
    }
  });
});

describe("house looks", () => {
  it("gives every look and mood a unique id", () => {
    for (const field of CREATIVE_FIELDS) {
      const ids = CREATIVE_TAXONOMY[field].map((option) => option.id);

      expect(new Set(ids).size).toBe(ids.length);
    }
  });

  it("defaults every look to a real generation model and aspect ratio", () => {
    for (const look of LOOKS) {
      expect(GENERATION_MODELS).toContain(look.model);
      expect(ASPECT_RATIOS).toContain(look.aspect);
    }
  });

  it("looks up a look by id", () => {
    expect(getLook("abstract")?.id).toBe("abstract");
    expect(getLook("not-a-look")).toBeUndefined();
  });
});
