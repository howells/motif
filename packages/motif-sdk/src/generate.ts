import {
  boundedImageSize,
  CONCRETE_ASPECTS,
  DEFAULT_GENERATION_RESOLUTION,
  ImageSizeBoundsError,
  RESOLUTION_LONG_EDGE,
} from "./aspects";
import { DEFAULT_OUTPUT_FORMAT, outputFormatsOf } from "./capabilities";
import { enrichPrompt } from "./creative";
import { validateGenerateOptions } from "./generate-validation";
import { MODELS } from "./models";
import type {
  AspectRatio,
  CustomImageSize,
  GenerateOptions,
  ImageSize,
  ModelConfig,
  Resolution,
  SizeMode,
} from "./types";

export const FAL_IMAGE_SIZE_PRESETS = [
  "auto",
  "square_hd",
  "square",
  "portrait_4_3",
  "portrait_16_9",
  "landscape_4_3",
  "landscape_16_9",
];

function normalizeImageSize(
  imageSize: ImageSize | undefined
): ImageSize | undefined {
  if (typeof imageSize !== "string") {
    return imageSize;
  }

  if (FAL_IMAGE_SIZE_PRESETS.includes(imageSize)) {
    return imageSize;
  }

  const match = /^(\d+)x(\d+)$/.exec(imageSize);

  if (match) {
    const width = Number(match[1]);
    const height = Number(match[2]);

    return { height, width };
  }

  throw new Error(
    `fal image_size must be one of ${FAL_IMAGE_SIZE_PRESETS.join(", ")} or WIDTHxHEIGHT`
  );
}

/**
 * The exact `image_size` for an aspect at the requested resolution, or `auto`
 * for `auto`. Out of the Model's limits it throws rather than rounding to
 * another ratio.
 */
function falImageSizeFor(
  config: ModelConfig,
  aspect: AspectRatio,
  resolution: Resolution
): CustomImageSize | "auto" {
  const bounds = config.customImageSize ?? {};

  const size = boundedImageSize(
    aspect,
    RESOLUTION_LONG_EDGE[resolution],
    bounds
  );

  if (size === undefined) {
    throw new ImageSizeBoundsError(config.name, aspect, bounds);
  }

  return size ?? "auto";
}

/**
 * The ratio an edit with none asked for takes from its source, where the
 * Model cannot send `auto`: the nearest ratio it can make, so the result keeps
 * the source's shape rather than becoming a square. Undefined when the Model
 * sizes an edit from its source itself.
 */
export function aspectFromSource(
  config: ModelConfig,
  source: CustomImageSize
): AspectRatio | undefined {
  if (
    config.autoEditSize !== undefined ||
    config.supportedAspects?.includes("auto") === true
  ) {
    return undefined;
  }

  const ratio = Math.log(source.width / source.height);

  const distance = (aspect: AspectRatio): number => {
    const [width, height] = aspect.split(":").map(Number);

    return Math.abs(Math.log((width ?? 1) / (height ?? 1)) - ratio);
  };

  return CONCRETE_ASPECTS.filter(
    (aspect) => config.supportedAspects?.includes(aspect) ?? true
  ).toSorted((a, b) => distance(a) - distance(b))[0];
}

function setDimensions(
  body: Record<string, unknown>,
  options: GenerateOptions,
  config: ModelConfig,
  sizeMode: SizeMode,
  hasEditImages: boolean
): void {
  const { aspect = "1:1", resolution = DEFAULT_GENERATION_RESOLUTION } =
    options;

  const explicitAspect = options.aspect !== undefined;
  const normalizedImageSize = normalizeImageSize(options.imageSize);

  switch (sizeMode) {
    case "image_size_enum": {
      const fromSource =
        config.autoEditSize !== undefined && hasEditImages && !explicitAspect;

      const size =
        normalizedImageSize ??
        (fromSource
          ? config.autoEditSize
          : falImageSizeFor(config, aspect, resolution));

      if (size !== null) {
        body.image_size = size;
      }

      break;
    }

    case "aspect_ratio": {
      if (config.supportsAspect) {
        // An edit with no aspect follows its source where the Model can say so.
        body.aspect_ratio =
          hasEditImages &&
          !explicitAspect &&
          (config.supportedAspects === undefined ||
            config.supportedAspects.includes("auto"))
            ? "auto"
            : aspect;
      }

      if (config.supportsResolution) {
        body.resolution = resolution;
      }

      break;
    }

    case "none": {
      break;
    }
  }
}

