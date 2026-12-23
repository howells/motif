/**
 * Arena image scores published on December 16, 2026, read from Arena's dataset
 * (https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset, CC-BY-4.0).
 * `evaluatedModel` names what was measured.
 */
export type ImageBenchmarkTask = "text-to-image" | "image-edit-single-image";

interface ArenaScore {
  readonly elo: number;
  readonly rank: number;
  /** The reported plus-or-minus interval, in Elo points. */
  readonly uncertainty: number;
  /** Exact leaderboard label, including a setting where one was reported. */
  readonly evaluatedModel: string;
  /** Set when the score was measured at a different setting than Motif runs. */
  readonly note?: string;
  readonly votes: number;
}

/** Scores are comparable only on the same board and snapshot. */
export interface ImageModelBenchmark extends ArenaScore {
  readonly source: string;
  readonly snapshotDate: string;
  readonly task: ImageBenchmarkTask;
}

type ArenaScoreTable = Readonly<Partial<Record<string, ArenaScore>>>;

const MEASURED_AT_MEDIUM =
  "Measured at medium quality. Motif runs max, which Arena has not scored.";

const TEXT_TO_IMAGE = {
  sunburst: {
    elo: 1415,
    rank: 2,
    uncertainty: 6,
    evaluatedModel: "GPT-Image-2.6 Sunburst (Medium)",
    note: MEASURED_AT_MEDIUM,
    votes: 27_810,
  },
  "mai-image-2.7": {
    elo: 1378,
    rank: 5,
    uncertainty: 9,
    evaluatedModel: "MAI-Image-2.7",
    votes: 6846,
  },
  flare: {
    elo: 1376,
    rank: 6,
    uncertainty: 6,
    evaluatedModel: "GPT-Image-2.6 Flare (Medium)",
    note: MEASURED_AT_MEDIUM,
    votes: 27_625,
  },
  "muse-image-2": {
    elo: 1368,
    rank: 7,
    uncertainty: 8,
    evaluatedModel: "Muse Image 2",
    votes: 7059,
  },
  banana3: {
    elo: 1341,
    rank: 8,
    uncertainty: 9,
    evaluatedModel: "Gemini Nano Banana 3",
    votes: 9072,
  },
  "grok-image-2": {
    elo: 1318,
    rank: 10,
    uncertainty: 7,
    evaluatedModel: "Grok Imagine Image 2.0",
    votes: 9871,
  },
  banana21: {
    elo: 1303,
    rank: 11,
    uncertainty: 4,
    evaluatedModel: "Gemini Nano Banana 2.1",
    votes: 79_986,
  },
  "seedream5.5": {
    elo: 1294,
    rank: 13,
    uncertainty: 7,
    evaluatedModel: "Seedream 5.5",
    votes: 19_252,
  },
  "muse-image": {
    elo: 1265,
    rank: 16,
    uncertainty: 4,
    evaluatedModel: "Muse Image",
    votes: 75_738,
  },
  banana2: {
    elo: 1256,
    rank: 17,
    uncertainty: 4,
    evaluatedModel: "Gemini 3.1 Flash Image (nano-banana-2, Web Search)",
    votes: 103_849,
  },
  qwen3: {
    elo: 1253,
    rank: 18,
    uncertainty: 7,
    evaluatedModel: "Qwen-Image-3.0-Pro",
    votes: 10_910,
  },
  "banana2-lite": {
    elo: 1249,
    rank: 20,
    uncertainty: 6,
    evaluatedModel: "Gemini 3.1 Flash-Lite Image (nano-banana-2-lite)",
    votes: 17_117,
  },
  seedream5: {
    elo: 1247,
    rank: 21,
    uncertainty: 3,
    evaluatedModel: "Seedream 5.0 Pro",
    votes: 132_100,
  },
  banana: {
    elo: 1246,
    rank: 22,
    uncertainty: 3,
    evaluatedModel: "Gemini 3 Pro Image (nano-banana-pro, 2K)",
    votes: 184_417,
  },
  ideogram4: {
    elo: 1196,
    rank: 27,
    uncertainty: 3,
    evaluatedModel: "Ideogram 4.0 (Quality)",
    votes: 101_340,
  },
  "grok-image": {
    elo: 1169,
    rank: 33,
    uncertainty: 3,
    evaluatedModel: "Grok Imagine Image",
    votes: 321_288,
  },
  "flux2-flex": {
    elo: 1157,
    rank: 37,
    uncertainty: 3,
    evaluatedModel: "FLUX.2 [flex]",
    votes: 152_523,
  },
  "flux2-pro": {
    elo: 1153,
    rank: 39,
    uncertainty: 3,
    evaluatedModel: "FLUX.2 [pro]",
    votes: 218_419,
  },
  "seedream5-lite": {
    elo: 1142,
    rank: 46,
    uncertainty: 3,
    evaluatedModel: "Seedream 5.0 Lite",
    votes: 168_670,
  },
} satisfies ArenaScoreTable;

