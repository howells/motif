/**
 * The Task client: one function per Task. `createMotif()` returns a client
 * whose `generate`, `erase`, `upscale` and the rest resolve the Model through
 * `resolveTask`, build the request that Model needs, run it on fal and return
 * the files and fields it produced.
 *
 * @example
 * ```ts
 * const motif = createMotif();
 * const result = await motif.erase({ image: url, prompt: "the car" });
 * if (result.isOk()) console.log(result.value.files[0]?.url, result.value.model);
 * ```
 */

import { err, ok } from "neverthrow";
import type { Result } from "neverthrow";

import { getFalKeyFromEnv } from "./env";
import { MotifError, REQUEST_NOT_FOUND } from "./errors";
import {
  deletePayloads,
  falConnection,
  getJobStatus,
  uploadToFalCdn,
} from "./fal-http";
import type { FalConnection } from "./fal-http";
import { isRecord, queueAppPath } from "./fal-parse";
import {
  awaitQueuedRequest,
  getJobResult,
  runRequest,
  runRequestQueued,
  submitRequest,
} from "./fal-run";
import type { FalRequestResult } from "./fal-run";
import { MODELS } from "./models";
import type { ChosenBy, TaskEnvironment } from "./resolve";
import {
  collectUrls,
  labelUrls,
  resolveOutputLabels,
  urlsFrom,
} from "./task-output";
import type { OutputLabels } from "./task-output";
import { planTask } from "./task-plan";
import type { PlanContext } from "./task-plan";
import { INVALID_OPTION } from "./task-plan-shared";
import { streamTask } from "./task-stream";
import type { TaskStream, TaskStreamOptions } from "./task-stream";
import type { TaskId, Tier } from "./tasks";
import { measuredToolCost, reportedCost } from "./tool-cost";
import type { OutputDimensions, ResolvedCost, SourceVideo } from "./tool-cost";
import { FAL_TOOLS, isFalToolId } from "./tools";
import type {
  AspectRatio,
  CustomImageSize,
  FalFetch,
  ImageOutputFormat,
  JobStatus,
  Resolution,
} from "./types";

export type {
  TaskStream,
  TaskStreamOptions,
  TaskStreamEvent,
} from "./task-stream";

export type { FalFetch } from "./types";

export interface MotifClientConfig {
  /** Falls back to FAL_KEY. */
  falKey?: string;
  /** Models pinned per Task, as `resolveTask` takes them. */
  pins?: TaskEnvironment["pins"];
  /** The one network seam. Defaults to global fetch. Retries and timeouts still apply. */
  fetch?: FalFetch;
  timeout?: number;
  retries?: number;
}

