import { CONCRETE_ASPECTS } from "../aspects";
import type { ModelConfig } from "../types";

/**
 * The image Models Motif uses: those on Formguide's price and quality frontier
 * for generating or editing (https://formguide.dev/image-editing), read
 * 2026-12-27. A Model a cheaper one beats is not added.
 */
export const GENERATION_MODEL_CONFIGS = {
  sunburst: {
    benchmark: {
      artificialAnalysis: {
        editing: {
          elo: 1183,
          rank: 1,
        },
        snapshotDate: "2026-10-07",
        sourceUrls: [
          "https://artificialanalysis.ai/image/leaderboard/text-to-image",
          "https://artificialanalysis.ai/image/leaderboard/editing",
        ],
        textToImage: {
          elo: 1198,
          rank: 1,
        },
      },
      useCase:
        "Frontier generation and editing; Arena scored it at medium, #2 generation, 2026-12-16",
    },
    billedInDollars: true,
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
    autoEditSize: "auto",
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
  // The earlier GPT Image. It scores higher on Arena than 2.6 does at medium, and
  // takes no GIF, SVG or markup.
  "sunburst2.5": {
    benchmark: {
      useCase:
        "The highest score on both of Arena's boards; Arena #1 generation / #1 editing, 2026-12-16",
    },
    billedInDollars: true,
    customImageSize: {
      maxEdge: 3840,
      maxPixels: 8_294_400,
      maxRatio: 3,
      minPixels: 655_360,
      multipleOf: 16,
    },
    editEndpoint: "openai/gpt-image-2.5/sunburst/edit",
    endpoint: "openai/gpt-image-2.5/sunburst/text-to-image",
    // fal OpenAPI schema for openai/gpt-image-2.5/sunburst/edit, 2026-12-27: image_urls up to 16.
    maxReferenceImages: 16,
    name: "GPT Image 2.5 Sunburst",
    pricing:
      "Token-based: image $8/M input, $2/M cached, $30/M output; text $5/M input, $1.25/M cached",
    pricePerImageUsd: null,
    sizeMode: "image_size_enum",
    supportsAspect: true,
    supportsBackground: true,
    supportsEdit: true,
    supportsMaskImage: true,
    maskImageField: "mask_url",
    autoEditSize: "auto",
    // fal OpenAPI schema for openai/gpt-image-2.5/sunburst/text-to-image, 2026-12-27: num_images up to 10.
    maxCount: 10,
    supportsNumImages: true,
    supportsOutputFormat: true,
    supportsQuality: true,
    supportedQualities: ["auto", "low", "medium", "high", "xhigh", "max"],
    supportedResolutions: ["0.5K", "1K", "2K", "4K"],
    supportsResolution: true,
    supportsSyncMode: true,
    type: "generation",
    useQueue: true,
  },
  banana3: {
    benchmark: {
      useCase:
        "Google's latest generation and reference-editing model (up to 8K, 14 references, native alpha transparency, hard masking); Arena #8 generation / #5 editing, 2026-12-16",
    },
    billedInDollars: true,
    editEndpoint: "google/nano-banana-3/edit",
    endpoint: "google/nano-banana-3",
    // Google Gemini API docs, 2026-12-08: up to 14 reference images.
    maxReferenceImages: 14,
    name: "Nano Banana 3",
    pricePerImageUsd: null,
    pricing:
      "Token-based: input $1.764/M, text/thinking output $8.823/M, image output $35.294/M; ~$0.040 / $0.059 / $0.133 / $0.400 at 1K / 2K / 4K / 8K plus variable usage",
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
    // fal OpenAPI schema for google/nano-banana-3 and /edit, 2026-12-09:
    // resolution 1K/2K/4K/8K, output_format jpeg/png/webp, background auto/transparent/opaque, mask_url on /edit.
    supportedResolutions: ["1K", "2K", "4K", "8K"],
    supportsAspect: true,
    supportsBackground: true,
    supportsEdit: true,
    supportsLimitGenerations: true,
    supportsMaskImage: true,
    maskImageField: "mask_url",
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
  "mai-image-2.7": {
    benchmark: {
      useCase:
        "Precise editing that keeps the source's size, and strong generation; Arena #5 generation / #4 editing, 2026-12-16",
    },
    // Left out, an edit's image_size follows the source's size.
    autoEditSize: null,
    // fal: at least 768 per side, 4,194,304 pixels, multiples of 16.
    customImageSize: { maxPixels: 4_194_304, minEdge: 768, multipleOf: 16 },
    // fal pricing API, 2026-12-27: "units" at $1, as for the other token-billed Models.
    billedInDollars: true,
    editEndpoint: "microsoft/mai-image-2.7/edit",
    endpoint: "microsoft/mai-image-2.7/text-to-image",
    // fal's edit schema: "The URLs of the images to edit or reference (up to 5)."
    maxReferenceImages: 5,
    name: "MAI Image 2.7",
    pricePerImageUsd: null,
    pricing:
      "Token-based: text input $5/M, image input $8/M, image output $34/M; ~$0.08 (1K) / ~$0.14 (2K) square, ~$0.045 for an edit at 1024x1024",
    sizeMode: "image_size_enum",
    // fal's own resolution field only scales its named sizes, so 2K goes as an
    // exact image_size.
    supportedResolutions: ["1K", "2K"],
    supportedAspects: CONCRETE_ASPECTS,
    supportsAspect: true,
    supportsBackground: true,
    supportsEdit: true,
    supportsNumImages: false,
    supportsOutputFormat: true,
    supportsResolution: true,
    supportsSyncMode: true,
    type: "generation",
  },
  "muse-image-2": {
    benchmark: {
      useCase:
        "Low-cost generation and multi-reference editing; Arena #7 on both boards, 2026-12-16",
    },
    editEndpoint: "meta/muse-image-2/edit",
    endpoint: "meta/muse-image-2",
    falPricing: {
      checkedAt: "2026-12-23",
      currency: "USD",
      endpointId: "meta/muse-image-2",
      estimatedCostPerImageUsd: 0.01,
      source: "fal-pricing-api",
      unit: "images",
      unitPrice: 0.01,
    },
    // fal's edit schema: "Provide between 1 and 10 HTTP(S) or data URLs."
    maxReferenceImages: 10,
    name: "Meta Muse Image 2",
    // The edit route bills the same $0.01 per image.
    pricePerImageUsd: 0.01,
    pricing: "$0.01",
    sizeMode: "aspect_ratio",
    // fal takes any "width:height" ratio from 1:4 to 4:1, rendered at about
    // 2.4 megapixels, and omitting it lets Muse choose. "auto" is not a ratio.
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
    ],
    supportsAspect: true,
    supportsEdit: true,
    // fal OpenAPI schema for meta/muse-image-2, 2026-12-23: num_images up to 10.
    maxCount: 10,
    supportsNumImages: true,
    supportsOutputFormat: true,
    supportsResolution: false,
    supportsSyncMode: true,
    type: "generation",
  },
} satisfies Record<string, ModelConfig>;
