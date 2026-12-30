/**
 * `plan()` for the Task client: resolve the Model, build the request body the
 * Model's kind needs, and price it. Pure: no I/O.
 *
 * Every TaskInput field the chosen Model can't carry is refused with
 * `INVALID_OPTION`, never dropped, because a request that bills without the
 * option the caller asked for is worse than one that fails. Every error that
 * leaves here is a `MotifError` with a code.
 */

import { err, ok } from "neverthrow";
import type { Result } from "neverthrow";

import { requestedSize } from "./aspects";
import { MotifError } from "./errors";
import { MODELS } from "./models";
import { NO_MODEL_AVAILABLE, resolveTask } from "./resolve";
import type { TaskRequest, TaskResolved } from "./resolve";
import type { PlanOptions, TaskInput, TaskPlan } from "./task-client";
import { generationPlan } from "./task-plan-generation";
import { invalidOption, withCode } from "./task-plan-shared";
import type { PlanBody } from "./task-plan-shared";
import { toolPlan } from "./task-plan-tools";
import { upscalerPlan } from "./task-plan-upscale";
import { videoPlan } from "./task-plan-video";
import { isTaskId, TASKS } from "./tasks";
import type { RankedModel, TaskDefinition, TaskId } from "./tasks";
import { isFalToolId } from "./tools";

/** Keys and pins the planner resolves against. */
export interface PlanContext {
  falKey?: string;
  pins?: Readonly<Partial<Record<TaskId, string>>>;
}

// ─── Resolution ────────────────────────────────────────────────────────

function taskRequest(task: TaskId, input: TaskInput): TaskRequest {
  const definition: TaskDefinition = TASKS[task];

  const references =
    (input.references?.length ?? 0) +
    (task === "vary" && input.image !== undefined ? 1 : 0);

  let source: TaskRequest["source"];

  if (input.video !== undefined) {
    source = "video";
  } else if (input.image !== undefined) {
    source = "image";
  }

  return {
    aspect: input.aspect,
    count: input.count,
    look: definition.generationModels === true ? input.look : undefined,
    markup: input.markup !== undefined,
    mask: input.mask !== undefined,
    mode: input.mode,
    model: input.model,
    negativePrompt: input.negativePrompt !== undefined,
    outputFormat: input.outputFormat,
    references,
    resolution: input.resolution,
    rig: input.rig,
    seed: input.seed !== undefined,
    source,
    tier: input.tier,
    transparent: input.transparent,
  };
}

/**
 * The input with the Task's or mode's own instruction ahead of its prompt. A
 * tool built for the plain job knows it, so it gets the caller's words alone.
 */
function instructed(task: TaskId, model: string, input: TaskInput): TaskInput {
  const definition: TaskDefinition = TASKS[task];

  if (input.mode === undefined && isFalToolId(model)) {
    return input;
  }

  const { instruction } =
    input.mode === undefined
      ? definition
      : (definition.modes?.find(({ id }) => id === input.mode) ?? {});

  return instruction === undefined
    ? input
    : {
        ...input,
        prompt: [instruction, input.prompt].filter(Boolean).join(" "),
      };
}

/**
 * The Model's request body, or the refusal. The ranking asks this of each
 * candidate, so a Model the planner would refuse is skipped, not chosen.
 */
function planModel(
  task: TaskId,
  model: string,
  input: TaskInput
): Result<PlanBody, MotifError> {
  const noSource = missingSource(task, model, input);

  if (noSource !== undefined) {
    return err(noSource);
  }

  const definition: TaskDefinition = TASKS[task];

  if (
    definition.needsPrompt === true &&
    input.mode === undefined &&
    !isFalToolId(model) &&
    (input.prompt ?? "") === ""
  ) {
    return err(
      invalidOption(`${task} needs a prompt.`, { field: "prompt", task })
    );
  }

  try {
    return planBody(task, model, instructed(task, model, input));
  } catch (error) {
    return err(withCode(error, model, task));
  }
}

function resolve(
  task: TaskId,
  input: TaskInput,
  context: PlanContext,
  options: PlanOptions,
  plans: Map<string, Result<PlanBody, MotifError>>
): Result<TaskResolved, MotifError> {
  const keys: string[] = [];

  if (options.dryRun === true || context.falKey !== undefined) {
    keys.push("FAL_KEY");
  }

  const request = taskRequest(task, input);
  const environment = { keys, pins: context.pins };

  const resolution = resolveTask(task, request, {
    ...environment,
    refusal: (model) => {
      const planned = planModel(task, model, input);
      plans.set(model, planned);

      return planned.isErr() ? planned.error : undefined;
    },
  });

  if (resolution.ok) {
    return ok(resolution);
  }

  // Every ranked Model the profiles allowed was refused by the planner: report
  // the refusal of the one the profiles alone would have chosen.
  const unfiltered = resolveTask(task, request, environment);
  const refused = unfiltered.ok ? plans.get(unfiltered.model) : undefined;

  if (refused?.isErr() === true) {
    return err(refused.error);
  }

  return err(
    new MotifError(resolution.message, 0, NO_MODEL_AVAILABLE, undefined, {
      blockedBy: resolution.blockedBy,
      task,
      unblockedBy: resolution.unblockedBy,
      ...(resolution.missingKey !== undefined && {
        missingKey: resolution.missingKey,
      }),
      ...(resolution.accepts !== undefined && {
        accepts: resolution.accepts,
      }),
      ...(resolution.limit !== undefined && { limit: resolution.limit }),
    })
  );
}

