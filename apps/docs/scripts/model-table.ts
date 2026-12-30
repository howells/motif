import { DEFAULT_TIER, modelProfile, TASKS, TIERS } from "@howells/motif-sdk";
import type {
  ModelProfile,
  RankedModel,
  TaskDefinition,
  TaskId,
} from "@howells/motif-sdk";
import { FAL_TOOLS, MODELS } from "@howells/motif-sdk/registry";
import type {
  FalToolConfig,
  FalToolPrice,
  ModelConfig,
} from "@howells/motif-sdk/registry";

const tools = new Map<string, FalToolConfig>(Object.entries(FAL_TOOLS));
const models = new Map<string, ModelConfig>(Object.entries(MODELS));

const tierOrder = [
  DEFAULT_TIER,
  ...TIERS.filter((tier) => tier !== DEFAULT_TIER),
];

// Rates need their published precision even when a single charge would round.
const currency = new Intl.NumberFormat("en-US", {
  currency: "USD",
  maximumFractionDigits: 20,
  style: "currency",
});

function usd(amount: number): string {
  return currency.format(amount);
}

function callLabel(price: Extract<FalToolPrice, { kind: "call" }>): string {
  if (price.per !== undefined) {
    const fee =
      price.fee === undefined ? "" : ` + ${usd(price.fee)} per request`;

    return `${usd(price.usd)} per output${fee}`;
  }

  if (price.extras || price.multipliers || price.surcharges) {
    return `${usd(price.usd)} base price`;
  }

  return `${usd(price.usd)} per ${price.perImage === true ? "image" : "request"}`;
}

function videoLabel(
  price: Extract<FalToolPrice, { kind: "video-second" }>
): string {
  const tiers = price.tiers.map(({ upTo, usd: rate }) =>
    upTo === undefined
      ? `${usd(rate)} above that`
      : `${usd(rate)} up to ${upTo}p`
  );

  const parts = [
    `Per second of input video by output resolution, ${tiers.join(", ")}.`,
  ];

  if (price.doubleAtFps !== undefined) {
    parts.push(`Double at ${price.doubleAtFps} fps or higher.`);
  }

  if (price.halfWithModel !== undefined) {
    parts.push(`Half price with ${price.halfWithModel}.`);
  }

  return parts.join(" ");
}

function priceLabel(price: FalToolPrice): string {
  switch (price.kind) {
    case "call": {
      return callLabel(price);
    }

    case "megapixel": {
      return `${usd(price.usd)}/MP`;
    }

    case "megapixel-step": {
      return `${usd(price.usd)} per ${price.megapixels} output MP, rounded up`;
    }

    case "megapixel-first": {
      return `${usd(price.first)} first output MP + ${usd(price.extra)} per extra input or output MP`;
    }

    case "maps": {
      const parts = [usd(price.base)];

      if (price.perMegapixel > 0) {
        parts.push(`${usd(price.perMegapixel)}/MP`);
      }

      parts.push(`${usd(price.perMapMegapixel)}/MP/map`);

      return parts.join(" + ");
    }

    case "compute-second": {
      return `${usd(price.usd)} per compute second`;
    }

    case "second": {
      return `${usd(price.usd)} per second of input video`;
    }

    case "video-second": {
      return videoLabel(price);
    }

    case "output-second": {
      return price.audioUsd === undefined
        ? `${usd(price.usd)} per second of output video`
        : `Per second of output video, ${usd(price.usd)} without audio or ${usd(price.audioUsd)} with audio`;
    }

    case "frames": {
      return `${usd(price.usd)} per ${price.frames} input frames, rounded up`;
    }

    case "token": {
      return `${usd(price.inputPerMillion)} per million input tokens, ${usd(price.outputPerMillion)} per million output tokens`;
    }

    case "metered": {
      return "Metered";
    }
  }

  throw new Error(
    `Missing price label for ${JSON.stringify(price satisfies never)}`
  );
}

function modelPrice(id: string): string {
  const tool = tools.get(id);

  if (tool !== undefined) {
    return priceLabel(tool.price);
  }

  const model = models.get(id);

  if (model === undefined) {
    throw new Error(`No price entry for ${id}`);
  }

  if (model.pricePerImageUsd !== null && model.pricePerImageUsd !== undefined) {
    return `${usd(model.pricePerImageUsd)} per image`;
  }

  return model.price === undefined ? "Metered" : priceLabel(model.price);
}

function generationLimits(
  profile: ModelProfile,
  task: "generate" | "vary"
): string[] {
  const limits: string[] = [];

  if (!profile.capabilities.has("count")) {
    limits.push("1 image");
  } else if (profile.maxCount !== undefined) {
    limits.push(`up to ${profile.maxCount} images`);
  }

  if (task === "generate") {
    const { resolutions } = profile.sizing;
    limits.push(
      resolutions.length === 0
        ? "no resolution setting"
        : resolutions.join(", ")
    );
  }

  return limits;
}

function modelRow(
  task: TaskId,
  entry: RankedModel,
  flags: ReadonlySet<string>
): string {
  const { model, mode, tier } = entry;
  const profile = modelProfile(model);

  if (profile === undefined) {
    throw new Error(`No model profile for ${model}`);
  }

  const { capabilities } = profile;
  const parts = [tier.slice(0, 1).toUpperCase() + tier.slice(1)];

  if (task === "generate" || task === "vary") {
    parts.push(...generationLimits(profile, task));
  }

  if (mode !== undefined) {
    const flag = `--${mode}`;
    parts.push(flags.has(flag) ? `with \`${flag}\`` : `${mode} mode`);
  }

  if (capabilities.has("video")) {
    parts.push("for video");
  }

  if (entry.requires?.includes("mask") === true) {
    parts.push("requires `--mask`");
  }

  if (task === "relight" && capabilities.has("mask")) {
    parts.push("supports `--mask`");
  }

  if (task === "upscale" && capabilities.has("transparency")) {
    parts.push("with `--transparent`");
  }

  if (capabilities.has("rig")) {
    parts.push("supports `--rig`");
  }

  if (model === "banana3-layers") {
    parts.push("supports `--layer`");
  }

  return `| ${profile.name} (\`${model}\`) | ${parts.join(", ")} | ${modelPrice(model)} |`;
}

export function modelTable(task: TaskId, flags: ReadonlySet<string>): string[] {
  const definition: TaskDefinition = TASKS[task];

  const ranked = definition.models.toSorted(
    (left, right) =>
      tierOrder.indexOf(left.tier) - tierOrder.indexOf(right.tier)
  );

  return [
    "Motif ranks models by tier. To choose a model directly, pass the ID in brackets to `--model`.",
    ...(task === "generate"
      ? [
          "",
          "Use `-n` for the number of images and `-r` for resolution. SVG output is limited to one image per request. Check `size` in a [dry run](#dry-run) for exact dimensions.",
        ]
      : []),
    "",
    "| Model | Tier and options | Price (USD) |",
    "| --- | --- | ---: |",
    ...ranked.map((entry) => modelRow(task, entry, flags)),
  ];
}
