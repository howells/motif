/**
 * One verb per Task. Each definition says which positionals the verb reads,
 * which mode flags it offers, and which extra flags become TaskInput fields;
 * `registerTaskVerb` in `register-verb.ts` turns a definition into a
 * commander command over the `runTask` kernel.
 */

import { existsSync } from "node:fs";

import {
  ASPECT_RATIOS,
  CREATIVE_TAXONOMY,
  RESOLUTIONS,
} from "@howells/motif-sdk";
import type {
  AspectRatio,
  Resolution,
  TaskInput,
  TaskOutput,
} from "@howells/motif-sdk";
import { InvalidArgumentError, Option } from "commander";

import { handleError, validateOption } from "../../utils/errors";
import {
  parseIntegerOption,
  parseNumberOption,
  validateEnumOption,
} from "../../utils/input";
import { imageSource, REMOTE_URL_REGEX } from "../../utils/motif-client";
import type { OutputFormat } from "../../utils/output";
import { addPresetOptions, findPreset } from "../../utils/presets";
import { hasText } from "../../utils/text";
import { parseBoxes, parseMargin, parseSizes } from "./pixel-options";
import { exclusiveFlag } from "./shared";
import type { VerbOptions } from "./shared";
import { always, invalid, never, stringOption } from "./verb-kit";
import type { VerbDefinition } from "./verb-kit";

async function maskInput(
  options: VerbOptions,
  format: OutputFormat
): Promise<TaskInput> {
  const mask = stringOption(options, "mask");

  if (mask === undefined) {
    return {};
  }

  try {
    return { mask: await imageSource(mask) };
  } catch (error) {
    handleError(error, "INVALID_IMAGE_PATH", format);
  }
}

/**
 * The format presets reframe takes. The SDK table also has reel, feed,
 * wallpaper and ultra; those restate story, portrait and wide, so reframe
 * keeps its original seven.
 */
const REFRAME_PRESETS = [
  "cover",
  "landscape",
  "og",
  "portrait",
  "square",
  "story",
  "wide",
] as const;

const OUTPUT_FORMATS = ["jpeg", "png", "webp"] as const;

/** Reframe's target: a preset or `-a`, one or the other. */
function reframeTarget(
  options: VerbOptions,
  format: OutputFormat
): { aspect?: AspectRatio; resolution?: Resolution } {
  const preset = exclusiveFlag(options, REFRAME_PRESETS, "reframe", format);
  const aspect = stringOption(options, "aspect");

  if (preset !== undefined && aspect !== undefined) {
    invalid(
      `motif reframe takes a preset or -a, not both; got --${preset} -a ${aspect}`,
      format
    );
  }

  if (preset !== undefined) {
    const target = findPreset(preset);

    if (target === undefined) {
      invalid(`No format preset named ${preset}`, format);
    }

    return {
      aspect: target.aspect,
      ...(target.resolution !== undefined && { resolution: target.resolution }),
    };
  }

  if (aspect === undefined) {
    return {};
  }

  return {
    aspect: validateOption(format, () =>
      validateEnumOption(aspect, ASPECT_RATIOS, "aspect")
    ),
  };
}

function askData(output: TaskOutput): Record<string, unknown> {
  const { data } = output;

  return typeof data.output === "string"
    ? { answer: data.output, ...data }
    : data;
}

/**
 * The answer alone, so it can be read or piped. Modes that locate things
 * rather than answer fall back to what they found, since printing nothing
 * would read as a failure.
 */
function renderAnswer(output: TaskOutput): string | undefined {
  const { data } = output;

  if (typeof data.output === "string" && data.output.trim() !== "") {
    return data.output.trim();
  }

  const located = data.objects ?? data.points;

  return JSON.stringify(located ?? data, null, 2);
}

const MOOD_IDS = CREATIVE_TAXONOMY.mood.map((option) => option.id);

/** `--mood <id>`; commander has already checked it against the mood ids. */
function moodInput(options: VerbOptions): TaskInput {
  const mood = stringOption(options, "mood");

  return mood === undefined ? {} : { mood };
}

/** A commander parser that keeps every value of a repeated flag. */
function collect(value: string, previous: readonly string[] = []): string[] {
  return [...previous, value];
}

/** The values `collect` gathered for a repeated flag. */
function listOption(
  options: VerbOptions,
  key: string
): readonly string[] | undefined {
  const value = options[key];

  return Array.isArray(value) ? value.map(String) : undefined;
}

