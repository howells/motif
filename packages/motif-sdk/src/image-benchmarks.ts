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
  "Measured at medium quality. Motif runs high, which Arena has not scored.";

const TEXT_TO_IMAGE = {
  "sunburst2.5": {
    elo: 1428,
    rank: 1,
    uncertainty: 4,
    evaluatedModel: "GPT-Image-2.5 Sunburst",
    votes: 106_442,
  },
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
} satisfies ArenaScoreTable;

const IMAGE_EDITING = {
  "sunburst2.5": {
    elo: 1518,
    rank: 1,
    uncertainty: 4,
    evaluatedModel: "GPT-Image-2.5 Sunburst",
    votes: 211_894,
  },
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