const IMAGE_EDITING = {
  sunburst: {
    elo: 1480,
    rank: 3,
    uncertainty: 5,
    evaluatedModel: "GPT-Image-2.6 Sunburst (Medium)",
    note: MEASURED_AT_MEDIUM,
    votes: 90_496,
  },
  "mai-image-2.7": {
    elo: 1475,
    rank: 4,
    uncertainty: 6,
    evaluatedModel: "MAI-Image-2.7",
    votes: 37_877,
  },
  banana3: {
    elo: 1471,
    rank: 5,
    uncertainty: 7,
    evaluatedModel: "Gemini Nano Banana 3",
    votes: 23_013,
  },
  "muse-image-2": {
    elo: 1459,
    rank: 7,
    uncertainty: 7,
    evaluatedModel: "Muse Image 2",
    votes: 10_485,
  },
  flare: {
    elo: 1455,
    rank: 8,
    uncertainty: 5,
    evaluatedModel: "GPT-Image-2.6 Flare (Medium)",
    note: MEASURED_AT_MEDIUM,
    votes: 89_526,
  },
  "grok-image-2": {
    elo: 1438,
    rank: 9,
    uncertainty: 6,
    evaluatedModel: "Grok Imagine Image 2.0",
    votes: 33_755,
  },
  "seedream5.5": {
    elo: 1420,
    rank: 11,
    uncertainty: 6,
    evaluatedModel: "Seedream 5.5",
    votes: 67_429,
  },
  banana21: {
    elo: 1416,
    rank: 13,
    uncertainty: 3,
    evaluatedModel: "Gemini Nano Banana 2.1",
    votes: 318_912,
  },
  "muse-image": {
    elo: 1399,
    rank: 16,
    uncertainty: 3,
    evaluatedModel: "Muse Image",
    votes: 259_365,
  },
  seedream5: {
    elo: 1392,
    rank: 17,
    uncertainty: 3,
    evaluatedModel: "Seedream 5.0 Pro",
    votes: 431_450,
  },
  "grok-image-quality": {
    elo: 1392,
    rank: 18,
    uncertainty: 6,
    evaluatedModel: "Grok Imagine Image (Quality, 20260519)",
    votes: 37_094,
  },
  banana: {
    elo: 1391,
    rank: 19,
    uncertainty: 3,
    evaluatedModel: "Gemini 3 Pro Image (nano-banana-pro, 2K)",
    votes: 681_026,
  },
  banana2: {
    elo: 1387,
    rank: 21,
    uncertainty: 3,
    evaluatedModel: "Gemini 3.1 Flash Image (nano-banana-2, Web Search)",
    votes: 267_715,
  },
  "grok-image": {
    elo: 1328,
    rank: 30,
    uncertainty: 2,
    evaluatedModel: "Grok Imagine Image",
    votes: 967_942,
  },
  "banana2-lite": {
    elo: 1313,
    rank: 32,
    uncertainty: 5,
    evaluatedModel: "Gemini 3.1 Flash-Lite Image (nano-banana-2-lite)",
    votes: 63_060,
  },
  "seedream5-lite": {
    elo: 1294,
    rank: 38,
    uncertainty: 2,
    evaluatedModel: "Seedream 5.0 Lite",
    votes: 609_799,
  },
  "flux2-pro": {
    elo: 1248,
    rank: 44,
    uncertainty: 3,
    evaluatedModel: "FLUX.2 [pro]",
    votes: 668_528,
  },
  "flux2-flex": {
    elo: 1224,
    rank: 49,
    uncertainty: 3,
    evaluatedModel: "FLUX.2 [flex]",
    votes: 432_846,
  },
} satisfies ArenaScoreTable;

const BOARDS: Readonly<Record<ImageBenchmarkTask, ArenaScoreTable>> = {
  "text-to-image": TEXT_TO_IMAGE,
  "image-edit-single-image": IMAGE_EDITING,
};

const SOURCES: Readonly<Record<ImageBenchmarkTask, string>> = {
  "text-to-image": "https://arena.ai/leaderboard/image/text-to-image",
  "image-edit-single-image":
    "https://arena.ai/leaderboard/image/image-edit/single-image",
};

/** A published score for this route, or null when no matching score was saved. */
export function imageModelBenchmark(
  model: string,
  task: ImageBenchmarkTask
): ImageModelBenchmark | null {
  const score = BOARDS[task][model];
  if (score === undefined) {
    return null;
  }
  return {
    ...score,
    source: SOURCES[task],
    snapshotDate: "2026-12-16",
    task,
  };
}
