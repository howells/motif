/**
 * What commander does not know about a command's inputs: the bounds, defaults
 * and prose a caller needs beyond a flag's help line.
 *
 * Which inputs a command has comes from its commander options and arguments
 * (see `derive.ts`); these notes only describe an input that exists. A note
 * naming an input the command does not take fails `--describe` loudly, so a
 * schema entry cannot outlive its flag.
 */

import {
  ASPECT_RATIOS,
  CREATIVE_TAXONOMY,
  FORMAT_PRESETS,
  LOOKS,
  RESOLUTIONS,
  TIERS,
} from "@howells/motif-sdk";

import { PRESET_IDS } from "../../utils/presets";
import { imageCountBounds, taskModelIds } from "./tasks";

export type Schema = Record<string, unknown>;

/** A command's notes, keyed by the input's property name. */
export type Notes = Record<string, Schema>;

/**
 * Look and mood properties, described from their own SDK lists, so look-only
 * metadata (default aspect and model, whether a mood is accepted, whether the
 * look is experimental) never depends on probing an option's shape.
 */
function creativeNotes(options?: { withCamera?: boolean }): Notes {
  const after =
    options?.withCamera === false ? "the look" : "the look, shot and lens";

  return {
    look: {
      description: "Set the visual style, default model and aspect ratio",
      enum: LOOKS.map((look) => look.id),
      enumDescriptions: Object.fromEntries(
        LOOKS.map((look) => [
          look.id,
          {
            clause: look.clause,
            defaultAspect: look.aspect,
            ...(look.defaultLens !== undefined && {
              defaultLens: look.defaultLens,
            }),
            defaultModel: look.model,
            ...(look.defaultShot !== undefined && {
              defaultShot: look.defaultShot,
            }),
            description: look.description,
            ...(look.exclusions !== undefined && {
              exclusions: look.exclusions,
            }),
            experimental: look.experimental === true,
            label: look.label,
            photographic: look.photographic,
          },
        ])
      ),
      type: "string",
    },
    mood: {
      description: `Lighting to add after ${after}. Use null or --no-mood to clear the mood, including one saved for a series. Only photographic looks support moods`,
      enum: CREATIVE_TAXONOMY.mood.map((mood) => mood.id),
      enumDescriptions: Object.fromEntries(
        CREATIVE_TAXONOMY.mood.map((mood) => [
          mood.id,
          {
            clause: mood.clause,
            description: mood.description,
            label: mood.label,
          },
        ])
      ),
      type: ["string", "null"],
    },
  };
}

/**
 * Shot and lens properties, in photographers' terms. Taken by generate,
 * series gen and series run; refused by flat looks.
 */
function cameraNotes(scope?: "series"): Notes {
  const seriesSuffix =
    scope === "series"
      ? ". Set this on series gen or series run. Use series create to save a look and mood"
      : "";

  return {
    shot: {
      description: `Framing or camera angle, added after the look${seriesSuffix}. Only photographic looks support shots`,
      enum: CREATIVE_TAXONOMY.shot.map((shot) => shot.id),
      enumDescriptions: Object.fromEntries(
        CREATIVE_TAXONOMY.shot.map((shot) => [
          shot.id,
          {
            clause: shot.clause,
            description: shot.description,
            label: shot.label,
          },
        ])
      ),
      type: "string",
    },
    lens: {
      description: `Add a lens after the shot${seriesSuffix}. Only photographic looks support lenses`,
      enum: CREATIVE_TAXONOMY.lens.map((lens) => lens.id),
      enumDescriptions: Object.fromEntries(
        CREATIVE_TAXONOMY.lens.map((lens) => [
          lens.id,
          {
            clause: lens.clause,
            description: lens.description,
            label: lens.label,
          },
        ])
      ),
      type: "string",
    },
  };
}

/** Inputs more than one command takes, read the same way everywhere. */
export const COMMON_NOTES: Notes = {
  dryRun: { default: false, type: "boolean" },
  limit: {
    default: 10,
    description: "Number of entries to return",
    type: "integer",
  },
  offset: { default: 0, description: "Skip first N entries", type: "integer" },
  open: { default: false, type: "boolean" },
  params: {
    description:
      "Set model-specific options with an explicit model. Repeat --param key=value for each option. Values are parsed as JSON when valid and otherwise sent as strings",
    type: "object",
  },
  seed: {
    description: "Seed for repeatable results on supported models",
    type: "integer",
  },
  tier: {
    default: "balanced",
    description: "Choose a model tier based on cost, speed and quality",
    enum: TIERS,
    type: "string",
  },
};

/** The Model ids `-m` accepts for a command: its Task's, or generation's. */
export function modelNote(task: Parameters<typeof taskModelIds>[0]): Schema {
  return {
    description: "Use a specific model",
    enum: taskModelIds(task),
    type: "string",
  };
}

/** Notes for the Task verbs' own inputs. */
export const VERB_NOTES: Notes = {
  output: {
    description:
      "Output file (within the git root, or CWD outside a repo), or a directory ending in / to receive every file.",
    type: "string",
  },
};

