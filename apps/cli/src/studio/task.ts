/**
 * What Studio's screens share about running a Task: which Tiers are worth
 * offering, whether a request takes a resolution, how a cost reads, and the
 * save, record and open that end a run.
 */

import { refusedOption, tierChangesChoice } from "@howells/motif-sdk";
import type {
  MotifClient,
  TaskId,
  TaskInput,
  TaskOutput,
  TaskRequest,
  Tier,
} from "@howells/motif-sdk";

import type { GenerationFields, MotifConfig } from "../utils/config";
import {
  addGeneration,
  addGenerations,
  newGeneration,
  taskPins,
} from "../utils/config";
import { costFields, formatRunCost } from "../utils/cost";
import { recordingFailure } from "../utils/errors";
import type { RecordingFailure } from "../utils/errors";
import { openImage } from "../utils/image";
import { saveFiles } from "../utils/output-files";

export const TIER_OPTIONS: readonly { note: string; tier: Tier }[] = [
  { note: "Quickest and cheapest, with less detail", tier: "fast" },
  { note: "Good detail at a fair price", tier: "balanced" },
  { note: "Finest detail, slower and dearer", tier: "quality" },
];

/** Whether picking a Tier would change what runs for this request. */
export function tierMatters(
  config: MotifConfig,
  task: TaskId,
  request: Omit<TaskRequest, "tier">
): boolean {
  return tierChangesChoice(task, request, {
    keys: ["FAL_KEY"],
    pins: taskPins(config),
  });
}

/** Whether the request can carry a resolution, asked of the plan itself. */
export function acceptsResolution(
  client: MotifClient,
  task: TaskId,
  input: TaskInput
): boolean {
  const planned = client.plan(task, input, { dryRun: true });

  return !(planned.isErr() && refusedOption(planned.error) === "resolution");
}

/** The projected cost of a request, or the reason it cannot run. */
export function planCost(
  client: MotifClient,
  task: TaskId,
  input: TaskInput
): { cost: string } | { error: string } {
  const planned = client.plan(task, input, { dryRun: true });

  return planned.isOk()
    ? { cost: formatRunCost(costFields(planned.value.cost)) }
    : { error: planned.error.message };
}

/** What a finished run shows on the done screen. */
export interface RunResult {
  cost: string;
  dims: string;
  historyFailure?: RecordingFailure;
  path: string;
  size: string;
}

/**
 * Save the first file a run returned, record it in history, and show it in the
 * viewer: the tail every Studio run shares. The extension follows the content.
 */
export async function saveRun(
  output: TaskOutput,
  outputPath: string,
  record: Pick<
    GenerationFields,
    "aspect" | "editedFrom" | "prompt" | "resolution"
  >
): Promise<RunResult> {
  const {
    failed: [failure],
    written: [file],
  } = await saveFiles(output.files, { paths: [outputPath] });

  const cost = formatRunCost(costFields(output.cost));

  if (file === undefined) {
    if (failure === undefined) {
      throw new Error("The run returned no image.");
    }

    const problem = await recordingFailure(async () => {
      await addGenerations([], output.cost);
    });

    const recovery =
      failure.remoteUrl === undefined
        ? ""
        : ` Fetch it from ${failure.remoteUrl}.`;

    throw new Error(
      `The run finished (${cost}), but ${failure.path} was not saved: ${failure.message}.${recovery}${problem === undefined ? "" : " The cost could not be recorded."}`
    );
  }

  const historyFailure = await recordingFailure(async () => {
    await addGeneration(
      newGeneration({
        ...record,
        cost: output.cost,
        model: output.model,
        output: file.path,
      })
    );
  });

  openImage(file.path);

  return {
    cost,
    dims:
      file.width === undefined || file.height === undefined
        ? "?"
        : `${file.width}x${file.height}`,
    ...(historyFailure !== undefined && { historyFailure }),
    path: file.path,
    size: file.size,
  };
}

/** Run a Task and return its output, throwing the error a failed run carries. */
export async function runTask(
  client: MotifClient,
  task: TaskId,
  input: TaskInput
): Promise<TaskOutput> {
  const result = await client.run(task, input);

  if (result.isErr()) {
    throw result.error;
  }

  return result.value;
}