function setOutput(
  body: Record<string, unknown>,
  options: GenerateOptions,
  config: ModelConfig,
  hasEditImages: boolean
): void {
  const { background, outputFormat, quality, seed, syncMode, transparent } =
    options;

  if (config.supportsQuality === true) {
    body.quality = quality ?? "high";
  }

  if (config.supportsBackground === true && background) {
    body.background = background;
  }

  if (config.supportsBackground === true && transparent === true) {
    body.background = "transparent";
  }

  if (syncMode !== undefined && config.supportsSyncMode === true) {
    body.sync_mode = syncMode;
  }

  if (seed !== undefined && config.supportsSeed === true) {
    body.seed = seed;
  }

  // No format asked for is a PNG (the one default, transparent or not), sent
  // only where the endpoint takes a format and can make a PNG.
  const format = outputFormat ?? DEFAULT_OUTPUT_FORMAT;

  if (
    config.supportsOutputFormat === true &&
    (outputFormat !== undefined ||
      outputFormatsOf(config, hasEditImages).includes(format))
  ) {
    const formats = outputFormatsOf(config, hasEditImages);

    if (!formats.includes(format)) {
      throw new Error(
        `${config.name} ${hasEditImages ? "edits support" : "supports"} output formats: ${formats.join(", ")}`
      );
    }

    body.output_format = format;
  }
}

function setGenerationControls(
  body: Record<string, unknown>,
  options: GenerateOptions,
  config: ModelConfig
): void {
  const {
    enableWebSearch,
    limitGenerations,
    numImages = 1,
    safetyTolerance,
    thinkingLevel,
  } = options;

  if (config.supportsSafetyTolerance === true) {
    if (safetyTolerance !== undefined && safetyTolerance !== "") {
      body.safety_tolerance = safetyTolerance;
    }
  }

  if (config.supportsWebSearch === true) {
    if (enableWebSearch !== undefined) {
      body.enable_web_search = enableWebSearch;
    }
  }

  if (config.supportsLimitGenerations === true) {
    if (limitGenerations !== undefined) {
      body.limit_generations = limitGenerations;
    }
  }

  if (config.supportsThinkingLevel === true) {
    if (thinkingLevel) {
      body.thinking_level = thinkingLevel;
    }
  }

  if (config.supportsNumImages) {
    body.num_images = numImages;
  }
}

/**
 * Build the fal.ai request body for a generation request.
 * Shared between sync generate() (CLI) and queue-based submit (web).
 *
 * Models use different sizing APIs:
 * - `aspect_ratio`: string like "16:9" (Nano Banana, Muse Image)
 * - `image_size_enum`: exact dimensions (GPT Image, MAI Image)
 * - `none`: no size control (video models)
 */
export function buildGenerateBody(options: GenerateOptions): {
  endpoint: string;
  body: Record<string, unknown>;
} {
  const {
    creative,
    editImageUrls,
    markupImageUrl,
    maskImageUrl,
    model,
    prompt,
  } = options;

  const config = MODELS[model];

  if (!config) {
    throw new Error(`Unknown model: ${model}`);
  }

  let { endpoint } = config;

  const enrichedPrompt = creative
    ? enrichPrompt({ creative, prompt }).prompt
    : prompt;

  const body: Record<string, unknown> = { prompt: enrichedPrompt };
  const hasEditImages = Boolean(editImageUrls?.length);
  const sizeMode = config.sizeMode ?? "aspect_ratio";
  validateGenerateOptions(options, config, sizeMode, hasEditImages);
  setDimensions(body, options, config, sizeMode, hasEditImages);
  setOutput(body, options, config, hasEditImages);
  setGenerationControls(body, options, config);

  if (hasEditImages) {
    endpoint = config.editEndpoint ?? `${endpoint}/edit`;
    body.image_urls = editImageUrls;
  }

  if (
    maskImageUrl !== undefined &&
    maskImageUrl !== "" &&
    config.supportsMaskImage === true
  ) {
    body[config.maskImageField ?? "mask_image_url"] = maskImageUrl;
  }

  if (markupImageUrl !== undefined && config.supportsMarkupImage === true) {
    body.markup_image_url = markupImageUrl;
  }

  return { body, endpoint };
}
