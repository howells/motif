/**
 * A plan uses published rates and known request quantities. A completed
 * run can also use reported prices, billable usage or measured output.
 * Keep missing amounts null so that zero always means a known zero.
 */

import { isPlainRecord } from "./fal-parse";
import { dataUrlImageSize } from "./source-size";
import type { FalToolPrice } from "./tool-types";

/** Pixel dimensions of one file an endpoint returned. */
export interface OutputDimensions {
  height?: number;
  width?: number;
}

/** What a caller knows of a source video before a run, read from its header. */
export interface SourceVideo {
  fps?: number;
  frames?: number;
  height?: number;
  seconds: number;
  width?: number;
}

/** The source a run reads, as far as it is known before the run. */
export interface SourceFacts {
  image?: { height: number; width: number };
  video?: SourceVideo;
}

/** A cost, and enough context for a caller to say why it is what it is. */
export interface ResolvedCost {
  /** USD, or null when the rate cannot be resolved against what we know. */
  usd: number | null;
  /**
   * Measured amounts use a reported cost, billed units or observed output.
   * They can reflect list prices before account discounts. Projections use
   * the request alone. Keep these separate in spending reports.
   */
  basis: "measured" | "projected" | "unknown";
  /** USD per compute second, even when fal did not report how many it billed. */
  rate?: Extract<FalToolPrice, { kind: "compute-second" }>;
  /** Actual quantity from fal, when the charge was calculated using the rate. */
  billableUnits?: number;
}

const UNKNOWN: ResolvedCost = { basis: "unknown", usd: null };

/** Media length, queue timings and local elapsed time are never billing units. */
export function computeCost(
  rate: NonNullable<ResolvedCost["rate"]>,
  billableUnits?: number
): ResolvedCost {
  return billableUnits === undefined
    ? { ...UNKNOWN, rate }
    : { basis: "measured", billableUnits, rate, usd: rate.usd * billableUnits };
}

/** Total megapixels across every measured output. Null if none carry dimensions. */
function totalMegapixels(outputs: readonly OutputDimensions[]): number | null {
  let pixels = 0;
  let measured = 0;

  for (const output of outputs) {
    if (output.width !== undefined && output.height !== undefined) {
      pixels += output.width * output.height;
      measured += 1;
    }
  }

  return measured === 0 ? null : pixels / 1_000_000;
}

/** USD for outputs billed per started step of megapixels. Null if none carry dimensions. */
function steppedPrice(
  price: Extract<FalToolPrice, { kind: "megapixel-step" }>,
  outputs: readonly OutputDimensions[]
): number | null {
  let usd = 0;
  let measured = 0;

  for (const output of outputs) {
    if (output.width !== undefined && output.height !== undefined) {
      const megapixels = (output.width * output.height) / 1_000_000;
      usd += price.usd * Math.max(1, Math.ceil(megapixels / price.megapixels));
      measured += 1;
    }
  }

  return measured === 0 ? null : usd;
}

/** Item count for a body key: an array's length, a number, else 1. */
function countOf(value: unknown): number {
  if (Array.isArray(value)) {
    return value.length;
  }

  return typeof value === "number" ? value : 1;
}

/** A call price, per image where it says so, plus every extra the body switches on. */
function callPrice(
  price: Extract<FalToolPrice, { kind: "call" }>,
  body: Readonly<Record<string, unknown>>
): number {
  const images =
    price.perImage === true && typeof body.num_images === "number"
      ? body.num_images
      : 1;

  let usd = price.usd * images;

  for (const key of price.per ?? []) {
    usd *= countOf(body[key]);
  }

  for (const [key, table] of Object.entries(price.multipliers ?? {})) {
    usd *= table[String(body[key])] ?? 1;
  }

  for (const [key, extra] of Object.entries(price.extras ?? {})) {
    const value = body[key];

    if (value === true || (typeof value === "string" && value !== "")) {
      usd += extra;
    }
  }

  for (const [key, table] of Object.entries(price.surcharges ?? {})) {
    usd += table[String(body[key])] ?? 0;
  }

  return usd + (price.fee ?? 0);
}

