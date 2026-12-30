import { err, ok } from "neverthrow";
import type { Result } from "neverthrow";

import { DEFAULT_TOOL_RESOLUTION, exactImageSize } from "./aspects";
import type { MotifError } from "./errors";
import { enumValues, EXACT_TOOL_RESOLUTIONS } from "./model-sizing";
import type { TaskInput } from "./task-client";
import { cannotCarry, invalidOption } from "./task-plan-shared";
import type { TaskId } from "./tasks";
import type { FalToolParameter } from "./tool-parameters";
import type { FalToolId } from "./tools";
import type { AspectRatio, CustomImageSize, Resolution } from "./types";

interface ToolSizeOptions {
  aspect_ratio?: AspectRatio;
  canvas_size?: [number, number];
  image_size?: CustomImageSize | string;
  resolution?: Resolution;
}

function aspectOptions(
  task: TaskId,
  model: FalToolId,
  input: TaskInput,
  parameters: ReadonlyMap<string, FalToolParameter>,
  aspect: AspectRatio
): Result<ToolSizeOptions, MotifError> {
  const options: ToolSizeOptions = {};
  const resolution = input.resolution ?? DEFAULT_TOOL_RESOLUTION;
  const ratioParameter = parameters.get("aspect_ratio");

  if (ratioParameter !== undefined) {
    const accepted = enumValues(ratioParameter);

    if (accepted.length > 0 && !accepted.includes(aspect)) {
      return err(
        invalidOption(`${model} cannot take aspect ${aspect} for ${task}.`, {
          accepts: accepted,
          field: "aspect",
          model,
          task,
        })
      );
    }

    options.aspect_ratio = aspect;
  }

  const needsExactSize =
    parameters.has("canvas_size") || ratioParameter === undefined;

  if (needsExactSize && !EXACT_TOOL_RESOLUTIONS.includes(resolution)) {
    return err(
      invalidOption(
        `${model} cannot take resolution ${resolution} for ${task}; it takes ${EXACT_TOOL_RESOLUTIONS.join(", ")}.`,
        { accepts: EXACT_TOOL_RESOLUTIONS, field: "resolution", model, task }
      )
    );
  }

  const size = exactImageSize(aspect, resolution);

  if (parameters.has("canvas_size")) {
    // Bria's final canvas: the ratio at the resolution tier, 1K by default.
    if (size === null) {
      return err(cannotCarry("aspect", model, task));
    }

    options.canvas_size = [size.width, size.height];
  }

  if (ratioParameter === undefined && !parameters.has("canvas_size")) {
    if (size === null || !parameters.has("image_size")) {
      return err(cannotCarry("aspect", model, task));
    }

    options.image_size = size;
  }

  return ok(options);
}

/**
 * Whether an endpoint's `image_size` is a source-sized enum (`auto`,
 * `auto_1K`...) with no `{ width, height }` form, by its record's type.
 */
function sizesFromSource(parameter: FalToolParameter | undefined): boolean {
  return (
    parameter !== undefined &&
    !parameter.type.includes("object") &&
    enumValues(parameter).length > 0
  );
}

/**
 * `image_size` for an endpoint that sizes its output from the source: `auto`,
 * or `auto_<resolution>` for the resolution asked. Any other aspect is refused,
 * because the endpoint keeps the source's shape.
 */
function sourceSizeOptions(
  task: TaskId,
  model: FalToolId,
  input: TaskInput,
  parameter: FalToolParameter | undefined
): Result<ToolSizeOptions, MotifError> {
  if (input.aspect !== undefined && input.aspect !== "auto") {
    return err(
      invalidOption(
        `${model} sizes its output from the source image; it takes aspect auto, not ${input.aspect}.`,
        { accepts: ["auto"], field: "aspect", model, task }
      )
    );
  }

  const accepted = enumValues(parameter);

  const size =
    input.resolution === undefined ? "auto" : `auto_${input.resolution}`;

  if (!accepted.includes(size)) {
    const resolutions = accepted
      .filter((value) => value.startsWith("auto_"))
      .map((value) => value.slice("auto_".length));

    return err(
      invalidOption(
        `${model} cannot take resolution ${input.resolution} for ${task}; it takes ${resolutions.join(", ")}.`,
        { accepts: resolutions, field: "resolution", model, task }
      )
    );
  }

  return ok({ image_size: size });
}

export function toolSizeOptions(
  task: TaskId,
  model: FalToolId,
  input: TaskInput,
  parameters: ReadonlyMap<string, FalToolParameter>
): Result<ToolSizeOptions, MotifError> {
  const size = parameters.get("image_size");

  if (sizesFromSource(size)) {
    return input.aspect === undefined && input.resolution === undefined
      ? ok({})
      : sourceSizeOptions(task, model, input, size);
  }

  const options: ToolSizeOptions = {};

  if (input.aspect !== undefined) {
    const sized = aspectOptions(task, model, input, parameters, input.aspect);

    if (sized.isErr()) {
      return err(sized.error);
    }

    Object.assign(options, sized.value);
  }

  if (input.resolution !== undefined) {
    const resolutionParam = parameters.get("resolution");

    if (resolutionParam !== undefined) {
      const accepted = enumValues(resolutionParam);

      if (accepted.length > 0 && !accepted.includes(input.resolution)) {
        return err(
          invalidOption(
            `${model} cannot take resolution ${input.resolution} for ${task}; it takes ${accepted.join(", ")}.`,
            { accepts: accepted, field: "resolution", model, task }
          )
        );
      }

      options.resolution = input.resolution;
    } else if (
      options.image_size === undefined &&
      options.canvas_size === undefined
    ) {
      return err(cannotCarry("resolution", model, task));
    }
  }

  return ok(options);
}
