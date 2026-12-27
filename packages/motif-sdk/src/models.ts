import { GENERATION_MODEL_CONFIGS } from "./model-registry/generation";
import { UPSCALE_MODELS } from "./model-registry/upscale";
import { VIDEO_MODELS } from "./model-registry/video";
import type { ModelConfig } from "./types";

export const MODELS: Record<string, ModelConfig> = {
  ...GENERATION_MODEL_CONFIGS,
  ...VIDEO_MODELS,
  ...UPSCALE_MODELS,
};

/** The generation Models, in registry order. */
export const GENERATION_MODELS = Object.keys(MODELS).filter(
  (id) => MODELS[id]?.type === "generation"
);