/** A commander parser that refuses a flag given twice. */
function once(flag: string): (value: string, previous?: string) => string {
  return (value, previous) => {
    if (previous !== undefined) {
      throw new InvalidArgumentError(`--${flag} takes one image, not several.`);
    }

    return value;
  };
}

/** A required image flag, sent as the Task's one Reference. */
async function referenceInput(
  options: VerbOptions,
  format: OutputFormat,
  reference: { flag: string; label: string; missing: string }
): Promise<TaskInput> {
  const path = stringOption(options, reference.flag);

  if (path === undefined) {
    invalid(reference.missing, format);
  }

  if (!REMOTE_URL_REGEX.test(path) && !existsSync(path)) {
    handleError(
      new Error(`${reference.label} not found: ${path}`),
      "INVALID_IMAGE_PATH",
      format
    );
  }

  try {
    return { references: [await imageSource(path)] };
  } catch (error) {
    handleError(error, "INVALID_IMAGE_PATH", format);
  }
}

/** `--like <path>`, the style restyle copies. */
async function likeInput(
  options: VerbOptions,
  format: OutputFormat
): Promise<TaskInput> {
  return await referenceInput(options, format, {
    flag: "like",
    label: "Style reference",
    missing:
      "motif restyle needs a style reference: motif restyle [image] --like <image>",
  });
}

/** `--garment <path>`, what try-on dresses the person in. */
async function garmentInput(
  options: VerbOptions,
  format: OutputFormat
): Promise<TaskInput> {
  return await referenceInput(options, format, {
    flag: "garment",
    label: "Garment",
    missing:
      "motif try-on needs a garment: motif try-on [image] --garment <image>",
  });
}