export interface TaskInput {
  /** Source image: https URL or data URL. */
  image?: string;
  /**
   * Boxes to act on, in whole pixels of the source image. A Model that takes
   * fractions gets them converted using the source's size.
   */
  boxes?: readonly { x: number; y: number; width: number; height: number }[];
  /**
   * The source image's pixel size, needed to convert `boxes` for a Model that
   * takes fractions when `image` is an https URL. Read from a data URL itself.
   */
  sourceSize?: { width: number; height: number };
  /**
   * The source video's length, frame count, size and frame rate, read from
   * its header by the caller. Per-second and per-frame Models price from it;
   * without it their projected cost is unknown.
   */
  sourceVideo?: SourceVideo;
  /** reframe `margin` mode: pixels to add on each edge. */
  margin?: { top: number; right: number; bottom: number; left: number };
  /** Source video: https URL. */
  video?: string;
  prompt?: string;
  /**
   * layers: what each layer holds, from the back forwards. The first describes
   * the background, so there are 3 to 6.
   */
  layers?: readonly string[];
  /** Mask image: https URL or data URL. */
  mask?: string;
  /**
   * Markup image: https URL or data URL. A transparent PNG of annotations
   * (circles, arrows, notes) the size of the image being edited, guiding its
   * edit. generate with references and vary take it; it can't join a mask.
   */
  markup?: string;
  /** Reference images: https URLs or data URLs. restyle and try-on take exactly one. */
  references?: readonly string[];
  aspect?: AspectRatio;
  resolution?: Resolution;
  count?: number;
  seed?: number;
  negativePrompt?: string;
  outputFormat?: ImageOutputFormat;
  transparent?: boolean;
  /** Upscale factor. */
  scale?: number;
  /** reframe `sizes` mode: target sizes. */
  sizes?: readonly CustomImageSize[];
  /** animate: seconds. */
  duration?: number;
  /** mesh: rig the mesh for animation. */
  rig?: boolean;
  look?: string;
  shot?: string;
  lens?: string;
  mood?: string;
  tier?: Tier;
  model?: string;
  mode?: string;
  /** Model-only fal body fields, sent as given. Requires `model`. */
  params?: Readonly<Record<string, unknown>>;
  /** Ask fal not to store IO payloads. */
  ephemeral?: boolean;
  /**
   * Called on each poll of fal's queue with its status ("queued",
   * "processing", "completed", "failed") and, while queued, the place in line. When fal has
   * written new log lines since the last poll, they come as the third argument
   * (new lines only). Passing it runs a fal generation through the queue, since
   * only the queue reports.
   */
  onProgress?: (
    status: JobStatus["status"],
    queuePosition?: number,
    logs?: readonly { message: string; timestamp: string }[]
  ) => void;
  /**
   * Called once, as soon as fal's queue accepts the run, with its request id
   * and before any wait. Keep it to `resume` the same job after a restart
   * rather than submitting, and paying for, a second. Passing it queues the run.
   */
  onSubmitted?: (requestId: string) => void;
}

export interface TaskFile {
  /** Output key the URL came from, e.g. "image", "masks", "model_glb". */
  key: string;
  url: string;
  /** Semantic name from the registry's outputLabels, when one applies. */
  label?: string;
}

export interface TaskPlan {
  task: TaskId;
  model: string;
  tier: Tier;
  chosenBy: ChosenBy;
  mode?: string;
  endpoint: string;
  /** Request body as it will be sent. */
  body: Record<string, unknown>;
  /** Prompt after Look and Mood enrichment, when the Task takes one. */
  prompt?: string;
  /**
   * The exact pixel size the request asks for. Null when the size is the
   * Model's own to decide (a ratio with a resolution tier), the source's
   * (`auto`), or not set by the request.
   */
  size: CustomImageSize | null;
  /**
   * The Model always runs through fal's queue. `run` also queues a run whose
   * caller passes `onSubmitted`, or `onProgress` on a generation Model.
   */
  queued: boolean;
  /** Projected: before the call. */
  cost: ResolvedCost;
  /** The provider carrying the request. */
  provider: "fal";
}

export interface TaskOutput extends Omit<
  TaskPlan,
  "body" | "cost" | "queued" | "size"
> {
  files: TaskFile[];
  /** Non-file result fields: answer, reasoning, boxes, scores, points, rle, text... */
  data: Record<string, unknown>;
  /** Measured where the rate allows, else projected or unknown. */
  cost: ResolvedCost;
  requestId?: string;
  /** Raw provider response, for callers that need a field we don't lift. */
  raw: Record<string, unknown>;
}

export interface PlanOptions {
  /** Resolve as if FAL_KEY were set, so a dry run can price without a key. */
  dryRun?: boolean;
}

export interface SubmitOptions {
  /** HTTPS URL fal calls back when the queued run finishes. */
  webhookUrl?: string;
}

export interface SubmittedTask {
  plan: TaskPlan;
  requestId: string;
}

/** Snapshot of a queued run's state from a single non-blocking status check. */
export type TaskStatus = JobStatus;

export type TaskFunction = (
  input: TaskInput
) => Promise<Result<TaskOutput, MotifError>>;

