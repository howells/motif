import { err, ok } from "neverthrow";
import type { Result } from "neverthrow";

import { ImageSizeBoundsError } from "./aspects";
import {
  countRefusal,
  OPAQUE_OUTPUT_FORMATS,
  outputFormatsOf,
  UnsupportedOptionError,
} from "./capabilities";
import type { ModelOption } from "./capabilities";
import type { CreativeDirection } from "./creative";
import type { MotifError } from "./errors";
import { aspectFromSource, buildGenerateBody } from "./generate";
import { dataUrlImageSize } from "./source-size";
import type { TaskInput } from "./task-client";
import { generationParamsRefusal } from "./task-plan-params";
import { generationCost, ownedGenerationKeys } from "./task-plan-pricing";
import {
  cannotCarry,
  withCode,
  invalidOption,
  mergeParams,
  refuseOthers,
} from "./task-plan-shared";
import type { CarriedField, PlanBody } from "./task-plan-shared";
import { TASKS } from "./tasks";
import type { TaskDefinition, TaskId } from "./tasks";
import type { GenerateOptions, ImageQuality, ModelConfig } from "./types";

function creativeOf(input: TaskInput): CreativeDirection | undefined {
  if (
    input.look === undefined &&
    input.shot === undefined &&
    input.lens === undefined &&
    input.mood === undefined
  ) {
    return undefined;
  }

  return {
    ...(input.look !== undefined && { look: input.look }),
    ...(input.shot !== undefined && { shot: input.shot }),
    ...(input.lens !== undefined && { lens: input.lens }),
    ...(input.mood !== undefined && { mood: input.mood }),
  };
}

const GENERATION_FIELDS: ReadonlySet<CarriedField> = new Set([
  "aspect",
  "count",
  "lens",
  "look",
  "markup",
  "mask",
  "mood",
  "outputFormat",
  "prompt",
  "references",
  "resolution",
  "seed",
  "shot",
  "transparent",
]);

const IMAGE_QUALITIES: readonly ImageQuality[] = [
  "auto",
  "low",
  "medium",
  "high",
  "xhigh",
  "max",
];

function isImageQuality(value: unknown): value is ImageQuality {
  return IMAGE_QUALITIES.some((level) => level === value);
}

/** The TaskInput field behind each option `buildGenerateBody` can refuse. */
const FIELD_FOR_OPTION: Partial<Record<ModelOption, CarriedField>> = {
  aspect: "aspect",
  background: "transparent",
  "image editing": "references",
  markupImageUrl: "markup",
  maskImageUrl: "mask",
  numImages: "count",
  outputFormat: "outputFormat",
  resolution: "resolution",
  seed: "seed",
  "transparent output": "transparent",
};

function generationError(
  error: unknown,
  model: string,
  task: TaskId
): MotifError {
  if (error instanceof UnsupportedOptionError) {
    return invalidOption(error.message, {
      field: FIELD_FOR_OPTION[error.option] ?? error.option,
      model,
      task,
    });
  }

  if (error instanceof ImageSizeBoundsError) {
    return invalidOption(error.message, {
      bounds: error.bounds,
      field: "aspect",
      model,
      task,
    });
  }

  return withCode(error, model, task);
}

/**
 * `vary` carries no prompt of its own: the image is the whole instruction.
 * Every generation Model still needs words, and an empty string is refused
 * upstream, so ask for the picture again and let the Model's own variance
 * do the work.
 */
const VARY_PROMPT =
  "Another take of this image: the same subject, framing, palette and light, rendered afresh.";

function generationFields(task: TaskId): ReadonlySet<CarriedField> {
  const definition: TaskDefinition = TASKS[task];
  const allowed = new Set(GENERATION_FIELDS);

  if (definition.sourceless !== true) {
    allowed.delete("shot");
    allowed.delete("lens");
    allowed.add("image");
  }

  if (definition.generationModels !== true) {
    allowed.delete("look");

    if (definition.takesMood !== true) {
      allowed.delete("mood");
    }
  }

  return allowed;
}

function generationInputRefusal(
  task: TaskId,
  model: string,
  input: TaskInput,
  config: ModelConfig,
  editing: boolean
): MotifError | undefined {
  if (input.markup !== undefined && !editing) {
    return invalidOption(
      "Markup applies to the image being edited; pass references.",
      { field: "markup", requires: "references" }
    );
  }

  if (input.mask !== undefined && !editing) {
    return invalidOption(
      "A mask applies to a reference image; pass references.",
      {
        field: "mask",
        requires: "references",
      }
    );
  }

  if (
    input.outputFormat !== undefined &&
    !outputFormatsOf(config, editing).includes(input.outputFormat)
  ) {
    return cannotCarry("outputFormat", model, task);
  }

  if (
    input.transparent === true &&
    input.outputFormat !== undefined &&
    OPAQUE_OUTPUT_FORMATS.includes(input.outputFormat)
  ) {
    return invalidOption(
      `${model} cannot keep transparency in ${input.outputFormat}; use ${outputFormatsOf(
        config,
        editing
      )
        .filter((format) => !OPAQUE_OUTPUT_FORMATS.includes(format))
        .join(", ")}.`,
      { field: "outputFormat", model, task, transparent: true }
    );
  }

  return undefined;
}

