import type { ModelConfig } from "../types";
import {
  AA_IMAGE_LEADERBOARD_SNAPSHOT,
  AA_IMAGE_SOURCES,
  FAL_PRICING_CHECKED_OCT_2026,
  FAL_PRICING_CHECKED_SEP_2026,
} from "./constants";

export const EXTENDED_GENERATION_MODELS = {
  "mai-image-2.5-pro": {
    benchmark: {
      artificialAnalysis: {
        editing: {
          elo: 1110,
          rank: 10,
        },
        snapshotDate: AA_IMAGE_LEADERBOARD_SNAPSHOT,
        sourceUrls: AA_IMAGE_SOURCES,
        textToImage: {
          elo: 1100,
          rank: 12,
        },
      },
      useCase:
        "Strong single-reference editor; MAI 2.5 ranks higher on the current editing board",
    },
    editEndpoint: "microsoft/mai-image-2.5-pro/edit",
    editImagesField: "image_url",
    endpoint: "microsoft/mai-image-2.5-pro",
    falPricing: {
      checkedAt: FAL_PRICING_CHECKED_SEP_2026,
      currency: "USD",
      endpointId: "microsoft/mai-image-2.5-pro",
      estimatedCostPerImageUsd: 0.17,
      source: "fal-pricing-api",
      unit: "images",
      unitPrice: 0.17,
    },
    maxReferenceImages: 1,
    name: "MAI Image 2.5 Pro",
    // fal bills tokens: text $7.50/M in, image $162/M out. It quotes ~$0.17 per
    // text-to-image image and ~$0.18-$0.27 per edit with one input image.
    pricePerImageUsd: 0.17,
    pricing: "~$0.17 (edit ~$0.18-$0.27)",
    // fal's schema takes aspect_ratio from auto, 1:1, 4:3, 3:4, 16:9, 9:16, 3:2, 2:3.
    sizeMode: "aspect_ratio",
    // From fal's enums on microsoft/mai-image-2.5-pro and /edit.
    supportedAspects: [
      "auto",
      "1:1",
      "4:3",
      "3:4",
      "16:9",
      "9:16",
      "3:2",
      "2:3",
    ],
    supportsAspect: true,
    supportsEdit: true,
    // fal OpenAPI schema for microsoft/mai-image-2.5-pro, 2026-11-10: num_images up to 4.
    maxCount: 4,
    supportsNumImages: true,
    supportsOutputFormat: true,
    supportsResolution: false,
    supportsSyncMode: true,
    type: "generation",
  },
  "banana2-lite": {
    benchmark: {
      artificialAnalysis: {
        editing: {
          elo: 1046,
          rank: 26,
        },
        snapshotDate: AA_IMAGE_LEADERBOARD_SNAPSHOT,
        sourceUrls: AA_IMAGE_SOURCES,
        textToImage: {
          elo: 1095,
          rank: 13,
        },
      },
    },
    editEndpoint: "google/nano-banana-2-lite/edit",
    maxReferenceImages: 14,
    endpoint: "google/nano-banana-2-lite",
    name: "Nano Banana 2 Lite",
    // Token-billed; input and thinking prevent a fixed per-image estimate.
    pricing:
      "Token-based: text $0.3125/M input, $1.875/M output; image $0.3125/M input, $37.50/M output; fixed 1K output (~$0.042 image output, plus input/thinking)",
    pricePerImageUsd: null,
    sizeMode: "aspect_ratio",
    supportsAspect: true,
    supportsEdit: true,
    supportsLimitGenerations: true,
    // fal OpenAPI schema for google/nano-banana-2-lite, 2026-11-10: num_images up to 4.
    maxCount: 4,
    supportsNumImages: true,
    supportsOutputFormat: true,
    supportsResolution: false,
    supportsSafetyTolerance: true,
    supportsSeed: true,
    supportsSyncMode: true,
    supportsThinkingLevel: true,
    type: "generation",
  },
  "ideogram3-transparent": {
    endpoint: "fal-ai/ideogram/v3/generate-transparent",
    falPricing: {
      checkedAt: FAL_PRICING_CHECKED_SEP_2026,
      currency: "USD",
      endpointId: "fal-ai/ideogram/v3/generate-transparent",
      estimatedCostPerImageUsd: 0.06,
      source: "fal-pricing-api",
      unit: "images",
      unitPrice: 0.06,
    },
    name: "Ideogram V3 Transparent",
    // Priced at fal's default BALANCED rendering speed, which Motif leaves unset.
    pricePerImageUsd: 0.06,
    pricing: "$0.03 TURBO / $0.06 BALANCED / $0.09 QUALITY",
    sizeMode: "aspect_ratio",
    fixedOutputFormat: "png",
    // From fal's enums on fal-ai/ideogram/v3/generate-transparent.
    supportedAspects: [
      "16:9",
      "9:16",
      "3:2",
      "2:3",
      "4:3",
      "3:4",
      "5:4",
      "4:5",
      "1:1",
    ],
    supportsAspect: true,
    supportsEdit: false,
    supportsExpandPrompt: true,
    supportsNegativePrompt: true,
    // fal OpenAPI schema for fal-ai/ideogram/v3/generate-transparent, 2026-11-10: num_images up to 8.
    maxCount: 8,
    supportsNumImages: true,
    supportsRenderingSpeed: true,
    supportsResolution: false,
    supportsSeed: true,
    supportsSyncMode: true,
    transparentOutput: true,
    type: "generation",
  },
  recraft41: {
    customImageSize: {},
    endpoint: "fal-ai/recraft/v4.1/text-to-image",
    falPricing: {
      checkedAt: FAL_PRICING_CHECKED_SEP_2026,
      currency: "USD",
      endpointId: "fal-ai/recraft/v4.1/text-to-image",
      estimatedCostPerImageUsd: 0.035,
      source: "fal-pricing-api",
      unit: "images",
      unitPrice: 0.035,
    },
    name: "Recraft V4.1",
    pricePerImageUsd: 0.035,
    pricing: "$0.035",
    sizeMode: "image_size_enum",
    supportsAspect: true,
    supportsEdit: false,
    supportsNumImages: false,
    supportsResolution: false,
    supportsSafetyChecker: true,
    type: "generation",
  },
  "grok-image-2": {
    benchmark: {
      artificialAnalysis: {
        editing: { elo: 1110, rank: 8 },
        snapshotDate: AA_IMAGE_LEADERBOARD_SNAPSHOT,
        sourceUrls: AA_IMAGE_SOURCES,
        textToImage: { elo: 1156, rank: 4 },
      },
      useCase:
        "Strong generation and editing with predictable per-image billing",
    },
    editEndpoint: "xai/grok-imagine-image/v2.0/edit",
    endpoint: "xai/grok-imagine-image/v2.0/text-to-image",
    falPricing: {
      checkedAt: FAL_PRICING_CHECKED_SEP_2026,
      currency: "USD",
      endpointId: "xai/grok-imagine-image/v2.0/text-to-image",
      estimatedCostPerImageUsd: 0.06,
      source: "fal-pricing-api",
      unit: "images",
      unitPrice: 0.06,
    },
    // fal OpenAPI schema for xai/grok-imagine-image/v2.0/edit, 2026-11-12: "A maximum of 5 images are supported."
    lowercaseResolution: true,
    maxReferenceImages: 5,
    name: "Grok Imagine Image 2.0",
    // Motif leaves quality at fal's default, medium, and sends 2K unless asked.
    // Edits add $0.01 per input image.
    pricePerImageUsd: 0.06,
    pricing: "$0.06 (1K) / $0.08 (2K) at medium quality",
    sizeMode: "aspect_ratio",
    // From fal's enums on xai/grok-imagine-image/v2.0; only /edit takes auto.
    supportedAspects: ["16:9", "4:3", "3:2", "1:1", "2:3", "3:4", "9:16"],
    supportedResolutions: ["1K", "2K"],
    supportsAspect: true,
    supportsEdit: true,
    // fal OpenAPI schema for xai/grok-imagine-image/v2.0/text-to-image, 2026-11-10: num_images up to 10.
    maxCount: 10,
    supportsNumImages: true,
    supportsOutputFormat: true,
    supportsResolution: true,
    supportsSyncMode: true,
    type: "generation",
  },
  "muse-image": {
    benchmark: {
      useCase:
        "Low-cost generation and multi-reference editing; Arena #8 generation / #10 editing, 2026-10-29",
    },
    editEndpoint: "meta/muse-image/edit",
    endpoint: "meta/muse-image/text-to-image",
    falPricing: {
      checkedAt: FAL_PRICING_CHECKED_OCT_2026,
      currency: "USD",
      endpointId: "meta/muse-image/text-to-image",
      estimatedCostPerImageUsd: 0.01,
      source: "fal-pricing-api",
      unit: "images",
      unitPrice: 0.01,
    },
    // fal's edit schema: "Provide between 1 and 10 HTTP(S) or data URLs."
    maxReferenceImages: 10,
    name: "Meta Muse Image",
    // The edit route bills the same $0.01 per image.
    pricePerImageUsd: 0.01,
    pricing: "$0.01",
    sizeMode: "aspect_ratio",
    // fal takes any "width:height" ratio from 1:16 to 16:1, rendered at about
    // 2.5 megapixels, and omitting it lets Muse choose. "auto" is not a ratio,
    // so it is left out; every other Motif ratio is inside the range.
    supportedAspects: [
      "1:1",
      "4:3",
      "3:4",
      "16:9",
      "9:16",
      "3:2",
      "2:3",
      "4:5",
      "5:4",
      "21:9",
      "4:1",
      "1:4",
      "8:1",
      "1:8",
    ],
    supportsAspect: true,
    supportsEdit: true,
    // fal OpenAPI schema for meta/muse-image/text-to-image, 2026-11-10: num_images up to 10.
    maxCount: 10,
    supportsNumImages: true,
    supportsOutputFormat: true,
    supportsResolution: false,
    supportsSyncMode: true,
    type: "generation",
  },
  krea3: {
    benchmark: {
      useCase:
        "Reference editing with prompt planning. Motif sends fal's defaults (berry, medium reasoning), which Arena has not scored; Arena's 1411 editing score (2026-10-29) is for Ultra, available with --param reasoning_level=ultra",
    },
    // fal: max 3200 per side, 4,220,160 pixels, multiples of 16, at least 256.
    customImageSize: {
      maxEdge: 3200,
      maxPixels: 4_220_160,
      minEdge: 256,
      multipleOf: 16,
    },
    editEndpoint: "krea/v3/edit",
    endpoint: "krea/v3/text-to-image",
    falPricing: {
      checkedAt: FAL_PRICING_CHECKED_OCT_2026,
      currency: "USD",
      endpointId: "krea/v3/text-to-image",
      estimatedCostPerImageUsd: 0.025,
      source: "fal-pricing-api",
      unit: "megapixels",
      unitPrice: 0.025,
    },
    // fal's edit schema: "Reference images to edit or combine (1-8)."
    maxReferenceImages: 8,
    name: "Krea 3",
    // $0.025 per megapixel of output; an edit also bills each reference, and
    // reasoning_level "high" adds a flat $0.125. "ultra" (edit only) is a flat
    // $0.27 for one reference, up to $0.35 for four.
    pricePerImageUsd: 0.025,
    pricing: "$0.025/MP (edits also bill each reference)",
    sizeMode: "image_size_enum",
    supportedOutputFormats: ["png", "jpeg"],
    supportsAspect: true,
    supportsEdit: true,
    // Only the berry variant, fal's default, reads the negative prompt.
    supportsNegativePrompt: true,
    supportsNumImages: false,
    supportsOutputFormat: true,
    supportsResolution: false,
    supportsSafetyChecker: true,
    supportsSeed: true,
    supportsSyncMode: true,
    type: "generation",
  },
  "grok-image-quality": {
    benchmark: {
      useCase:
        "Detailed generation and editing with stronger text rendering; Arena #11 editing, 2026-10-29",
    },
    editEndpoint: "xai/grok-imagine-image/quality/edit",
    endpoint: "xai/grok-imagine-image/quality/text-to-image",
    falPricing: {
      checkedAt: FAL_PRICING_CHECKED_OCT_2026,
      currency: "USD",
      endpointId: "xai/grok-imagine-image/quality/text-to-image",
      estimatedCostPerImageUsd: 0.05,
      source: "fal-pricing-api",
      unit: "images",
      unitPrice: 0.05,
    },
    // fal's edit schema: "A maximum of 3 images are supported."
    lowercaseResolution: true,
    maxReferenceImages: 3,
    name: "Grok Imagine Image Quality",
    // fal's model pages quote $0.05 at 1K and $0.07 at 2K; Motif sends 2K
    // unless asked. Edits add $0.01 per input image.
    pricePerImageUsd: 0.05,
    pricing: "$0.05 (1K) / $0.07 (2K)",
    sizeMode: "aspect_ratio",
    // From fal's enums on xai/grok-imagine-image/quality; only /edit takes auto.
    // fal also takes 2:1, 20:9, 19.5:9, 9:19.5, 9:20 and 1:2, which Motif's
    // AspectRatio does not name.
    supportedAspects: ["16:9", "4:3", "3:2", "1:1", "2:3", "3:4", "9:16"],
    supportedResolutions: ["1K", "2K"],
    supportsAspect: true,
    supportsEdit: true,
    // fal OpenAPI schema for xai/grok-imagine-image/quality/text-to-image, 2026-11-10: num_images up to 4.
    maxCount: 4,
    supportsNumImages: true,
    supportsOutputFormat: true,
    supportsResolution: true,
    supportsSyncMode: true,
    type: "generation",
  },
} satisfies Record<string, ModelConfig>;