export interface MotifClient {
  /** Pure: resolve the Model, build the request, price it. No I/O. */
  plan: (
    task: TaskId,
    input: TaskInput,
    options?: PlanOptions
  ) => Result<TaskPlan, MotifError>;
  run: (
    task: TaskId,
    input: TaskInput
  ) => Promise<Result<TaskOutput, MotifError>>;
  /**
   * Submit a Task to fal's queue and return immediately with its request id
   * and plan, without waiting for completion. Collect later with `collect` or
   * `resumePlan`, or receive completion via `options.webhookUrl`.
   */
  submit: (
    task: TaskId,
    input: TaskInput,
    options?: SubmitOptions
  ) => Promise<Result<SubmittedTask, MotifError>>;
  /**
   * Check a queued run's status once without polling. Maps 404/410 to
   * `REQUEST_NOT_FOUND`.
   */
  status: (
    plan: TaskPlan,
    requestId: string
  ) => Promise<Result<TaskStatus, MotifError>>;
  /**
   * Fetch the completed output of a queued run once without polling status.
   * Maps 404/410 to `REQUEST_NOT_FOUND`.
   */
  collect: (
    plan: TaskPlan,
    requestId: string
  ) => Promise<Result<TaskOutput, MotifError>>;
  stream: (
    task: TaskId,
    input: TaskInput,
    options?: TaskStreamOptions
  ) => Promise<Result<TaskStream, MotifError>>;
  animate: TaskFunction;
  ask: TaskFunction;
  cutout: TaskFunction;
  erase: TaskFunction;
  generate: TaskFunction;
  layers: TaskFunction;
  map: TaskFunction;
  material: TaskFunction;
  mesh: TaskFunction;
  reframe: TaskFunction;
  relight: TaskFunction;
  restore: TaskFunction;
  restyle: TaskFunction;
  segment: TaskFunction;
  tile: TaskFunction;
  "try-on": TaskFunction;
  upscale: TaskFunction;
  vary: TaskFunction;
  vectorize: TaskFunction;
  /** Upload bytes to fal storage; returns the public URL. */
  upload: (
    bytes: Uint8Array,
    contentType: string,
    fileName?: string
  ) => Promise<Result<string, MotifError>>;
  deletePayloads: (requestId: string) => Promise<Result<void, MotifError>>;
  /**
   * Read a queued run already submitted, by the request id `onSubmitted` gave:
   * wait for it and return its output, submitting nothing. Pass the same task
   * and input the run was made with, so the endpoint and costing match.
   */
  resume: (
    task: TaskId,
    input: TaskInput,
    requestId: string
  ) => Promise<Result<TaskOutput, MotifError>>;
  /**
   * {@link MotifClient.resume} from the plan the run was made with, for a
   * caller that kept the plan rather than the input. A plan is plain JSON, so
   * it can be stored when `onSubmitted` fires and read back after a restart; a
   * body that holds only a placeholder for an image still reads the output,
   * but prices it from the plan's projection. A request fal has no record of
   * is `REQUEST_NOT_FOUND`.
   */
  resumePlan: (
    plan: TaskPlan,
    requestId: string,
    onProgress?: TaskInput["onProgress"]
  ) => Promise<Result<TaskOutput, MotifError>>;
}

const MISSING_API_KEY = "MISSING_API_KEY";

/**
 * Whether `run` sends this plan through fal's queue: the Model always does, or
 * the caller asked for `onSubmitted`, or for `onProgress` on a generation Model.
 * Only a queued run has a request id to resume.
 */
export function runsQueued(
  plan: Pick<TaskPlan, "model" | "queued">,
  input: Pick<TaskInput, "onProgress" | "onSubmitted">
): boolean {
  return (
    plan.queued ||
    input.onSubmitted !== undefined ||
    (input.onProgress !== undefined &&
      MODELS[plan.model]?.type === "generation")
  );
}

function presentKey(value: string | undefined): string | undefined {
  return value === undefined || value === "" ? undefined : value;
}

