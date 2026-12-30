/**
 * What each command prints and says about itself, which commander does not
 * know: output fields, descriptions that run longer than a help line,
 * examples, and the commands that are flags rather than subcommands.
 */

import { FORMAT_PRESETS, TASKS, TIERS } from "@howells/motif-sdk";

import { ERROR_CATALOG } from "../../utils/error-catalog";
import type { Schema } from "./notes";

const COST_PROPERTIES = {
  cost: {
    description:
      "USD total, or null when the price or billable quantity is unknown",
    type: ["number", "null"],
  },
  costBasis: { enum: ["measured", "projected", "unknown"], type: "string" },
  costRate: {
    description: "USD per compute second when the run uses a compute rate",
    properties: { kind: { const: "compute-second" }, usd: { type: "number" } },
    required: ["kind", "usd"],
    type: "object",
  },
  billableUnits: {
    description: "Billable units supplied by fal for the stated costRate",
    type: "number",
  },
};

/** Output fields every Task command emits. */
const TASK_OUTPUT_PROPERTIES = {
  chosenBy: {
    description: "How the model was selected (ranking, model, look or pin)",
    type: "string",
  },
  ...COST_PROPERTIES,
  model: { description: "Selected model ID", type: "string" },
  request: {
    description:
      "Request body for a dry run, with data URLs replaced by their sizes",
    type: "object",
  },
  task: { type: "string" },
  tier: { enum: TIERS, type: "string" },
};

/** What a Task verb emits; the file fields only for a verb that writes one. */
export function verbOutput(writesFiles: boolean): Schema {
  return {
    properties: {
      ...TASK_OUTPUT_PROPERTIES,
      ...(writesFiles && {
        files: { items: { type: "object" }, type: "array" },
        height: { type: "integer" },
        path: { type: "string" },
        size: { type: "string" },
        width: { type: "integer" },
      }),
    },
    type: "object",
  };
}

/** The format presets as `--describe` lists them, sorted by id. */
function formatPresets() {
  return Object.fromEntries(
    Object.entries(FORMAT_PRESETS)
      .toSorted(([a], [b]) => a.localeCompare(b))
      .map(([id, { aspect, description, resolution }]) => [
        id,
        {
          aspect,
          description,
          ...(resolution !== undefined && { resolution }),
        },
      ])
  );
}

/**
 * Per command: the prose, examples and output that are not derived. A command
 * with no entry here has only what its options and the Task registry give.
 */