function generationOptions(
  task: TaskId,
  model: string,
  config: ModelConfig,
  input: TaskInput,
  editImageUrls: string[],
  quality: ImageQuality | undefined
): GenerateOptions {
  // The edited image is the first one: the Source, else a Reference.
  const source =
    dataUrlImageSize(editImageUrls[0] ?? "") ??
    (input.image === undefined ? undefined : input.sourceSize);

  return {
    aspect:
      input.aspect ??
      (editImageUrls.length === 0 || source === undefined
        ? undefined
        : aspectFromSource(config, source)),
    background: input.transparent === true ? "transparent" : undefined,
    creative: creativeOf(input),
    editImageUrls: editImageUrls.length > 0 ? editImageUrls : undefined,
    markupImageUrl: input.markup,
    maskImageUrl: input.mask,
    model,
    numImages: input.count,
    outputFormat: input.outputFormat,
    prompt:
      task === "vary" && (input.prompt ?? "") === ""
        ? VARY_PROMPT
        : (input.prompt ?? ""),
    quality,
    resolution: input.resolution,
    seed: input.seed,
    transparent: input.transparent,
  };
}

function generationBodyRefusal(
  task: TaskId,
  model: string,
  config: ModelConfig,
  input: TaskInput,
  body: PlanBody["body"],
  editing: boolean
): MotifError | undefined {
  if (
    input.transparent === true &&
    typeof body.output_format === "string" &&
    OPAQUE_OUTPUT_FORMATS.some((format) => format === body.output_format)
  ) {
    return invalidOption(
      `${model} cannot keep transparency in ${body.output_format}; use png, webp.`,
      { field: "outputFormat", model, task, transparent: true }
    );
  }

  const tooMany = countRefusal(
    config,
    typeof body.num_images === "number" ? body.num_images : 1,
    typeof body.output_format === "string" ? body.output_format : undefined
  );

  if (tooMany !== undefined) {
    return invalidOption(tooMany, { field: "count", model, task });
  }

  return input.params === undefined
    ? undefined
    : generationParamsRefusal(task, model, config, input.params, editing);
}

export function generationPlan(
  task: TaskId,
  model: string,
  config: ModelConfig,
  input: TaskInput
): Result<PlanBody, MotifError> {
  const allowed = generationFields(task);
  const refused = refuseOthers(input, allowed, model, task);

  if (refused !== undefined) {
    return err(refused);
  }

  const editImageUrls = [
    ...(input.image === undefined ? [] : [input.image]),
    ...(input.references ?? []),
  ];

  const problem = generationInputRefusal(
    task,
    model,
    input,
    config,
    editImageUrls.length > 0
  );

  if (problem !== undefined) {
    return err(problem);
  }

  // `params.quality` goes through `buildGenerateBody`, which checks it against
  // the Model's levels.
  const { quality, ...params } = input.params ?? {};
  const liftQuality = config.supportsQuality === true && quality !== undefined;

  if (liftQuality && !isImageQuality(quality)) {
    return err(
      invalidOption(
        `params.quality must be one of ${IMAGE_QUALITIES.join(", ")}.`,
        { field: "params", key: "quality" }
      )
    );
  }

  const options = generationOptions(
    task,
    model,
    config,
    input,
    editImageUrls,
    liftQuality && isImageQuality(quality) ? quality : undefined
  );

  let built: ReturnType<typeof buildGenerateBody>;

  try {
    built = buildGenerateBody(options);
  } catch (error) {
    return err(generationError(error, model, task));
  }

  const effective = liftQuality ? params : input.params;

  if (effective?.num_images !== undefined) {
    return err(
      invalidOption(
        "params.num_images is the count option: pass count (-n) instead, so the request and the files it returns agree.",
        { field: "params", key: "num_images" }
      )
    );
  }

  const merged = mergeParams(built.body, effective, ownedGenerationKeys(input));

  if (merged.isErr()) {
    return err(merged.error);
  }

  const badBody = generationBodyRefusal(
    task,
    model,
    config,
    input,
    merged.value,
    editImageUrls.length > 0
  );

  if (badBody !== undefined) {
    return err(badBody);
  }

  return ok({
    body: merged.value,
    cost: generationCost(model, config, merged.value),
    endpoint: built.endpoint,
    prompt:
      typeof built.body.prompt === "string" ? built.body.prompt : undefined,
    provider: "fal",
    queued: config.useQueue === true,
  });
}