/** fal's answers for a request it does not know or no longer keeps. */
const NOT_FOUND_STATUSES: ReadonlySet<number> = new Set([404, 410]);

const RIGGED_MESH_KEY = "rigged_character_glb";

/**
 * Output keys holding files, by the kind of Model, primary file first. A rig
 * request's rigged mesh is the file it asked for, so it leads.
 */
function outputKeysFor(
  model: string,
  body: Readonly<Record<string, unknown>>
): readonly string[] {
  if (isFalToolId(model)) {
    const keys: readonly string[] = FAL_TOOLS[model].outputKeys;
    return body.enable_rigging === true && keys.includes(RIGGED_MESH_KEY)
      ? [RIGGED_MESH_KEY, ...keys.filter((key) => key !== RIGGED_MESH_KEY)]
      : keys;
  }
  return MODELS[model]?.outputKeys ?? ["images"];
}

/** Width and height of every returned file that carries them. */
function outputDimensions(
  data: Record<string, unknown>,
  keys: readonly string[]
): OutputDimensions[] {
  return keys.flatMap((key) => {
    const value = data[key];
    const items: unknown[] = Array.isArray(value) ? value : [value];
    return items.flatMap((item) =>
      isRecord(item) &&
      typeof item.width === "number" &&
      typeof item.height === "number"
        ? [{ height: item.height, width: item.width }]
        : []
    );
  });
}

function falOutput(plan: TaskPlan, result: FalRequestResult): TaskOutput {
  const { data, requestId } = result;
  const keys = outputKeysFor(plan.model, plan.body);
  const urls = collectUrls(data, keys);
  const declared = isFalToolId(plan.model) ? FAL_TOOLS[plan.model] : undefined;
  const labels: OutputLabels =
    declared !== undefined && "outputLabels" in declared
      ? resolveOutputLabels(declared.outputLabels, plan.body, data)
      : {};
  const names = labelUrls(urls, labels);
  const files: TaskFile[] = urls.map(({ key, url }, index) => {
    const label = names[index];
    return label === undefined ? { key, url } : { key, label, url };
  });

  const fileKeys = new Set(
    keys.filter((key) => urlsFrom(data[key]).length > 0)
  );
  const rest = Object.fromEntries(
    Object.entries(data).filter(([key]) => !fileKeys.has(key))
  );

  const price = declared?.price ?? MODELS[plan.model]?.price;
  const measured =
    price === undefined
      ? undefined
      : measuredToolCost(price, outputDimensions(data, keys), plan.body);
  // What fal says it charged beats any rate. A rate the output can't measure,
  // such as per second or per token, keeps the plan's projection rather than
  // dropping to unknown.
  const cost =
    reportedCost(data) ??
    (measured === undefined || measured.usd === null ? plan.cost : measured);

  return {
    chosenBy: plan.chosenBy,
    cost,
    data: rest,
    endpoint: plan.endpoint,
    files,
    model: plan.model,
    ...(plan.mode !== undefined && { mode: plan.mode }),
    ...(plan.prompt !== undefined && { prompt: plan.prompt }),
    provider: plan.provider,
    raw: data,
    ...((requestId ?? "") !== "" && { requestId }),
    task: plan.task,
    tier: plan.tier,
  };
}

function taskStreamer(
  config: MotifClientConfig,
  plan: MotifClient["plan"],
  context: () => PlanContext
): MotifClient["stream"] {
  return async (task, input, options = {}) => {
    const apiKey = context().falKey;
    if (apiKey === undefined) {
      return err(
        new MotifError("FAL_KEY is not set.", 0, MISSING_API_KEY, undefined, {
          envVar: "FAL_KEY",
        })
      );
    }
    const planned = plan(task, input);
    if (planned.isErr()) {
      return err(planned.error);
    }
    return await streamTask(
      planned.value,
      apiKey,
      config.fetch ?? (async (url, init) => await globalThis.fetch(url, init)),
      input.ephemeral === true,
      { ...options, timeout: options.timeout ?? config.timeout }
    );
  };
}

