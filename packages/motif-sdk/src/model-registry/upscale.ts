import type { ModelConfig } from "../types";

export const UPSCALE_MODELS = {
  clarity: {
    defaultScale: 2,
    endpoint: "fal-ai/clarity-upscaler",
    name: "Clarity Upscaler",
    outputKeys: ["image"],
    price: { kind: "megapixel", usd: 0.03 },
    pricing: "$0.03/MP",
    scaleField: "upscale_factor",
    // fal OpenAPI schema for fal-ai/clarity-upscaler, 2026-11-10: upscale_factor 1 to 4.
    scaleRange: { max: 4, min: 1 },
    supportsAspect: false,
    supportsEdit: false,
    supportsNumImages: false,
    supportsPrompt: true,
    supportsResolution: false,
    type: "utility",
  },
  crystal: {
    // fal OpenAPI schema for clarityai/crystal-upscaler, 2026-11-10: scale_factor default 2.
    defaultScale: 2,
    endpoint: "clarityai/crystal-upscaler",
    name: "Crystal Upscaler",
    outputKeys: ["image"],
    // fal's model page, 2026-11-10: $0.016 per megapixel of output (4 MP = $0.064, 16 MP = $0.256).
    price: { kind: "megapixel", usd: 0.016 },
    pricing: "$0.016/MP of output",
    scaleField: "scale_factor",
    // fal OpenAPI schema for clarityai/crystal-upscaler, 2026-11-10: scale_factor 1 to 200.
    // The ceiling is real but costs per output megapixel: `--dry-run` shows the projection.
    scaleRange: { max: 200, min: 1 },
    supportsAspect: false,
    supportsEdit: false,
    supportsNumImages: false,
    supportsResolution: false,
    type: "utility",
  },
} satisfies Record<string, ModelConfig>;