// ─── Plan ──────────────────────────────────────────────────────────────

export function planTask(
  task: TaskId,
  input: TaskInput,
  context: PlanContext,
  options: PlanOptions = {}
): Result<TaskPlan, MotifError> {
  if (!isTaskId(task)) {
    return err(
      invalidOption(`Unknown Task: ${String(task)}.`, { field: "task" })
    );
  }

  if (input.params !== undefined && (input.model ?? "") === "") {
    return err(
      invalidOption("params are Model-only fields and need a model.", {
        field: "params",
        requires: "model",
      })
    );
  }

  if (input.image !== undefined && input.video !== undefined) {
    return err(
      invalidOption("Pass an image or a video, not both.", {
        field: "video",
        task,
      })
    );
  }

  const refusedInput = taskInputRefusal(task, input);

  if (refusedInput !== undefined) {
    return err(refusedInput);
  }

  const plans = new Map<string, Result<PlanBody, MotifError>>();
  const resolved = resolve(task, input, context, options, plans);

  if (resolved.isErr()) {
    return err(resolved.error);
  }

  const { chosenBy, model, tier } = resolved.value;
  const built = plans.get(model) ?? planModel(task, model, input);

  if (built.isErr()) {
    return err(built.error);
  }

  return ok({
    ...built.value,
    chosenBy,
    model,
    ...(input.mode !== undefined && { mode: input.mode }),
    size: requestedSize(built.value.body),
    task,
    tier,
  });
}

/** Refuse a request with no Source unless the chosen Model works without one. */
function missingSource(
  task: TaskId,
  model: string,
  input: TaskInput
): MotifError | undefined {
  const definition: TaskDefinition = TASKS[task];

  if (
    definition.sourceless === true ||
    input.image !== undefined ||
    input.video !== undefined
  ) {
    return undefined;
  }

  const entries: readonly RankedModel[] = TASKS[task].models;

  const entry = entries.find(
    (candidate) => candidate.model === model && candidate.mode === input.mode
  );

  return entry?.sourceOptional === true
    ? undefined
    : invalidOption(`${task} needs a source image.`, { field: "image", task });
}

/** How many layers can be described, the background included: fal's limits. */
const LAYER_COUNT = { max: 6, min: 3 } as const;

function layerRefusal(
  task: TaskId,
  layers: TaskInput["layers"]
): MotifError | undefined {
  if (layers === undefined) {
    return undefined;
  }

  const blank = layers.some((layer) => layer.trim() === "");

  if (
    layers.length < LAYER_COUNT.min ||
    layers.length > LAYER_COUNT.max ||
    blank
  ) {
    return invalidOption(
      `layers takes ${LAYER_COUNT.min} to ${LAYER_COUNT.max} descriptions, the background first, not ${layers.length}${blank ? " with a blank one" : ""}.`,
      { field: "layers", range: LAYER_COUNT, task }
    );
  }

  return undefined;
}

/** Refusals a Task makes whatever Model it resolves to. */
function taskInputRefusal(
  task: TaskId,
  input: TaskInput
): MotifError | undefined {
  if (
    input.count !== undefined &&
    !(Number.isInteger(input.count) && input.count >= 1)
  ) {
    return invalidOption(
      `count must be a whole number of at least 1, not ${input.count}.`,
      { field: "count", task }
    );
  }

  if (
    input.seed !== undefined &&
    !(Number.isInteger(input.seed) && input.seed >= 0)
  ) {
    return invalidOption(
      `seed must be a whole number of at least 0, not ${input.seed}.`,
      { field: "seed", task }
    );
  }

  const badLayers = layerRefusal(task, input.layers);

  if (badLayers !== undefined) {
    return badLayers;
  }

  const definition: TaskDefinition = TASKS[task];

  if (definition.oneReference === true && input.references?.length !== 1) {
    return invalidOption(`${task} takes exactly one reference image.`, {
      field: "references",
      task,
    });
  }

  const described = (input.prompt ?? "") !== "" || (input.mood ?? "") !== "";

  if (definition.takesMood === true && input.mode === undefined && !described) {
    return invalidOption(
      `${task} needs a prompt describing the light, or a mood.`,
      { field: "prompt", task }
    );
  }

  return undefined;
}

function planBody(
  task: TaskId,
  model: string,
  input: TaskInput
): Result<PlanBody, MotifError> {
  if (isFalToolId(model)) {
    return toolPlan(task, model, input);
  }

  const config = MODELS[model];

  if (config?.type === "generation") {
    return generationPlan(task, model, config, input);
  }

  if (config?.type === "utility") {
    return upscalerPlan(task, model, config, input);
  }

  if (config?.type === "video") {
    return videoPlan(task, model, config, input);
  }

  return err(
    invalidOption(`No request builder for Model ${model} on ${task}.`, {
      field: "model",
      model,
      task,
    })
  );
}