export const COMMAND_PROSE: Record<string, Schema> = {
  generate: {
    description: "Generate an image from a text prompt",
    output: {
      properties: {
        aspect: { type: "string" },
        historyRecorded: {
          description: "False for ephemeral generations",
          type: "boolean",
        },
        id: { description: "Generation ID (UUID)", type: "string" },
        images: {
          items: {
            properties: {
              height: { type: "integer" },
              path: { description: "Local file path", type: "string" },
              size: {
                description: 'Human-readable, e.g. "1.2MB"',
                type: "string",
              },
              width: { type: "integer" },
            },
            type: "object",
          },
          type: "array",
        },
        ...TASK_OUTPUT_PROPERTIES,
        payloadsDeleted: {
          description:
            "Whether Motif deleted fal request IO payloads after local download",
          type: "boolean",
        },
        prompt: { type: "string" },
        requestId: {
          description: "Request ID from fal, when available",
          type: "string",
        },
        resolution: { type: "string" },
        timestamp: { format: "date-time", type: "string" },
      },
      type: "object",
    },
    presets: formatPresets(),
    required: ["prompt"],
  },
  resume: {
    output: {
      description:
        "The result has the same fields as the original command. Omit the request ID to list pending requests. Use `--status` to check progress once, or `--dry-run` to preview the output path offline.",
      properties: {
        ...COST_PROPERTIES,
        command: { type: "string" },
        dryRun: { type: "boolean" },
        error: {
          description: "Status check only: provider failure reason",
          type: "string",
        },
        output: {
          description: "Destination path, or null for a result without files",
          type: ["string", "null"],
        },
        pending: {
          description: "Pending requests, listed when you omit the request ID",
          items: {
            properties: {
              command: { type: "string" },
              model: { type: "string" },
              output: { type: ["string", "null"] },
              requestId: { type: "string" },
              submittedAt: { format: "date-time", type: "string" },
              task: { type: "string" },
            },
            type: "object",
          },
          type: "array",
        },
        queuePosition: {
          description: "Status check only: queue position when queued",
          type: "integer",
        },
        requestId: {
          description: "Dry run and status check",
          type: "string",
        },
        resumes: {
          description:
            "Dry run and status check: the command the run came from",
          type: "string",
        },
        status: {
          description:
            "Status check only: queued, processing, completed, or failed",
          type: "string",
        },
        total: { description: "Listing only", type: "integer" },
      },
      type: "object",
    },
    usage: [
      "motif resume",
      "motif resume <requestId> --status --format json",
      "motif resume <requestId> --format json",
      "motif resume <requestId> --dry-run --format json",
    ],
  },
  series: {
    description:
      "Generate images from a theme. Save a series to reuse the style and reference images and review earlier runs.",
    examples: [
      'motif series run "brutalist architecture" --count 6 --dry-run --format json',
      'motif series create "Luna Adventure" --style "watercolour children\'s book" -m banana3',
      'motif series gen luna-adventure "Luna enters the forest" --refs character,location --dry-run',
    ],
    output: {
      properties: {
        command: { type: "string" },
        ...COST_PROPERTIES,
        estimatedCost: { type: ["number", "null"] },
        costs: {
          properties: {
            measured: { type: "number" },
            projected: { type: "number" },
            unknown: { type: "integer" },
          },
          type: "object",
        },
        images: {
          description: "Saved image outputs for non-dry-run series runs.",
          type: "array",
        },
        scenes: {
          description:
            "Series run plan with one scene prompt per generated image.",
          items: {
            properties: {
              index: { type: "integer" },
              prompt: { type: "string" },
              scenePrompt: { type: "string" },
            },
            type: "object",
          },
          type: "array",
        },
        series: { type: ["string", "null"] },
        stylePrompt: { type: "string" },
        theme: { type: "string" },
      },
      type: "object",
    },
  },
  sheet: {
    description:
      "Lay images out on one contact sheet: each cell fitted into a 512 px square on a warm off-white ground, captioned from history (look, shot, lens, mood, cost) or with the filename",
    output: {
      properties: {
        cols: { type: "integer" },
        count: { type: "integer" },
        height: { type: "integer" },
        path: { type: "string" },
        width: { type: "integer" },
      },
      type: "object",
    },
    usage: [
      "motif sheet a.png b.png c.png -o sheet.png --format json",
      "motif sheet --last 6 --cols 3 --format json --fields path,count",
    ],
  },
  vary: {
    output: {
      properties: {
        varyModel: {
          description:
            "A value of reused means the original model was used again. A value of resolved means Motif selected a model for this request.",
          enum: ["reused", "resolved"],
          type: "string",
        },
      },
      type: "object",
    },
    usage: 'motif vary [image] --prompt "..." -n 2',
  },
};

/** The flags that are commands: their inputs are root flags, not options here. */
export const FLAG_COMMANDS: Record<string, Schema> = {
  errors: {
    command: "errors",
    description: "Inspect machine-readable CLI error metadata",
    errors: ERROR_CATALOG,
    mutating: false,
    output: {
      properties: {
        errors: {
          description:
            "Known error codes keyed by code, with status, retryability, local doc URI, and recovery suggestions.",
          type: "object",
        },
      },
      type: "object",
    },
  },
  last: {
    command: "last",
    description: "Show information about the last generation",
    input: { properties: {}, type: "object" },
    mutating: false,
    output: {
      properties: {
        aspect: { type: "string" },
        ...COST_PROPERTIES,
        id: { type: "string" },
        model: { type: "string" },
        output: { type: "string" },
        prompt: { type: "string" },
        resolution: { type: "string" },
        timestamp: { format: "date-time", type: "string" },
      },
      type: "object",
    },
  },
};

const COST_WINDOWS = {
  allTime: { type: "number" },
  session: { type: "number" },
  today: { type: "number" },
};

/** The history command's output, which is the one flag command with input. */
export const HISTORY_OUTPUT: Schema = {
  properties: {
    costs: {
      properties: {
        ...COST_WINDOWS,
        projected: {
          description: "Estimates in USD, excluded from recorded totals",
          properties: COST_WINDOWS,
          type: "object",
        },
        unknown: {
          description: "Number of requests with no known total",
          properties: {
            allTime: { type: "integer" },
            session: { type: "integer" },
            today: { type: "integer" },
          },
          type: "object",
        },
      },
      type: "object",
    },
    generations: {
      items: { $ref: "#/commands/last/output" },
      type: "array",
    },
    total: { type: "integer" },
  },
  type: "object",
};

/** A Task verb's description is its Task's summary. */
export function verbDescription(task: keyof typeof TASKS): string {
  return TASKS[task].summary;
}
