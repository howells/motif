import type { ModelConfig } from "./types";

// AA v2 uses a new Elo scale; these scores are not comparable to the August snapshot.
const AA_IMAGE_LEADERBOARD_SNAPSHOT = "2026-10-07";
const AA_IMAGE_SOURCES = [
  "https://artificialanalysis.ai/image/leaderboard/text-to-image",
  "https://artificialanalysis.ai/image/leaderboard/editing",
];
const FAL_PRICING_CHECKED_AT = "2026-05-12";
// July 2026 tier-1 additions (MOT-18): verified against fal model pages.
const FAL_PRICING_CHECKED_JUL_2026 = "2026-07-11";
// MOT-59 additions and endpoint moves: verified against fal model pages and OpenAPI.
const FAL_PRICING_CHECKED_SEP_2026 = "2026-09-16";
// MOT-72 additions: verified against fal's pricing API, model pages and OpenAPI.
const FAL_PRICING_CHECKED_OCT_2026 = "2026-10-29";

export const MODELS: Record<string, ModelConfig> = {
  // ─── Generation Models ────────────────────────────────────────

  flare: {
    benchmark: {
      artificialAnalysis: {
        editing: {
          elo: 1163,
          rank: 2,
        },
        snapshotDate: AA_IMAGE_LEADERBOARD_SNAPSHOT,
        sourceUrls: AA_IMAGE_SOURCES,
        textToImage: {
          elo: 1191,
          rank: 2,
        },
      },
      useCase:
        "Frontier generation and editing at max reasoning effort; scored as GPT Image 2.5 until 2.6 is benchmarked",
    },
    defaultQuality: "max",
    customImageSize: {
      maxEdge: 3840,
      maxPixels: 8_294_400,
      maxRatio: 3,
      minPixels: 655_360,
      multipleOf: 16,
    },
    editEndpoint: "openai/gpt-image-2.6/flare/edit",
    endpoint: "openai/gpt-image-2.6/flare/text-to-image",
    maxReferenceImages: 16,
    name: "GPT Image 2.6 Flare",
    pricing:
      "Token-based: image $8/M input, $2/M cached, $30/M output; text $5/M input, $1.25/M cached",
    pricePerImageUsd: null,
    sizeMode: "image_size_enum",
    supportsAspect: true,
    supportsBackground: true,
    supportsEdit: true,
    supportsMaskImage: true,
    maskImageField: "mask_url",
    supportsMarkupImage: true,
    autoEditSize: true,
    // fal OpenAPI schema for openai/gpt-image-2.6/flare/text-to-image, 2026-11-10: num_images up to 10.
    maxCount: 10,
    // fal OpenAPI schema for openai/gpt-image-2.6/flare/text-to-image, 2026-11-10: num_images must be 1 for SVG output.
    singleImageFormats: ["svg"],
    supportsNumImages: true,
    supportsOutputFormat: true,
    supportedOutputFormats: ["jpeg", "png", "webp", "gif", "svg"],
    // fal makes SVG from text only.
    supportedEditOutputFormats: ["jpeg", "png", "webp", "gif"],
    supportsQuality: true,
    supportedQualities: ["auto", "low", "medium", "high", "xhigh", "max"],
    supportedResolutions: ["0.5K", "1K", "2K", "4K"],
    supportsResolution: true,
    supportsSyncMode: true,
    type: "generation",
    useQueue: true,
  },
  sunburst: {
    benchmark: {
      artificialAnalysis: {
        editing: {
          elo: 1183,
          rank: 1,
        },
        snapshotDate: AA_IMAGE_LEADERBOARD_SNAPSHOT,
        sourceUrls: AA_IMAGE_SOURCES,
        textToImage: {
          elo: 1198,
          rank: 1,
        },
      },
      useCase:
        "Frontier generation and editing at max reasoning effort; scored as GPT Image 2.5 until 2.6 is benchmarked",
    },
    defaultQuality: "max",
    customImageSize: {
      maxEdge: 3840,
      maxPixels: 8_294_400,
      maxRatio: 3,
      minPixels: 655_360,
      multipleOf: 16,
    },
    editEndpoint: "openai/gpt-image-2.6/sunburst/edit",
    endpoint: "openai/gpt-image-2.6/sunburst/text-to-image",
    maxReferenceImages: 16,
    name: "GPT Image 2.6 Sunburst",
    pricing:
      "Token-based: image $8/M input, $2/M cached, $30/M output; text $5/M input, $1.25/M cached",
    pricePerImageUsd: null,
    sizeMode: "image_size_enum",
    supportsAspect: true,
    supportsBackground: true,
    supportsEdit: true,
    supportsMaskImage: true,
    maskImageField: "mask_url",
    supportsMarkupImage: true,
    autoEditSize: true,
    // fal OpenAPI schema for openai/gpt-image-2.6/sunburst/text-to-image, 2026-11-10: num_images up to 10.
    maxCount: 10,
    // fal OpenAPI schema for openai/gpt-image-2.6/sunburst/text-to-image, 2026-11-10: num_images must be 1 for SVG output.
    singleImageFormats: ["svg"],
    supportsNumImages: true,
    supportsOutputFormat: true,
    supportedOutputFormats: ["jpeg", "png", "webp", "gif", "svg"],
    // fal makes SVG from text only.
    supportedEditOutputFormats: ["jpeg", "png", "webp", "gif"],
    supportsQuality: true,
    supportedQualities: ["auto", "low", "medium", "high", "xhigh", "max"],
    supportedResolutions: ["0.5K", "1K", "2K", "4K"],
    supportsResolution: true,
    supportsSyncMode: true,
    type: "generation",
    useQueue: true,
  },
  gpt: {
    benchmark: {
      artificialAnalysis: {
        editing: {
          elo: 1103,
          rank: 12,
        },
        snapshotDate: AA_IMAGE_LEADERBOARD_SNAPSHOT,
        sourceUrls: AA_IMAGE_SOURCES,
        textToImage: {
          elo: 1107,
          rank: 8,
        },
      },
      speed: {
        medianSeconds: 34.6,
        p95Seconds: 38.3,
        source: "artificial-analysis-models",
      },
      tiers: { price: "ultra", quality: "frontier", speed: "slow" },
      useCase: "Established OpenAI editor with transparent PNG support",
    },
    editEndpoint: "fal-ai/gpt-image-1.5/edit",
    endpoint: "fal-ai/gpt-image-1.5",
    falPricing: {
      checkedAt: FAL_PRICING_CHECKED_AT,
      currency: "USD",
      endpointId: "fal-ai/gpt-image-1.5",
      estimatedCostPerImageUsd: 0.133,
      source: "fal-pricing-api",
      unit: "units",
      unitPrice: 1,
    },
    // OpenAI images/edits reference, 2026-11-12: "For GPT image models, you can provide up to 16 images." fal's schema states no cap.
    maxReferenceImages: 16,
    name: "GPT Image 1.5",
    pricePerImageUsd: 0.133,
    pricing: "$0.133",
    sizeMode: "gpt_size",
    // Its three fixed sizes are 1:1, 3:2 and 2:3; any other ratio would be
    // rounded to one of them.
    supportedAspects: ["auto", "1:1", "3:2", "2:3"],
    supportsAspect: false,
    supportsBackground: true,
    streaming: { generation: true, edit: true },
    supportsEdit: true,
    supportsMaskImage: true,
    // fal OpenAPI schema for fal-ai/gpt-image-1.5, 2026-11-10: num_images up to 4.
    maxCount: 4,
    supportsNumImages: true,
    supportsOutputFormat: true,
    supportsQuality: true,
    supportsResolution: false,
    supportsSyncMode: true,
    type: "generation",
  },
  banana3: {
    benchmark: {
      useCase:
        "Google's latest generation and reference-editing model (up to 8K, 14 references); Arena has not scored it yet",
    },
    editEndpoint: "google/nano-banana-3/edit",
    endpoint: "google/nano-banana-3",
    // Google Gemini API docs, 2026-12-08: up to 14 reference images.
    maxReferenceImages: 14,
    name: "Nano Banana 3",
    pricePerImageUsd: null,
    // fal exposes google/nano-banana-3 as a token-metered partner API without a
    // published per-token table yet; quote Google's direct rates ($1.50/M in,
    // $7.50/M text/thinking out, $30/M image out) until fal publishes its markup.
    pricing:
      "Token-based (fal partner API): Google rates $1.50/M in, $7.50/M text/thinking out, $30/M image out (~$0.034 / $0.050 / $0.113 / $0.340 at 1K / 2K / 4K / 8K before fal markup and variable usage)",
    sizeMode: "aspect_ratio",
    supportedAspects: [
      "auto",
      "21:9",
      "16:9",
      "3:2",
      "4:3",
      "5:4",
      "1:1",
      "4:5",
      "3:4",
      "2:3",
      "9:16",
      "4:1",
      "1:4",
      "8:1",
      "1:8",
    ],
    // fal OpenAPI schema for google/nano-banana-3 and /edit, 2026-12-08:
    // resolution 1K/2K/4K/8K, output_format jpeg/png/webp (no svg or background yet).
    supportedResolutions: ["1K", "2K", "4K", "8K"],
    supportsAspect: true,
    supportsEdit: true,
    supportsLimitGenerations: true,
    // fal OpenAPI schema for google/nano-banana-3, 2026-12-08: num_images up to 4.
    maxCount: 4,
    supportsNumImages: true,
    supportsOutputFormat: true,
    supportsResolution: true,
    supportsSafetyTolerance: true,
    supportsSeed: true,
    supportsSyncMode: true,
    supportsThinkingLevel: true,
    supportsWebSearch: true,
    type: "generation",
    // fal warns 4K and 8K at high thinking can take several minutes.
    useQueue: true,
  },
  banana21: {
    benchmark: {
      useCase:
        "Efficient generation and reference editing; Arena #5 generation / #6 editing, preliminary 2026-10-06",
    },
    editEndpoint: "google/nano-banana-2.1/edit",
    endpoint: "google/nano-banana-2.1",
    maxReferenceImages: 14,
    name: "Nano Banana 2.1",
    pricePerImageUsd: null,
    pricing:
      "Token-based: input $1.764/M, text/thinking output $8.823/M, image output $35.294/M; ~ $0.040 / $0.059 / $0.134 at 1K / 2K / 4K plus variable usage",
    sizeMode: "aspect_ratio",
    supportedAspects: [
      "auto",
      "21:9",
      "16:9",
      "3:2",
      "4:3",
      "5:4",
      "1:1",
      "4:5",
      "3:4",
      "2:3",
      "9:16",
      "4:1",
      "1:4",
      "8:1",
      "1:8",
    ],
    supportedResolutions: ["1K", "2K", "4K"],
    supportsAspect: true,
    supportsEdit: true,
    supportsLimitGenerations: true,
    // fal OpenAPI schema for google/nano-banana-2.1, 2026-11-10: num_images up to 4.
    maxCount: 4,
    supportsNumImages: true,
    supportsOutputFormat: true,
    supportsResolution: true,
    supportsSafetyTolerance: true,
    supportsSeed: true,
    supportsSyncMode: true,
    supportsThinkingLevel: true,
    supportsWebSearch: true,
    type: "generation",
  },
  "mai-image-2.5": {
    benchmark: {
      artificialAnalysis: {
        editing: { elo: 1114, rank: 7 },
        snapshotDate: AA_IMAGE_LEADERBOARD_SNAPSHOT,
        sourceUrls: AA_IMAGE_SOURCES,
        textToImage: { elo: 1104, rank: 10 },
      },
      useCase:
        "Strong single-reference editing at a lower price than MAI 2.5 Pro",
    },
    editEndpoint: "microsoft/mai-image-2.5/edit",
    endpoint: "microsoft/mai-image-2.5",
    maxReferenceImages: 1,
    name: "MAI Image 2.5",
    pricePerImageUsd: null,
    pricing:
      "Token-based: text input $5/M, image input $8/M; ~$0.05 image output plus input",
    sizeMode: "aspect_ratio",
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
    // fal OpenAPI schema for microsoft/mai-image-2.5, 2026-11-10: num_images up to 4.
    maxCount: 4,
    supportsNumImages: true,
    supportsOutputFormat: true,
    supportsResolution: false,
    supportsSyncMode: true,
    type: "generation",
  },
  banana2: {
    benchmark: {
      artificialAnalysis: {
        editing: {
          elo: 1110,
          rank: 9,
        },
        snapshotDate: AA_IMAGE_LEADERBOARD_SNAPSHOT,
        sourceUrls: AA_IMAGE_SOURCES,
        textToImage: {
          elo: 1126,
          rank: 6,
        },
      },
      tiers: { price: "premium", quality: "frontier", speed: "unknown" },
      useCase: "Gemini workhorse with 0.5K output",
    },
    editEndpoint: "fal-ai/nano-banana-2/edit",
    endpoint: "fal-ai/nano-banana-2",
    falPricing: {
      checkedAt: FAL_PRICING_CHECKED_AT,
      currency: "USD",
      endpointId: "fal-ai/nano-banana-2",
      estimatedCostPerImageUsd: 0.08,
      source: "fal-pricing-api",
      unit: "images",
      unitPrice: 0.08,
    },
    // fal model page for fal-ai/nano-banana-2/edit, 2026-11-12: "up to 14 reference images".
    maxReferenceImages: 14,
    name: "Nano Banana 2",
    pricePerImageUsd: 0.08,
    pricing: "$0.08",
    sizeMode: "aspect_ratio",
    supportsAspect: true,
    supportsEdit: true,
    supportsGoogleSearch: true,
    supportsLimitGenerations: true,
    // fal OpenAPI schema for fal-ai/nano-banana-2, 2026-11-10: num_images up to 4.
    maxCount: 4,
    supportsNumImages: true,
    supportsOutputFormat: true,
    supportedResolutions: ["0.5K", "1K", "2K", "4K"],
    supportsResolution: true,
    supportsSafetyTolerance: true,
    supportsSeed: true,
    supportsSyncMode: true,
    supportsThinkingLevel: true,
    supportsWebSearch: true,
    type: "generation",
  },
  banana: {
    benchmark: {
      artificialAnalysis: {
        editing: {
          elo: 1101,
          rank: 13,
        },
        snapshotDate: AA_IMAGE_LEADERBOARD_SNAPSHOT,
        sourceUrls: AA_IMAGE_SOURCES,
        textToImage: {
          elo: 1102,
          rank: 11,
        },
      },
      speed: {
        medianSeconds: 19.2,
        p95Seconds: 30.3,
        source: "artificial-analysis-models",
      },
      tiers: { price: "ultra", quality: "frontier", speed: "balanced" },
      useCase: "Premium Gemini image generation and multi-reference edits",
    },
    editEndpoint: "fal-ai/nano-banana-pro/edit",
    endpoint: "fal-ai/nano-banana-pro",
    falPricing: {
      checkedAt: FAL_PRICING_CHECKED_AT,
      currency: "USD",
      endpointId: "fal-ai/nano-banana-pro",
      estimatedCostPerImageUsd: 0.15,
      source: "fal-pricing-api",
      unit: "images",
      unitPrice: 0.15,
    },
    maxReferenceImages: 14,
    name: "Nano Banana Pro",
    pricePerImageUsd: 0.15,
    pricing: "$0.15",
    sizeMode: "aspect_ratio",
    // From fal's enums on fal-ai/nano-banana-pro and /edit.
    supportedAspects: [
      "auto",
      "21:9",
      "16:9",
      "3:2",
      "4:3",
      "5:4",
      "1:1",
      "4:5",
      "3:4",
      "2:3",
      "9:16",
    ],
    supportedResolutions: ["1K", "2K", "4K"],
    supportsAspect: true,
    supportsEdit: true,
    supportsGoogleSearch: true,
    supportsLimitGenerations: true,
    // fal OpenAPI schema for fal-ai/nano-banana-pro, 2026-11-10: num_images up to 4.
    maxCount: 4,
    supportsNumImages: true,
    supportsOutputFormat: true,
    supportsResolution: true,
    supportsSafetyTolerance: true,
    supportsSeed: true,
    supportsSyncMode: true,
    supportsWebSearch: true,
    type: "generation",
  },
  seedream5: {
    benchmark: {
      artificialAnalysis: {
        editing: {
          elo: 1108,
          rank: 11,
        },
        snapshotDate: AA_IMAGE_LEADERBOARD_SNAPSHOT,
        sourceUrls: AA_IMAGE_SOURCES,
        textToImage: {
          elo: 1081,
          rank: 15,
        },
      },
    },
    customImageSize: {
      maxPixels: 4_194_304,
      maxRatio: 16,
      minPixels: 1_048_576,
    },
    name: "Seedream 5.0 Pro",
    endpoint: "bytedance/seedream/v5/pro/text-to-image",
    editEndpoint: "bytedance/seedream/v5/pro/edit",
    type: "generation",
    // fal tiers Seedream v5 Pro by output size: $0.0675 up to 1536², $0.135 up to 2048².
    pricing: "$0.0675 (≤1536²) / $0.135 (≤2048²)",
    pricePerImageUsd: 0.0675,
    falPricing: {
      checkedAt: FAL_PRICING_CHECKED_JUL_2026,
      currency: "USD",
      endpointId: "bytedance/seedream/v5/pro/text-to-image",
      estimatedCostPerImageUsd: 0.0675,
      source: "fal-pricing-api",
      unit: "images",
      unitPrice: 0.0675,
    },
    sizeMode: "image_size_enum",
    supportsAspect: true,
    supportsResolution: false,
    supportsEdit: true,
    // fal OpenAPI schema for bytedance/seedream/v5/pro/text-to-image, 2026-11-10: num_images up to 6.
    maxCount: 6,
    supportsNumImages: true,
    supportsSeed: true,
    supportsSyncMode: true,
    maxReferenceImages: 10,
  },
  "seedream5-lite": {
    benchmark: {
      artificialAnalysis: {
        editing: {
          elo: 1057,
          rank: 24,
        },
        snapshotDate: AA_IMAGE_LEADERBOARD_SNAPSHOT,
        sourceUrls: AA_IMAGE_SOURCES,
        textToImage: {
          elo: 1012,
          rank: 36,
        },
      },
    },
    customImageSize: { maxPixels: 16_777_216, minPixels: 3_686_400 },
    name: "Seedream 5.0 Lite",
    endpoint: "bytedance/seedream/v5/lite/text-to-image",
    editEndpoint: "bytedance/seedream/v5/lite/edit",
    type: "generation",
    // Flat price regardless of resolution; native up to Auto 3K (~9.4MP).
    pricing: "$0.035",
    pricePerImageUsd: 0.035,
    falPricing: {
      checkedAt: FAL_PRICING_CHECKED_JUL_2026,
      currency: "USD",
      endpointId: "bytedance/seedream/v5/lite/text-to-image",
      estimatedCostPerImageUsd: 0.035,
      source: "fal-pricing-api",
      unit: "images",
      unitPrice: 0.035,
    },
    sizeMode: "image_size_enum",
    supportsAspect: true,
    supportsResolution: false,
    supportsEdit: true,
    // fal OpenAPI schema for bytedance/seedream/v5/lite/text-to-image, 2026-11-10: num_images up to 6.
    maxCount: 6,
    supportsNumImages: true,
    supportsSeed: true,
    supportsSyncMode: true,
    maxReferenceImages: 10,
  },
  "flux2-pro": {
    benchmark: {
      artificialAnalysis: {
        editing: {
          elo: 1007,
          rank: 41,
        },
        snapshotDate: AA_IMAGE_LEADERBOARD_SNAPSHOT,
        sourceUrls: AA_IMAGE_SOURCES,
        textToImage: {
          elo: 1004,
          rank: 41,
        },
      },
      speed: {
        medianSeconds: 16.1,
        p95Seconds: 23.9,
        source: "artificial-analysis-models",
      },
      tiers: { price: "budget", quality: "best", speed: "balanced" },
      useCase: "Production FLUX quality at a low per-megapixel price",
    },
    customImageSize: {
      maxEdge: 2560,
      maxPixels: 4_194_304,
      minEdge: 256,
      multipleOf: 16,
    },
    editEndpoint: "fal-ai/flux-2-pro/edit",
    endpoint: "fal-ai/flux-2-pro",
    falPricing: {
      checkedAt: FAL_PRICING_CHECKED_AT,
      currency: "USD",
      endpointId: "fal-ai/flux-2-pro",
      estimatedCostPerImageUsd: 0.03,
      source: "fal-pricing-api",
      unit: "processed megapixels",
      unitPrice: 0.03,
    },
    // fal model page for fal-ai/flux-2-pro/edit, 2026-11-12: "up to 9 reference images (9 MP total input)".
    maxReferenceImages: 9,
    name: "FLUX.2 Pro",
    pricePerImageUsd: 0.03,
    pricing: "$0.03/MP",
    sizeMode: "image_size_enum",
    supportsAspect: true,
    supportsEdit: true,
    supportsNumImages: false,
    supportsOutputFormat: true,
    supportsResolution: false,
    supportsSafetyChecker: true,
    supportsSafetyTolerance: true,
    supportsSeed: true,
    supportsSyncMode: true,
    type: "generation",
  },
  "flux2-flex": {
    benchmark: {
      artificialAnalysis: {
        editing: {
          elo: 1007,
          rank: 42,
        },
        snapshotDate: AA_IMAGE_LEADERBOARD_SNAPSHOT,
        sourceUrls: AA_IMAGE_SOURCES,
        textToImage: {
          elo: 1027,
          rank: 22,
        },
      },
      speed: {
        medianSeconds: 15.3,
        p95Seconds: 22.2,
        source: "artificial-analysis-models",
      },
      tiers: { price: "standard", quality: "best", speed: "balanced" },
      useCase: "FLUX quality with guidance and step controls",
    },
    customImageSize: {
      maxEdge: 2560,
      maxPixels: 4_194_304,
      minEdge: 256,
      multipleOf: 16,
    },
    editEndpoint: "fal-ai/flux-2-flex/edit",
    endpoint: "fal-ai/flux-2-flex",
    falPricing: {
      checkedAt: FAL_PRICING_CHECKED_AT,
      currency: "USD",
      endpointId: "fal-ai/flux-2-flex",
      estimatedCostPerImageUsd: 0.05,
      source: "fal-pricing-api",
      unit: "processed megapixels",
      unitPrice: 0.05,
    },
    maxReferenceImages: 10,
    name: "FLUX.2 Flex",
    pricePerImageUsd: 0.05,
    pricing: "$0.05/MP",
    sizeMode: "image_size_enum",
    supportedOutputFormats: ["jpeg", "png"],
    supportsAspect: true,
    supportsEdit: true,
    supportsGuidanceScale: true,
    supportsInferenceSteps: true,
    supportsNumImages: false,
    supportsOutputFormat: true,
    supportsResolution: false,
    supportsSafetyChecker: true,
    supportsSafetyTolerance: true,
    supportsSeed: true,
    supportsSyncMode: true,
    type: "generation",
  },
  "flux2-turbo": {
    customImageSize: { maxEdge: 2048, minEdge: 512 },
    endpoint: "fal-ai/flux-2/turbo",
    falPricing: {
      checkedAt: FAL_PRICING_CHECKED_JUL_2026,
      currency: "USD",
      endpointId: "fal-ai/flux-2/turbo",
      estimatedCostPerImageUsd: 0.008,
      source: "fal-pricing-api",
      unit: "megapixels",
      unitPrice: 0.008,
    },
    name: "FLUX.2 Turbo",
    pricePerImageUsd: 0.008,
    pricing: "$0.008/MP",
    sizeMode: "image_size_enum",
    supportsAspect: true,
    supportsEdit: false,
    supportsGuidanceScale: true,
    // fal OpenAPI schema for fal-ai/flux-2/turbo, 2026-11-10: num_images up to 4.
    maxCount: 4,
    supportsNumImages: true,
    supportsOutputFormat: true,
    supportsResolution: false,
    supportsSafetyChecker: true,
    supportsSeed: true,
    supportsSyncMode: true,
    type: "generation",
  },
  ideogram4: {
    benchmark: {
      artificialAnalysis: {
        snapshotDate: AA_IMAGE_LEADERBOARD_SNAPSHOT,
        sourceUrls: AA_IMAGE_SOURCES,
        textToImage: {
          elo: 1004,
          rank: 40,
        },
      },
    },
    customImageSize: { maxEdge: 3840, minEdge: 512, multipleOf: 16 },
    name: "Ideogram V4",
    endpoint: "ideogram/v4",
    type: "generation",
    // fal bills v4 per output megapixel by rendering speed: TURBO $0.03, BALANCED
    // $0.06, QUALITY $0.10 (plus a flat $0.03 when prompt expansion is used).
    // Headline uses the TURBO 1MP rate, matching how ideogram v3 is modeled.
    pricing: "$0.03",
    pricePerImageUsd: 0.03,
    falPricing: {
      checkedAt: FAL_PRICING_CHECKED_JUL_2026,
      currency: "USD",
      endpointId: "ideogram/v4",
      estimatedCostPerImageUsd: 0.03,
      source: "fal-pricing-api",
      unit: "megapixels",
      unitPrice: 0.03,
    },
    sizeMode: "image_size_enum",
    supportsAspect: true,
    supportsResolution: false,
    supportsEdit: false,
    // fal OpenAPI schema for ideogram/v4, 2026-11-10: num_images up to 4.
    maxCount: 4,
    supportsNumImages: true,
    supportsRenderingSpeed: true,
    supportsSeed: true,
    supportsOutputFormat: true,
    supportedOutputFormats: ["jpeg", "png"],
    supportsSafetyChecker: true,
    supportsSyncMode: true,
  },
  "grok-image": {
    benchmark: {
      artificialAnalysis: {
        editing: {
          elo: 1073,
          rank: 19,
        },
        snapshotDate: AA_IMAGE_LEADERBOARD_SNAPSHOT,
        sourceUrls: AA_IMAGE_SOURCES,
        textToImage: {
          elo: 1019,
          rank: 30,
        },
      },
      speed: {
        medianSeconds: 5.1,
        p95Seconds: 6.5,
        source: "artificial-analysis-models",
      },
      tiers: { price: "budget", quality: "best", speed: "fast" },
      useCase: "Very fast, cheap generation and edits",
    },
    editEndpoint: "xai/grok-imagine-image/edit",
    endpoint: "xai/grok-imagine-image",
    falPricing: {
      checkedAt: FAL_PRICING_CHECKED_AT,
      currency: "USD",
      endpointId: "xai/grok-imagine-image",
      estimatedCostPerImageUsd: 0.02,
      source: "fal-pricing-api",
      unit: "images",
      unitPrice: 0.02,
    },
    // fal's edit schema: "A maximum of 3 images are supported."
    lowercaseResolution: true,
    maxReferenceImages: 3,
    name: "Grok Imagine Image",
    pricePerImageUsd: 0.02,
    pricing: "$0.02",
    sizeMode: "aspect_ratio",
    // From fal's enums on xai/grok-imagine-image; only /edit takes auto.
    supportedAspects: ["16:9", "4:3", "3:2", "1:1", "2:3", "3:4", "9:16"],
    supportedResolutions: ["1K", "2K"],
    supportsAspect: true,
    supportsEdit: true,
    // fal OpenAPI schema for xai/grok-imagine-image, 2026-11-10: num_images up to 4.
    maxCount: 4,
    supportsNumImages: true,
    supportsOutputFormat: true,
    supportsResolution: true,
    supportsSyncMode: true,
    type: "generation",
  },
  qwen3: {
    benchmark: {
      artificialAnalysis: {
        editing: {
          elo: 1056,
          rank: 25,
        },
        snapshotDate: AA_IMAGE_LEADERBOARD_SNAPSHOT,
        sourceUrls: AA_IMAGE_SOURCES,
        textToImage: {
          elo: 1075,
          rank: 16,
        },
      },
      tiers: { price: "budget", quality: "better", speed: "unknown" },
      useCase: "Strong generation with negative-prompt and seed controls",
    },
    customImageSize: { maxPixels: 4_194_304, minPixels: 262_144 },
    editEndpoint: "alibaba/qwen-image-3/edit",
    endpoint: "alibaba/qwen-image-3/text-to-image",
    falPricing: {
      checkedAt: FAL_PRICING_CHECKED_SEP_2026,
      currency: "USD",
      endpointId: "alibaba/qwen-image-3/text-to-image",
      estimatedCostPerImageUsd: 0.04,
      source: "fal-pricing-api",
      unit: "images",
      unitPrice: 0.04,
    },
    // fal's edit schema: "Reference images for editing (1-3 images required)."
    maxReferenceImages: 3,
    name: "Qwen Image 3",
    pricePerImageUsd: 0.04,
    // Motif sends a 1K image_size; 2K output costs $0.075. The edit route
    // (alibaba/qwen-image-3/edit) bills the same per generated image.
    pricing: "$0.04 (1K) / $0.075 (2K)",
    sizeMode: "image_size_enum",
    supportsAspect: true,
    supportsEdit: true,
    supportsNegativePrompt: true,
    // fal OpenAPI schema for alibaba/qwen-image-3/text-to-image, 2026-11-10: num_images up to 6.
    maxCount: 6,
    supportsNumImages: true,
    supportsOutputFormat: true,
    supportsResolution: false,
    supportsSafetyChecker: true,
    supportsSeed: true,
    type: "generation",
  },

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

  // ─── Video Models ─────────────────────────────────────────────

  kling: {
    endpoint: "fal-ai/kling-video/v3/pro/image-to-video",
    generatesAudio: true,
    name: "Kling v3 Pro",
    outputKeys: ["video"],
    price: { audioUsd: 0.168, kind: "output-second", usd: 0.112 },
    pricing: "$0.11/sec",
    sizeMode: "none",
    startFrameField: "start_image_url",
    supportsAspect: false,
    supportsEdit: false,
    supportsNumImages: false,
    supportsResolution: false,
    type: "video",
    useQueue: true,
  },
  "kling-turbo": {
    endpoint: "fal-ai/kling-video/v3/turbo/pro/image-to-video",
    name: "Kling v3 Turbo Pro",
    outputKeys: ["video"],
    price: { kind: "output-second", usd: 0.14 },
    pricing: "$0.14/sec",
    sizeMode: "none",
    startFrameField: "image_url",
    supportsAspect: false,
    supportsEdit: false,
    supportsNumImages: false,
    supportsResolution: false,
    type: "video",
    useQueue: true,
  },

  // ─── Utility Models ───────────────────────────────────────────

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
};

/** The generation Models, in registry order. */
export const GENERATION_MODELS = Object.keys(MODELS).filter(
  (id) => MODELS[id]?.type === "generation"
);