export const TASK_VERBS: readonly VerbDefinition[] = [
  {
    command: "animate",
    extension: ".mp4",
    input: (options, format) => ({
      ...(hasText(stringOption(options, "duration")) && {
        duration: validateOption(format, () =>
          parseIntegerOption(
            stringOption(options, "duration") ?? "",
            "duration",
            {
              min: 1,
            }
          )
        ),
      }),
      ...(hasText(stringOption(options, "negative")) && {
        negativePrompt: stringOption(options, "negative"),
      }),
    }),
    modes: [],
    options: (command) =>
      command
        .option("--duration <s>", "Clip length in seconds")
        .option("--negative <text>", "What the motion should avoid"),
    promptFirst: always,
    sourceKind: "image",
    task: "animate",
    usage: "<prompt> [image]",
    verb: "Animating",
  },
  {
    command: "ask",
    data: askData,
    modes: [
      { description: "Caption the image", mode: "caption" },
      {
        description: "Find the bounding box of each matching object",
        mode: "detect",
        value: "thing",
        valueIsPrompt: true,
      },
      {
        description: "Mark a point on each matching object",
        mode: "point",
        value: "thing",
        valueIsPrompt: true,
      },
      { description: "Transcribe the text in the image", mode: "read" },
      { description: "Check whether the image is safe for work", mode: "safe" },
    ],
    promptFirst: (mode) => mode === undefined,
    quiet: true,
    render: renderAnswer,
    sourceKind: "image",
    task: "ask",
    usage: "[question] [image]",
    verb: "Asking",
    writesFiles: never,
  },
  {
    command: "cutout",
    input: (options, format) => {
      const outputFormat = stringOption(options, "outputFormat");

      return outputFormat === undefined
        ? {}
        : {
            outputFormat: validateOption(format, () =>
              validateEnumOption(outputFormat, OUTPUT_FORMATS, "output format")
            ),
          };
    },
    modes: [],
    options: (command) =>
      command.option(
        "--output-format <format>",
        "jpeg, png or webp (default: png)"
      ),
    promptFirst: never,
    sourceKind: "image-or-video",
    task: "cutout",
    usage: "[image-or-video]",
    verb: "Cutting out",
  },
  {
    command: "erase",
    input: async (options, format, mode) => {
      if (mode === "with" && stringOption(options, "mask") === undefined) {
        invalid(
          "motif erase --with fills a masked region: pass --mask <path>",
          format
        );
      }

      const boxes = stringOption(options, "boxes");

      return {
        ...(await maskInput(options, format)),
        ...(boxes !== undefined && {
          boxes: validateOption(format, () => parseBoxes(boxes)),
        }),
      };
    },
    modes: [
      {
        description: "Erase the areas inside the boxes. Use pixel coordinates",
        mode: "boxes",
        value: "x,y,w,h;...",
      },
      { description: "Remove all rendered text", mode: "text" },
      {
        description: "Describe what should replace the masked area",
        mode: "with",
        value: "fill",
        valueIsPrompt: true,
      },
    ],
    options: (command) =>
      command.option("--mask <path>", "Mask image: white marks what to remove"),
    promptFirst: (mode, options) =>
      mode === undefined && stringOption(options, "mask") === undefined,
    sourceKind: "image",
    task: "erase",
    usage: "[what] [image]",
    verb: "Erasing",
  },
  {
    command: "layers",
    input: (options, format) => {
      const layers = listOption(options, "layer");
      const prompt = stringOption(options, "prompt");
      const resolution = stringOption(options, "resolution");

      return {
        ...(layers !== undefined && { layers }),
        ...(prompt !== undefined && { prompt }),
        ...(resolution !== undefined && {
          resolution: validateOption(format, () =>
            validateEnumOption(resolution, RESOLUTIONS, "resolution")
          ),
        }),
      };
    },
    modes: [
      { description: "Separate the text from the artwork", mode: "text" },
    ],
    options: (command) =>
      command
        .option(
          "--layer <text>",
          "Describe 3 to 6 layers, starting with the background. Repeat --layer for each",
          collect
        )
        .option("--prompt <text>", "Describe the layers to separate")
        .option(
          "-r, --resolution <res>",
          `Output resolution tier (${RESOLUTIONS.join(", ")})`
        ),
    promptFirst: never,
    sourceKind: "image",
    task: "layers",
    usage: "[image]",
    verb: "Splitting into layers",
    writesDirectory: (mode) => mode === undefined,
  },
  {
    command: "map",
    modes: [
      { description: "A soft edge map", mode: "edges" },
      { description: "A line-art map", mode: "lineart" },
      { description: "Straight line segments", mode: "lines" },
      { description: "Estimate depth in metric units", mode: "metric" },
      { description: "A surface normal map", mode: "normals" },
      { description: "Body, hand and face pose skeletons", mode: "pose" },
      { description: "A scribble-style map", mode: "scribble" },
      { description: "A segmentation map", mode: "segments" },
    ],
    promptFirst: never,
    sourceKind: "image",
    task: "map",
    usage: "[image]",
    verb: "Mapping",
  },
  {
    command: "material",
    modes: [
      {
        description: "Describe the area to use for a tiling material",
        mode: "extract",
        value: "region",
        valueIsPrompt: true,
      },
    ],
    promptFirst: never,
    sourceKind: "image",
    task: "material",
    usage: "[image]",
    verb: "Making material maps",
  },
  {
    command: "mesh",
    extension: ".glb",
    input: (options) => (options.rig === true ? { rig: true } : {}),
    modes: [
      { description: "Reconstruct a human body", mode: "body" },
      {
        description: "Build a mesh for each object matching the description",
        mode: "objects",
        value: "object",
        valueIsPrompt: true,
      },
    ],
    options: (command) =>
      command.option("--rig", "Rig the mesh with a skeleton for animation"),
    promptFirst: never,
    sourceKind: "image",
    task: "mesh",
    usage: "[image]",
    usageFlags: "[--rig]",
    verb: "Making a mesh",
  },
  {
    command: "reframe",
    input: (options, format, mode) => {
      const margin = stringOption(options, "margin");
      const sizes = stringOption(options, "sizes");

      return {
        ...(mode === undefined ? reframeTarget(options, format) : {}),
        ...(margin !== undefined && {
          margin: validateOption(format, () => parseMargin(margin)),
        }),
        ...(sizes !== undefined && {
          sizes: validateOption(format, () => parseSizes(sizes)),
        }),
      };
    },
    modes: [
      {
        description: "Extend by pixels: one number, or top,right,bottom,left",
        mode: "margin",
        value: "px",
      },
      {
        description: "Several target sizes at once, e.g. 1080x1920,1200x630",
        mode: "sizes",
        value: "WxH,...",
      },
    ],
    options: (command) =>
      addPresetOptions(
        command.option(
          "-a, --aspect <ratio>",
          `Target ratio (${ASPECT_RATIOS.join(", ")})`
        ),
        REFRAME_PRESETS
      ),
    promptFirst: never,
    sourceKind: "image",
    task: "reframe",
    usage: "[image]",
    usageFlags: "--og",
    verb: "Reframing",
  },
  {
    command: "relight",
    input: async (options, format, mode) => {
      if (mode !== undefined && stringOption(options, "mood") !== undefined) {
        invalid(`motif relight --${mode} takes no --mood`, format);
      }

      return {
        ...(await maskInput(options, format)),
        ...moodInput(options),
      };
    },
    modes: [
      { description: "Restore natural, even lighting", mode: "even" },
      { description: "Strip baked-in light and shadow", mode: "flat" },
    ],
    options: (command) =>
      command
        .addOption(
          new Option("--mood <id>", "Choose a lighting mood").choices(MOOD_IDS)
        )
        .option("--mask <path>", "Mask image: white marks what to relight"),
    promptFirst: (mode) => mode === undefined,
    promptFlag: { key: "mood", usage: "--mood <id>" },
    sourceKind: "image",
    task: "relight",
    usage: "[image] [light]",
    verb: "Relighting",
  },
  {
    command: "restore",
    modes: [
      { description: "Colourise a black-and-white photograph", mode: "colour" },
      { description: "Brighten a dark or underexposed photo", mode: "dark" },
      { description: "Remove noise", mode: "noise" },
      { description: "Repair scratches, tears and damage", mode: "scratches" },
      { description: "Sharpen a soft or blurred image", mode: "softness" },
      { description: "Fix exposure, white balance and colour", mode: "tone" },
    ],
    promptFirst: never,
    sourceKind: "image",
    task: "restore",
    usage: "[image]",
    verb: "Restoring",
  },
  {
    command: "restyle",
    input: likeInput,
    modes: [],
    referenceFlag: "like",
    options: (command) =>
      command.option(
        "--like <image>",
        "Style reference image to match",
        once("like")
      ),
    promptFirst: never,
    sourceKind: "image",
    task: "restyle",
    usage: "[image]",
    usageFlags: "--like <image>",
    verb: "Restyling",
  },
  {
    command: "segment",
    modes: [
      { description: "Segment every region without a prompt", mode: "auto" },
      { description: "Return run-length encoded masks", mode: "rle" },
    ],
    promptFirst: (mode) => mode === undefined || mode === "rle",
    sourceKind: "image-or-video",
    task: "segment",
    usage: "[what] [image-or-video]",
    verb: "Segmenting",
    writesFiles: (mode) => mode !== "rle",
  },
  {
    command: "tile",
    modes: [
      {
        description: "Upscale a tiling texture and keep it seamless",
        mode: "upscale",
      },
    ],
    promptFirst: (mode) => mode === undefined,
    sourceKind: "image",
    sourceOptional: (mode) => mode === undefined,
    task: "tile",
    usage: "[prompt] [image]",
    verb: "Tiling",
  },
  {
    command: "upscale",
    input: (options, format) => {
      const scale = stringOption(options, "scale");

      return {
        ...(scale !== undefined && {
          scale: validateOption(format, () =>
            parseNumberOption(scale, "scale", { min: 1 })
          ),
        }),
        ...(options.transparent === true && { transparent: true }),
      };
    },
    modes: [
      {
        description: "Add new details while enlarging the image",
        mode: "creative",
      },
      {
        description: "Generate realistic detail while enlarging the image",
        mode: "generative",
      },
    ],
    options: (command) =>
      command
        .option("--scale <n>", "Upscale factor")
        .option("--transparent", "Keep the alpha channel"),
    promptFirst: never,
    sourceKind: "image-or-video",
    task: "upscale",
    usage: "[image-or-video]",
    verb: "Upscaling",
  },
  {
    command: "try-on",
    input: garmentInput,
    modes: [],
    referenceFlag: "garment",
    options: (command) =>
      command.option(
        "--garment <image>",
        "Photo of the garment to try on",
        once("garment")
      ),
    promptFirst: never,
    sourceKind: "image",
    task: "try-on",
    usage: "[image]",
    usageFlags: "--garment <image>",
    verb: "Dressing",
  },
  {
    command: "vectorize",
    extension: ".svg",
    modes: [],
    promptFirst: never,
    sourceKind: "image",
    task: "vectorize",
    usage: "[image]",
    verb: "Vectorizing",
  },
];