/** Notes per command. Keys are the command's property names. */
export const COMMAND_NOTES: Record<string, Notes> = {
  generate: {
    aspect: {
      default: "1:1",
      description: "Aspect ratio of the generated image",
      enum: ASPECT_RATIOS,
      type: "string",
    },
    editImages: {
      description:
        "Local file paths for reference/edit images. Uploaded automatically.",
      items: { type: "string" },
      type: "array",
    },
    ephemeral: {
      default: false,
      description:
        "Save the files locally and skip Motif history. Send X-Fal-Store-IO: 0 and delete the inputs and outputs from fal if the response includes a request ID",
      type: "boolean",
    },
    markupImageUrl: {
      description:
        "Local path to a transparent PNG with arrows, circles or notes. Match the size of the first image in editImages. You can’t combine markup with a mask",
      type: "string",
    },
    maskImageUrl: {
      description: "Mask image URL for supported edit/inpainting models",
      type: "string",
    },
    model: {
      ...modelNote("generate"),
      description: "Specify the model to use for this image",
    },
    numImages: {
      default: 1,
      description: "Images per request. Check maxCount for the selected model",
      ...imageCountBounds("generate"),
      type: "integer",
    },
    open: {
      default: false,
      description: "Open the image in a viewer after generation",
      type: "boolean",
    },
    output: {
      description:
        "Output filename (must be within the git root, or CWD outside a repo). Auto-generated if omitted.",
      type: "string",
    },
    outputFormat: {
      description:
        "Choose jpeg, png (default), webp, gif or svg. You can also set the format with the -o file extension. The model must support the requested format",
      type: "string",
    },
    preset: {
      description:
        "Set the aspect ratio and, for some presets, the resolution. Use the preset flag in the CLI, e.g. --og",
      enum: PRESET_IDS,
      type: "string",
    },
    prompt: {
      description: "Text description of the image to generate",
      type: "string",
    },
    resolution: {
      default: "2K",
      description:
        "Pixel dimensions vary by model. Check `sizing` in `--describe tasks` or use `--dry-run` to see the requested `size`.",
      enum: RESOLUTIONS,
      type: "string",
    },
    transparent: {
      default: false,
      description:
        "Transparent background PNG. The saved PNG is checked for transparent pixels (TRANSPARENCY_MISSING otherwise).",
      type: "boolean",
    },
    ...creativeNotes(),
    ...cameraNotes(),
  },
  resume: {
    requestId: {
      description:
        "Request ID from --async, details.requestId or instance (urn:fal:request:<id>). Omit the ID to list pending requests",
      type: "string",
    },
  },
  series: {
    aspect: { default: "1:1", enum: ASPECT_RATIOS, type: "string" },
    count: {
      default: 4,
      description:
        "Number of images in the series run, each with its own scene prompt",
      maximum: 24,
      minimum: 1,
      type: "integer",
    },
    dryRun: {
      default: false,
      description:
        "Plan prompts, references, and cost without calling fal or requiring FAL_KEY.",
      type: "boolean",
    },
    model: {
      ...modelNote("generate"),
      description: "Use this model for every image in the series.",
    },
    numImages: {
      description:
        "Images per series gen request. Check maxCount for the selected model",
      ...imageCountBounds("generate"),
      type: "integer",
    },
    prompt: {
      description: "Scene prompt: the second argument of series gen.",
      type: "string",
    },
    refs: {
      description:
        "Comma-separated reference tags to include from an existing series.",
      type: "string",
    },
    resolution: { default: "2K", enum: RESOLUTIONS, type: "string" },
    series: {
      description:
        "Slug of an existing series. If you omit the slug, series run creates or reuses a series based on the theme.",
      type: "string",
    },
    stylePrompt: {
      description:
        "Style prompt for every image in a saved series or a single run.",
      type: "string",
    },
    theme: {
      description: 'Theme for the series, e.g. "brutalist architecture".',
      type: "string",
    },
    ...creativeNotes(),
    ...cameraNotes("series"),
  },
  sheet: {
    cols: {
      description: "Columns (default: roughly square, ceil(sqrt(count)))",
      maximum: 20,
      minimum: 1,
      type: "integer",
    },
    files: {
      description:
        "Image paths to include (png, jpg, webp). Pass these or --last, not both.",
      items: { type: "string" },
      type: "array",
    },
    last: {
      description:
        "Use the newest n history images still on disk, oldest first",
      maximum: 100,
      minimum: 1,
      type: "integer",
    },
    open: {
      default: false,
      description: "Open the sheet in a viewer",
      type: "boolean",
    },
    output: {
      description:
        "Output file (.png, .jpg or .webp), within the git root (or CWD outside a repo). Default: sheet-<timestamp>.png",
      type: "string",
    },
  },
  vary: {
    imagePath: {
      description: "Image to vary. Falls back to the last generation.",
      type: "string",
    },
    model: { enum: taskModelIds("vary"), type: "string" },
    numImages: { default: 1, ...imageCountBounds("vary"), type: "integer" },
    prompt: {
      description:
        "What the variations should be (default: the source generation's prompt)",
      type: "string",
    },
    ...creativeNotes({ withCamera: false }),
  },
};

/** The property names generate's flags go by: its stdin JSON field names. */
export const GENERATE_KEYS: Record<string, string> = {
  edit: "editImages",
  markup: "markupImageUrl",
  mask: "maskImageUrl",
  ...Object.fromEntries(
    Object.keys(FORMAT_PRESETS).map((id) => [id, "preset"])
  ),
};

/** The property names every command's flags and arguments go by. */
export const COMMON_KEYS: Record<string, string> = {
  image: "imagePath",
  num: "numImages",
  param: "params",
  slug: "series",
  style: "stylePrompt",
};

/** Inputs every command takes as global flags, not as part of its own input. */
export const GLOBAL_INPUTS = new Set(["fields", "format"]);

/**
 * The flags on generate that answer instead of generating. They are the
 * commands `describe`, `history` and `last`, not inputs to an image.
 */
export const ANSWER_FLAGS = ["describe", "history", "last", "limit", "offset"];

/** The property name each of a command's flags and arguments goes by. */
export function propertyKeys(command: string): Record<string, string> {
  return { ...COMMON_KEYS, ...(command === "generate" ? GENERATE_KEYS : {}) };
}
