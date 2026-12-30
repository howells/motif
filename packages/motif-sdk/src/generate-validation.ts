import { countRefusal, UnsupportedOptionError } from "./capabilities";
import type { ModelOption } from "./capabilities";
import type { GenerateOptions, ModelConfig, SizeMode } from "./types";

function unsupported(config: ModelConfig, option: ModelOption): never {
  throw new UnsupportedOptionError(config, option);
}

function validateReferences(
  options: GenerateOptions,
  config: ModelConfig
): void {
  if (
    options.editImageUrls !== undefined &&
    options.editImageUrls.length > 0 &&
    config.maxReferenceImages !== undefined &&
    options.editImageUrls.length > config.maxReferenceImages
  ) {
    throw new Error(
      `${config.name} supports at most ${config.maxReferenceImages} reference images`
    );
  }

  if (
    options.editImageUrls !== undefined &&
    options.editImageUrls.length > 0 &&
    !config.supportsEdit
  ) {
    unsupported(config, "image editing");
  }
}

function validateDimensions(
  options: GenerateOptions,
  config: ModelConfig,
  sizeMode: SizeMode,
  hasEditImages: boolean
): void {
  if (options.aspect !== undefined && sizeMode === "none") {
    unsupported(config, "aspect");
  }

  if (options.resolution !== undefined && !config.supportsResolution) {
    unsupported(config, "resolution");
  }

  // An edit with no aspect is sized from its source ("auto"), which has no
  // resolution to honour.
  if (
    config.autoEditSize !== undefined &&
    hasEditImages &&
    options.aspect === undefined &&
    options.imageSize === undefined &&
    options.resolution !== undefined
  ) {
    throw new Error(
      `${config.name} sizes an edit from its source image; pass an aspect with resolution`
    );
  }

  if (
    options.aspect !== undefined &&
    config.supportedAspects !== undefined &&
    !config.supportedAspects.includes(options.aspect)
  ) {
    throw new Error(
      `${config.name} aspect must be one of ${config.supportedAspects.join(", ")}`
    );
  }

  if (
    options.resolution !== undefined &&
    config.supportedResolutions !== undefined &&
    !config.supportedResolutions.includes(options.resolution)
  ) {
    throw new Error(
      `${config.name} resolution must be one of ${config.supportedResolutions.join(", ")}`
    );
  }
}

function validateCountAndBackground(
  options: GenerateOptions,
  config: ModelConfig
): void {
  if (
    options.numImages !== undefined &&
    options.numImages !== 1 &&
    !config.supportsNumImages
  ) {
    unsupported(config, "numImages");
  }

  const tooMany =
    options.numImages === undefined
      ? undefined
      : countRefusal(config, options.numImages, options.outputFormat);

  if (tooMany !== undefined) {
    throw new Error(tooMany);
  }

  if (options.background !== undefined && config.supportsBackground !== true) {
    unsupported(config, "background");
  }

  // Transparency needs a `background` parameter. `supportsOutputFormat` only
  // buys a PNG container, which is opaque unless the model was asked for an
  // alpha channel — accepting it here returned an opaque image for a request
  // that said transparent, and charged for it.
  if (options.transparent === true && config.supportsBackground !== true) {
    unsupported(config, "transparent output");
  }
}

function validateEditInputs(
  options: GenerateOptions,
  config: ModelConfig,
  sizeMode: SizeMode,
  hasEditImages: boolean
): void {
  if (options.imageSize !== undefined && sizeMode !== "image_size_enum") {
    unsupported(config, "imageSize");
  }

  if (options.maskImageUrl !== undefined && config.supportsMaskImage !== true) {
    unsupported(config, "maskImageUrl");
  }

  if (options.maskImageUrl !== undefined && !hasEditImages) {
    throw new Error("maskImageUrl requires editImageUrls");
  }

  if (
    options.markupImageUrl !== undefined &&
    config.supportsMarkupImage !== true
  ) {
    unsupported(config, "markupImageUrl");
  }

  if (options.markupImageUrl !== undefined && !hasEditImages) {
    throw new Error("markupImageUrl requires editImageUrls");
  }

  if (
    options.markupImageUrl !== undefined &&
    options.maskImageUrl !== undefined
  ) {
    throw new Error("A markup image can't be combined with a mask.");
  }
}

function validateOutput(options: GenerateOptions, config: ModelConfig): void {
  if (options.seed !== undefined && config.supportsSeed !== true) {
    unsupported(config, "seed");
  }

  if (
    options.outputFormat !== undefined &&
    config.supportsOutputFormat !== true
  ) {
    unsupported(config, "outputFormat");
  }

  if (options.quality !== undefined && config.supportsQuality !== true) {
    unsupported(config, "quality");
  }

  if (options.quality !== undefined) {
    const qualities = config.supportedQualities ?? [
      "auto",
      "low",
      "medium",
      "high",
    ];

    if (!qualities.includes(options.quality)) {
      throw new Error(
        `${config.name} quality must be one of ${qualities.join(", ")}`
      );
    }
  }
}

function validateModelOptions(
  options: GenerateOptions,
  config: ModelConfig
): void {
  if (options.syncMode !== undefined && config.supportsSyncMode !== true) {
    unsupported(config, "syncMode");
  }

  if (
    options.safetyTolerance !== undefined &&
    config.supportsSafetyTolerance !== true
  ) {
    unsupported(config, "safetyTolerance");
  }

  if (
    options.enableWebSearch !== undefined &&
    config.supportsWebSearch !== true
  ) {
    unsupported(config, "enableWebSearch");
  }

  if (
    options.limitGenerations !== undefined &&
    config.supportsLimitGenerations !== true
  ) {
    unsupported(config, "limitGenerations");
  }

  if (
    options.thinkingLevel !== undefined &&
    config.supportsThinkingLevel !== true
  ) {
    unsupported(config, "thinkingLevel");
  }
}

export function validateGenerateOptions(
  options: GenerateOptions,
  config: ModelConfig,
  sizeMode: SizeMode,
  hasEditImages: boolean
): void {
  validateReferences(options, config);
  validateDimensions(options, config, sizeMode, hasEditImages);
  validateCountAndBackground(options, config);
  validateEditInputs(options, config, sizeMode, hasEditImages);
  validateOutput(options, config);
  validateModelOptions(options, config);
}