/** FLUX.2's first output megapixel, then every further megapixel of input and output. */
function megapixelFirstPrice(
  price: Extract<FalToolPrice, { kind: "megapixel-first" }>,
  outputs: readonly OutputDimensions[],
  source: { height: number; width: number } | undefined
): number | null {
  const output = totalMegapixels(outputs);

  if (output === null || source === undefined) {
    return null;
  }

  const input = Math.ceil((source.width * source.height) / 1_000_000);
  const extra = Math.max(1, Math.ceil(output)) - 1 + input;

  return price.first + price.extra * extra;
}

/** PBR maps, from each map's measured or projected size and the body's upscale factor. */
function mapsPrice(
  price: Extract<FalToolPrice, { kind: "maps" }>,
  outputs: readonly OutputDimensions[],
  body: Readonly<Record<string, unknown>>
): number | null {
  const total = totalMegapixels(outputs);

  const maps = outputs.filter(
    (output) => output.width !== undefined && output.height !== undefined
  ).length;

  if (total === null) {
    return null;
  }

  const factor =
    typeof body.upscale_factor === "number" && body.upscale_factor > 1
      ? body.upscale_factor
      : 1;

  const beforeUpscale = total / (factor * factor);
  const surcharge = price.upscale?.[String(body.upscale_factor)] ?? 0;

  return (
    price.base +
    (price.perMegapixel * beforeUpscale) / maps +
    (price.perMapMegapixel + surcharge) * beforeUpscale
  );
}

/** Topaz video: the tier the output's shorter side falls in, times the source's seconds. */
function videoSecondPrice(
  price: Extract<FalToolPrice, { kind: "video-second" }>,
  body: Readonly<Record<string, unknown>>,
  video: SourceVideo | undefined
): number | null {
  if (video?.width === undefined || video.height === undefined) {
    return null;
  }

  const factor =
    typeof body.upscale_factor === "number" ? body.upscale_factor : 1;

  const lines = Math.min(video.width, video.height) * factor;

  const tier = price.tiers.find(
    (candidate) => candidate.upTo === undefined || lines <= candidate.upTo
  );

  if (tier === undefined) {
    return null;
  }

  const fps = typeof body.target_fps === "number" ? body.target_fps : video.fps;
  let rate = tier.usd;

  if (
    price.doubleAtFps !== undefined &&
    fps !== undefined &&
    fps >= price.doubleAtFps
  ) {
    rate *= 2;
  }

  if (price.halfWithModel !== undefined && body.model === price.halfWithModel) {
    rate /= 2;
  }

  return rate * video.seconds;
}

/** Per second of the output video the body asks for. */
function outputSecondPrice(
  price: Extract<FalToolPrice, { kind: "output-second" }>,
  body: Readonly<Record<string, unknown>>
): number | null {
  const seconds = Number(body.duration);

  if (!Number.isFinite(seconds)) {
    return null;
  }

  const rate =
    body.generate_audio === false ? price.usd : (price.audioUsd ?? price.usd);

  return rate * seconds;
}

/** Frames of a source video: counted from its header, else its seconds at its frame rate. */
function framesOf(video: SourceVideo | undefined): number | undefined {
  if (video?.frames !== undefined) {
    return video.frames;
  }

  return video?.fps === undefined
    ? undefined
    : Math.round(video.seconds * video.fps);
}

function resolvedCost(
  usd: number | null,
  basis: ResolvedCost["basis"]
): ResolvedCost {
  return usd === null ? UNKNOWN : { basis, usd };
}

/**
 * The figure to show before a run, from the rate alone.
 *
 * A flat per-call price is the whole answer. A per-megapixel rate projects only
 * from `outputs` whose size is already known, such as a source the tool
 * returns at its own size or scales by a known factor; guessing a size is how
 * a dry run comes to promise a number the invoice contradicts. Media duration and
 * frame rates project from the source video's header, and a token rate
 * from the estimates its registry entry records. Compute time is never projected.
 */
