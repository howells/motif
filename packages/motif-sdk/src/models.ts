import { EXTENDED_GENERATION_MODELS } from "./model-registry/generation-extended";
import { FRONTIER_GENERATION_MODELS } from "./model-registry/generation-frontier";
import { STUDIO_GENERATION_MODELS } from "./model-registry/generation-studio";
import { UPSCALE_MODELS } from "./model-registry/upscale";
import { VIDEO_MODELS } from "./model-registry/video";
import type { ModelConfig } from "./types";

export const MODELS: Record<string, ModelConfig> = {
  ...FRONTIER_GENERATION_MODELS,
  ...STUDIO_GENERATION_MODELS,
  ...EXTENDED_GENERATION_MODELS,
  ...VIDEO_MODELS,
  ...UPSCALE_MODELS,
};

/** The generation Models, in registry order. */
export const GENERATION_MODELS = Object.keys(MODELS).filter(
  (id) => MODELS[id]?.type === "generation"
);
