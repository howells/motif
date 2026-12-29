// GET https://api.fal.ai/v1/models/pricing, 2026-12-29. Public model cards
// can round these rates to zero. DWPose lists "seconds" in the API and
// specifies compute seconds at https://fal.ai/models/fal-ai/dwpose/api.
function computeEndpoint(endpoint: string, usd: number) {
  return {
    endpoint,
    price: { kind: "compute-second", usd },
    pricing: `$${usd}/compute-second`,
  } as const;
}

// Shared by the Task registry and the image client, which takes endpoint ids.
export const COMPUTE = {
  birefnet: computeEndpoint("fal-ai/birefnet/v2", 0.000575),
  rembg: computeEndpoint("fal-ai/imageutils/rembg", 0.000575),
  "depth-anything": computeEndpoint(
    "fal-ai/image-preprocessors/depth-anything/v2",
    0.00125
  ),
  dwpose: computeEndpoint("fal-ai/dwpose", 0.0006),
  hed: computeEndpoint("fal-ai/image-preprocessors/hed", 0.00125),
  lineart: computeEndpoint("fal-ai/image-preprocessors/lineart", 0.00125),
  "marigold-depth": computeEndpoint(
    "fal-ai/imageutils/marigold-depth",
    0.000575
  ),
  "midas-depth": computeEndpoint("fal-ai/imageutils/depth", 0.000575),
  "midas-preprocessor": computeEndpoint(
    "fal-ai/image-preprocessors/midas",
    0.00125
  ),
  mlsd: computeEndpoint("fal-ai/image-preprocessors/mlsd", 0.00125),
  pidi: computeEndpoint("fal-ai/image-preprocessors/pidi", 0.00125),
  "sam-preprocessor": computeEndpoint(
    "fal-ai/image-preprocessors/sam",
    0.00125
  ),
  "sam2-auto": computeEndpoint("fal-ai/sam2/auto-segment", 0.001111111),
  scribble: computeEndpoint("fal-ai/image-preprocessors/scribble", 0.00125),
  teed: computeEndpoint("fal-ai/image-preprocessors/teed", 0.00125),
  "zoe-depth": computeEndpoint("fal-ai/image-preprocessors/zoe", 0.00125),
};

// These tools use USD 1 units. A reported unit count is already USD.
function dollarEndpoint(endpoint: string) {
  return { billedInDollars: true, endpoint } as const;
}

export const DOLLAR_TOOLS = {
  "moondream-caption": dollarEndpoint("fal-ai/moondream3-preview/caption"),
  "moondream-detect": dollarEndpoint("fal-ai/moondream3-preview/detect"),
  "moondream-point": dollarEndpoint("fal-ai/moondream3-preview/point"),
  "moondream-query": dollarEndpoint("fal-ai/moondream3-preview/query"),
  "banana3-layers": dollarEndpoint("google/nano-banana-3/layer-decomposition"),
};