function webhookUrlError(
  webhookUrl: string | undefined
): MotifError | undefined {
  if (webhookUrl === undefined) {
    return undefined;
  }
  try {
    if (new URL(webhookUrl).protocol === "https:") {
      return undefined;
    }
  } catch {
    // Handled by the shared error below.
  }
  return new MotifError(
    "webhookUrl must be a valid https:// URL.",
    0,
    INVALID_OPTION,
    undefined,
    { field: "webhookUrl" }
  );
}

/** Create the Task client. The key falls back to FAL_KEY. */
export function createMotif(config: MotifClientConfig = {}): MotifClient {
  function context(): PlanContext {
    return {
      falKey: presentKey(config.falKey ?? getFalKeyFromEnv()),
      pins: config.pins,
    };
  }

  function connection(): Result<FalConnection, MotifError> {
    const apiKey = presentKey(config.falKey ?? getFalKeyFromEnv());
    if (apiKey === undefined) {
      return err(
        new MotifError("FAL_KEY is not set.", 0, MISSING_API_KEY, undefined, {
          envVar: "FAL_KEY",
        })
      );
    }
    return ok(falConnection(apiKey, config));
  }

  function plan(
    task: TaskId,
    input: TaskInput,
    options?: PlanOptions
  ): Result<TaskPlan, MotifError> {
    return planTask(task, input, context(), options);
  }

  function prepareExecution(
    task: TaskId,
    input: TaskInput
  ): Result<
    {
      chosen: TaskPlan;
      fal: FalConnection;
      prepared: {
        body: Record<string, unknown>;
        endpoint: string;
        headers: Record<string, string>;
      };
    },
    MotifError
  > {
    const fal = connection();
    if (fal.isErr()) {
      return err(fal.error);
    }
    const planned = planTask(task, input, {
      falKey: fal.value.apiKey,
      pins: config.pins,
    });
    if (planned.isErr()) {
      return err(planned.error);
    }
    const chosen = planned.value;
    const headers: Record<string, string> =
      input.ephemeral === true ? { "X-Fal-Store-IO": "0" } : {};
    return ok({
      chosen,
      fal: fal.value,
      prepared: {
        body: chosen.body,
        endpoint: chosen.endpoint,
        headers,
      },
    });
  }

  async function run(
    task: TaskId,
    input: TaskInput
  ): Promise<Result<TaskOutput, MotifError>> {
    const ready = prepareExecution(task, input);
    if (ready.isErr()) {
      return err(ready.error);
    }
    const { chosen, fal, prepared } = ready.value;
    // Only fal's queue reports state or hands back a request id before the run
    // finishes. `onSubmitted` queues any Model; `onProgress` queues a generation
    // Model, and a tool Model without a queue runs synchronously and reports
    // nothing.
    const result = runsQueued(chosen, input)
      ? await runRequestQueued(
          fal,
          prepared,
          input.onProgress,
          input.onSubmitted
        )
      : await runRequest(fal, prepared);
    return result.map((value) => falOutput(chosen, value));
  }

  async function submit(
    task: TaskId,
    input: TaskInput,
    options: SubmitOptions = {}
  ): Promise<Result<SubmittedTask, MotifError>> {
    const badWebhook = webhookUrlError(options.webhookUrl);
    if (badWebhook !== undefined) {
      return err(badWebhook);
    }
    const ready = prepareExecution(task, input);
    if (ready.isErr()) {
      return err(ready.error);
    }
    const { chosen, fal, prepared } = ready.value;
    const job = await submitRequest(fal, prepared, options.webhookUrl);
    if (job.isErr()) {
      return err(job.error);
    }
    return ok({
      plan: chosen,
      requestId: job.value.requestId,
    });
  }

  function notFoundError(
    error: MotifError,
    endpoint: string,
    requestId: string
  ): MotifError {
    if (!NOT_FOUND_STATUSES.has(error.status)) {
      return error;
    }
    return new MotifError(
      `fal has no request ${requestId} on ${endpoint}: the id is wrong, it belongs to another endpoint, or fal no longer keeps its result`,
      error.status,
      REQUEST_NOT_FOUND,
      requestId,
      { endpoint, requestId }
    );
  }

  async function withQueuedPlan<T>(
    stored: TaskPlan,
    requestId: string,
    action: (
      fal: FalConnection,
      endpoint: string
    ) => Promise<Result<T, MotifError>>
  ): Promise<Result<T, MotifError>> {
    const fal = connection();
    if (fal.isErr()) {
      return err(fal.error);
    }
    const endpoint = queueAppPath(stored.endpoint);
    const result = await action(fal.value, endpoint);
    if (result.isErr()) {
      return err(notFoundError(result.error, endpoint, requestId));
    }
    return result;
  }

  async function status(
    stored: TaskPlan,
    requestId: string
  ): Promise<Result<TaskStatus, MotifError>> {
    return await withQueuedPlan(
      stored,
      requestId,
      async (fal, endpoint) => await getJobStatus(fal, endpoint, requestId)
    );
  }

  async function collect(
    stored: TaskPlan,
    requestId: string
  ): Promise<Result<TaskOutput, MotifError>> {
    const fetched = await withQueuedPlan(
      stored,
      requestId,
      async (fal, endpoint) => await getJobResult(fal, { endpoint, requestId })
    );
    if (fetched.isErr()) {
      return err(fetched.error);
    }
    return ok(falOutput(stored, { data: fetched.value, requestId }));
  }

  async function resumePlan(
    stored: TaskPlan,
    requestId: string,
    onProgress?: TaskInput["onProgress"]
  ): Promise<Result<TaskOutput, MotifError>> {
    const result = await withQueuedPlan(
      stored,
      requestId,
      async (fal, endpoint) =>
        await awaitQueuedRequest(fal, { endpoint, requestId }, onProgress)
    );
    if (result.isErr()) {
      return err(result.error);
    }
    return ok(falOutput(stored, result.value));
  }

  async function resume(
    task: TaskId,
    input: TaskInput,
    requestId: string
  ): Promise<Result<TaskOutput, MotifError>> {
    const planned = plan(task, input);
    if (planned.isErr()) {
      return err(planned.error);
    }
    return await resumePlan(planned.value, requestId, input.onProgress);
  }

  const tasks = {
    animate: async (input) => await run("animate", input),
    ask: async (input) => await run("ask", input),
    cutout: async (input) => await run("cutout", input),
    erase: async (input) => await run("erase", input),
    generate: async (input) => await run("generate", input),
    layers: async (input) => await run("layers", input),
    map: async (input) => await run("map", input),
    material: async (input) => await run("material", input),
    mesh: async (input) => await run("mesh", input),
    reframe: async (input) => await run("reframe", input),
    relight: async (input) => await run("relight", input),
    restore: async (input) => await run("restore", input),
    restyle: async (input) => await run("restyle", input),
    segment: async (input) => await run("segment", input),
    tile: async (input) => await run("tile", input),
    "try-on": async (input) => await run("try-on", input),
    upscale: async (input) => await run("upscale", input),
    vary: async (input) => await run("vary", input),
    vectorize: async (input) => await run("vectorize", input),
  } satisfies Record<TaskId, TaskFunction>;

  return {
    ...tasks,
    collect,
    async deletePayloads(requestId) {
      const fal = connection();
      return fal.isErr()
        ? err(fal.error)
        : await deletePayloads(fal.value, requestId);
    },
    plan,
    resume,
    resumePlan,
    run,
    status,
    stream: taskStreamer(config, plan, context),
    submit,
    async upload(bytes, contentType, fileName) {
      const fal = connection();
      return fal.isErr()
        ? err(fal.error)
        : await uploadToFalCdn(fal.value, bytes, {
            contentType,
            fileName: fileName ?? "upload",
          });
    },
  };
}