export function projectedToolCost(
  price: FalToolPrice,
  body: Readonly<Record<string, unknown>> = {},
  outputs: readonly OutputDimensions[] = [],
  source: SourceFacts = {}
): ResolvedCost {
  switch (price.kind) {
    case "call": {
      return { basis: "projected", usd: callPrice(price, body) };
    }

    case "megapixel": {
      const megapixels = totalMegapixels(outputs);

      return resolvedCost(
        megapixels === null ? null : price.usd * megapixels,
        "projected"
      );
    }

    case "megapixel-step": {
      return resolvedCost(steppedPrice(price, outputs), "projected");
    }

    case "megapixel-first": {
      return resolvedCost(
        megapixelFirstPrice(price, outputs, source.image),
        "projected"
      );
    }

    case "maps": {
      return resolvedCost(mapsPrice(price, outputs, body), "projected");
    }

    case "compute-second": {
      return computeCost(price);
    }

    case "second": {
      return resolvedCost(
        source.video === undefined ? null : price.usd * source.video.seconds,
        "projected"
      );
    }

    case "video-second": {
      return resolvedCost(
        videoSecondPrice(price, body, source.video),
        "projected"
      );
    }

    case "output-second": {
      return resolvedCost(outputSecondPrice(price, body), "projected");
    }

    case "frames": {
      const frames = framesOf(source.video);

      return resolvedCost(
        frames === undefined
          ? null
          : price.usd * Math.max(1, Math.ceil(frames / price.frames)),
        "projected"
      );
    }

    case "token": {
      return {
        basis: "projected",
        usd:
          (price.inputPerMillion * price.inputTokens +
            price.outputPerMillion * price.outputTokens) /
          1_000_000,
      };
    }

    case "metered": {
      break;
    }
  }

  return UNKNOWN;
}

/**
 * The figure to record after a run, from the rate and the output it produced.
 *
 * Dimensions can resolve a megapixel rate. Compute seconds come only from
 * fal's billing header. An output's pixels cannot supply token counts or
 * media duration. Those keep the plan's estimate when one was available.
 */
export function measuredToolCost(
  price: FalToolPrice,
  outputs: readonly OutputDimensions[],
  body: Readonly<Record<string, unknown>> = {},
  billableUnits?: number
): ResolvedCost {
  switch (price.kind) {
    case "call": {
      // The request alone still gives only a projection after the run.
      return { basis: "projected", usd: callPrice(price, body) };
    }

    case "compute-second": {
      return computeCost(price, billableUnits);
    }

    case "megapixel": {
      const megapixels = totalMegapixels(outputs);

      return resolvedCost(
        megapixels === null ? null : price.usd * megapixels,
        "measured"
      );
    }

    case "megapixel-step": {
      return resolvedCost(steppedPrice(price, outputs), "measured");
    }

    case "megapixel-first": {
      const source =
        typeof body.image_url === "string"
          ? dataUrlImageSize(body.image_url)
          : undefined;

      return resolvedCost(
        megapixelFirstPrice(price, outputs, source),
        "measured"
      );
    }

    case "maps": {
      return resolvedCost(mapsPrice(price, outputs, body), "measured");
    }

    case "second":
    case "video-second":
    case "output-second":
    case "frames":
    case "token":
    case "metered": {
      break;
    }
  }

  return UNKNOWN;
}

/** Use the reported USD amount, even zero, before calculating from a rate. */
export function reportedUsd(usage: unknown): number | undefined {
  return isPlainRecord(usage) &&
    typeof usage.cost === "number" &&
    Number.isFinite(usage.cost) &&
    usage.cost >= 0 &&
    (usage.currency === undefined || usage.currency === "USD")
    ? usage.cost
    : undefined;
}

/** Keep ordinary quotes compact and preserve fractional charges in reports. */
export function formatCost(
  usd: number | null,
  style: "quote" | "amount" | "total" = "quote"
): string {
  if (usd === null) {
    return "metered";
  }

  if (style === "quote" && usd >= 0.001) {
    return `$${usd.toFixed(3)}`;
  }

  // Keep fractional units of even the nine-decimal rates. Never round a
  // positive amount to zero, or carry display rounding back into the ledger.
  if (usd > 0 && usd < 1e-12) {
    return `$${usd}`;
  }

  return `$${usd.toLocaleString("en-US", {
    maximumFractionDigits: 12,
    minimumFractionDigits: style === "total" ? 2 : 3,
    useGrouping: false,
  })}`;
}

/**
 * Sum costs that are known, and count the ones that are not.
 *
 * A running total that silently drops unknown runs reads as complete. Callers
 * are expected to show both halves: "$1.23 plus 4 metered runs" is accurate
 * where "$1.23" is not.
 */
export function sumCosts(costs: readonly (number | null)[]): {
  known: number;
  unknown: number;
} {
  let known = 0;
  let unknown = 0;

  for (const cost of costs) {
    if (cost === null) {
      unknown += 1;
    } else {
      known += cost;
    }
  }

  return { known, unknown };
}
