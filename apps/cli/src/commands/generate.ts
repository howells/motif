/**
 * generate and vary: run the generate or vary Task through the SDK client,
 * then save every image, record history and emit.
 *
 * Security posture: the agent is not a trusted operator.
 * All inputs are validated. Output paths must stay inside the git root (or CWD outside a repo).
 * Use --dry-run before mutating commands.
 */

import { resolve } from "node:path";

import {
  enrichPrompt,
  formatCost,
  getLook,
  promptWarnings,
  runsQueued,
} from "@howells/motif-sdk";
import type {
  AspectRatio,
  CreativeDirection,
  MotifClient,
  PromptWarning,
  Resolution,
  TaskInput,
  TaskOutput,
  TaskPlan,
} from "@howells/motif-sdk";
import chalk from "chalk";
import ora from "ora";

import { submitAsyncRun } from "../utils/async-submit";
import type { CliOptions, StdinPayload } from "../utils/cli-types";
import { loadHistory } from "../utils/config";
import type { MotifConfig } from "../utils/config";
import { costFields, formatRunCost, formatWindow } from "../utils/cost";
import { resolveCreativeDirection } from "../utils/creative";
import {
  exitIfNotRecorded,
  exitIfNotSaved,
  handleError,
  validateOption,
} from "../utils/errors";
import {
  OUTPUT_FORMATS,
  resolveEditPaths,
  resolveSize,
} from "../utils/generate-options";
import { generateFilename, withExtension } from "../utils/image";
import {
  parseIntegerOption,
  validateEnumOption,
  validateOutputPath,
} from "../utils/input";
import {
  imageSource,
  imageSources,
  motifClient,
  planForOutput,
  redactDataUrls,
} from "../utils/motif-client";
import { emit, isStructured, savedLine } from "../utils/output";
import type { EmitOptions } from "../utils/output";
import { openAfterRun, prepareOutput } from "../utils/output-files";
import {
  forgetPendingRun,
  pendingRun,
  trackSubmission,
} from "../utils/pending-runs";
import {
  exitAfterRunFailed,
  exitTaskError,
  taskFields,
} from "../utils/task-model";
import { firstText, hasText } from "../utils/text";
import {
  deleteEphemeralPayloads,
  exitIfTransparencyMissing,
  saveGeneratedImages,
} from "./save-images";
import type { SaveResult } from "./save-images";
import { commonInput } from "./verbs/shared";

/** The human report of a save: a line per file, then the session's spend. */
async function printSaved(saved: SaveResult): Promise<void> {
  for (const image of saved.images) {
    console.log(savedLine(image));
  }

  if (saved.historyRecorded) {
    const { totalCost } = await loadHistory();
    console.log(
      chalk.dim(
        `\nSession: ${formatWindow(totalCost, "session")} | Today: ${formatWindow(totalCost, "today")}`
      )
    );
  }
}

/** Print prompt warnings in yellow for human output. */
function printPromptWarnings(warnings: readonly PromptWarning[]): void {
  for (const warning of warnings) {
    console.log(chalk.yellow(`Warning (${warning.rule}): ${warning.message}`));
  }
}

/**
 * What a generate or vary run needs after fal has answered: where the files
 * go and what history and the report say. It stores no image bytes, so it is
 * kept in the run's pending record and `motif resume` finishes the run from it.
 */
export interface GenerationContext {
  command: "generate" | "vary";
  task: "generate" | "vary";
  aspect: AspectRatio;
  resolution: Resolution;
  numImages: number;
  outputPath: string;
  /** Whether `-o` named the path; only then does its extension pick a format. */
  explicitOutput: boolean;
  basePrompt: string;
  creative?: CreativeDirection;
  editPaths?: string[];
  warnings: readonly PromptWarning[];
  ephemeral: boolean;
  open: boolean;
  transparent: boolean;
  /** Fields added to every JSON result, e.g. vary's `varyModel`. */
  extra?: Record<string, unknown>;
}

/** Everything a generate or vary run needs once its flags are read. */
export interface GenerationRun extends GenerationContext {
  async?: boolean;
  dryRun: boolean;
  input: TaskInput;
}

function generationFields(
  plan: TaskPlan | TaskOutput
): Record<string, unknown> {
  return { ...taskFields(plan), provider: plan.provider };
}

function creativeFields(run: GenerationContext): Record<string, unknown> {
  if (run.creative === undefined) {
    return {};
  }

  const { creative } = run;
  const enriched = enrichPrompt({ creative, prompt: run.basePrompt });

  return { basePrompt: enriched.basePrompt, creative: enriched.creative };
}

function printDryRun(run: GenerationContext, plan: TaskPlan): void {
  console.log(chalk.bold("\nDry run: no API call made\n"));
  console.log(`  Tier:   ${plan.tier}`);
  console.log(`  Aspect: ${run.aspect} | Resolution: ${run.resolution}`);
  console.log(`  Images: ${run.numImages}`);
  console.log(`  Output: ${chalk.dim(run.outputPath)}`);
  console.log(`  Cost:   ${chalk.yellow(formatCost(plan.cost.usd))}`);
  printPromptWarnings(run.warnings);

  if (run.ephemeral) {
    console.log("  Remote files: deleted from fal after download");
  }

  if (run.editPaths) {
    console.log(`  Edit:   ${chalk.dim(run.editPaths.join(", "))}`);
  }
}

function printStart(run: GenerationContext, plan: TaskPlan): void {
  const prompt = plan.prompt ?? run.basePrompt;
  console.log(
    chalk.bold(`\n${run.task === "vary" ? "Varying" : "Generating"}`)
  );
  console.log(`Aspect: ${run.aspect} | Resolution: ${run.resolution}`);
  console.log(
    `Prompt: ${chalk.dim(prompt.slice(0, 80))}${prompt.length > 80 ? "..." : ""}`
  );
  console.log(`Estimated cost: ${chalk.yellow(formatCost(plan.cost.usd))}`);
  printPromptWarnings(run.warnings);

  if (run.editPaths) {
    console.log(`References: ${chalk.dim(run.editPaths.join(", "))}`);
  }
}

/** Plan, then dry-run or run, save, record and emit. */
export async function runGeneration(
  full: GenerationRun,
  config: MotifConfig,
  emitOpts: EmitOptions
): Promise<void> {
  const { async: runAsync = false, dryRun, input: requested, ...run } = full;

  if (runAsync && run.ephemeral) {
    handleError(
      new Error(
        "--async cannot be combined with --ephemeral: ephemeral runs cannot be collected later with motif resume"
      ),
      "INVALID_OPTION",
      emitOpts.format
    );
  }

  const client = motifClient(config);

  const planned = planForOutput(
    client,
    run.task,
    requested,
    run.explicitOutput ? run.outputPath : undefined,
    dryRun
  );

  if (planned.isErr()) {
    exitTaskError(planned.error, emitOpts.format, { task: run.task });
  }

  const { input, plan } = planned.value;

  if (dryRun) {
    emit(
      {
        dryRun: true,
        command: run.command,
        ...generationFields(plan),
        ...run.extra,
        prompt: plan.prompt,
        warnings: run.warnings,
        ...creativeFields(run),
        aspect: run.aspect,
        resolution: run.resolution,
        size: plan.size,
        numImages: run.numImages,
        output: run.outputPath,
        editImages: run.editPaths,
        transparent: run.transparent,
        ephemeral: run.ephemeral,
        historyRecorded: !run.ephemeral,
        storeIo: !run.ephemeral,
        request: redactDataUrls(plan.body),
        valid: true,
      },
      emitOpts
    );

    if (!isStructured(emitOpts.format)) {
      printDryRun(run, plan);
    }

    return;
  }

  // Spending comes last: a history file that cannot be used must fail before
  // fal bills anything, not after.
  if (!run.ephemeral) {
    await loadHistory();
  }

  await prepareOutput(run.outputPath, "file", emitOpts.format);

  if (runAsync) {
    await submitAsyncRun(
      client,
      {
        command: run.command,
        input,
        output: resolve(run.outputPath),
        pipeline: "generation",
        plan,
        storedRun: { ...run, outputPath: resolve(run.outputPath) },
        task: run.task,
      },
      emitOpts
    );

    return;
  }

  if (!isStructured(emitOpts.format)) {
    printStart(run, plan);
  }

  const spinner = isStructured(emitOpts.format)
    ? null
    : ora("Generating...").start();

  const onProgress = (status: string) => {
    if (spinner) {
      spinner.text = `Generating... ${status}`;
    }
  };

  const pending = trackSubmission((requestId) =>
    run.ephemeral || !runsQueued(plan, { onProgress })
      ? undefined
      : pendingRun(requestId, run.command, plan, "generation", {
          ...run,
          outputPath: resolve(run.outputPath),
        })
  );

  const ran = await client.run(run.task, {
    ...input,
    onProgress,
    ...(!run.ephemeral &&
      runsQueued(plan, { onProgress }) && { onSubmitted: pending.onSubmitted }),
  });

  if (ran.isErr()) {
    spinner?.fail("Generation failed");
    exitTaskError(ran.error, emitOpts.format, {
      model: plan.model,
      pending: await pending.written(),
      task: run.task,
    });
  }

  spinner?.succeed("Generated");
  await finishGeneration(run, ran.value, client, emitOpts);
}

/**
 * Save, record and report what a generate or vary run returned: the tail of
 * a run, and of `motif resume`, so the two cannot differ.
 */
export async function finishGeneration(
  run: GenerationContext,
  output: TaskOutput,
  client: MotifClient,
  emitOpts: EmitOptions
): Promise<void> {
  try {
    if (output.files.length === 0) {
      throw new Error(`${run.task} returned no images`);
    }

    const saved = await saveGeneratedImages(
      output.files,
      run.outputPath,
      {
        aspect: run.aspect,
        cost: output.cost,
        editPaths: run.editPaths,
        lens: run.creative?.lens,
        look: run.creative?.look,
        model: output.model,
        mood: run.creative?.mood,
        shot: run.creative?.shot,
        prompt: output.prompt ?? run.basePrompt,
        requireTransparency: run.transparent,
        resolution: run.resolution,
      },
      !run.ephemeral
    );

    forgetPendingRun(output.requestId);

    if (!isStructured(emitOpts.format)) {
      console.log(
        `Cost: ${chalk.yellow(formatRunCost(costFields(output.cost)))}`
      );
      await printSaved(saved);
    }

    openAfterRun(saved.images[0]?.path, run.open);

    const { payloadDeleteError, payloadsDeleted } = run.ephemeral
      ? await deleteEphemeralPayloads(client, output.requestId, emitOpts.format)
      : { payloadDeleteError: undefined, payloadsDeleted: false };

    emit(
      {
        command: run.command,
        ...saved,
        ...generationFields(output),
        ...run.extra,
        ephemeral: run.ephemeral,
        requestId: output.requestId,
        ...(run.ephemeral && { payloadsDeleted, storeIo: false }),
        ...(hasText(payloadDeleteError) && { payloadDeleteError }),
        prompt: output.prompt,
        warnings: run.warnings,
        ...creativeFields(run),
        aspect: run.aspect,
        resolution: run.resolution,
        numImages: run.numImages,
      },
      emitOpts
    );
    exitIfNotSaved(
      saved.failed ?? [],
      { model: output.model, requestId: output.requestId, task: run.task },
      emitOpts.format
    );
    exitIfNotRecorded(saved.historyFailure, emitOpts.format);
  } catch (error) {
    exitIfTransparencyMissing(error, emitOpts.format);
    exitAfterRunFailed(
      error,
      { model: output.model, task: run.task },
      emitOpts.format
    );
  }
}

function generationSettings(
  prompt: string,
  options: CliOptions,
  stdinData: StdinPayload | null,
  config: MotifConfig,
  emitOpts: EmitOptions
) {
  const creative = resolveCreativeDirection(options, stdinData?.creative);

  const creativeResult = creative
    ? validateOption(emitOpts.format, () => enrichPrompt({ creative, prompt }))
    : undefined;

  const look = hasText(creative?.look) ? getLook(creative.look) : undefined;
  // Advisory only, and checked against the caller's own words.
  const editFiles = options.edit ?? stdinData?.editImages;

  const warnings = promptWarnings(creativeResult?.basePrompt ?? prompt, {
    editing: (editFiles ?? []).length > 0,
  });

  const { aspect, request, resolution } = validateOption(emitOpts.format, () =>
    resolveSize(options, stdinData, {
      aspect: config.defaultAspect,
      lookAspect: look?.aspect,
      resolution: config.defaultResolution,
    })
  );

  const numImages = validateOption(emitOpts.format, () =>
    parseIntegerOption(stdinData?.numImages ?? options.num ?? 1, "num images", {
      min: 1,
    })
  );

  return {
    aspect,
    creative,
    editFiles,
    numImages,
    request,
    resolution,
    warnings,
  };
}

function generationOutput(
  options: CliOptions,
  stdinData: StdinPayload | null,
  emitOpts: EmitOptions
) {
  const rawOutput = firstText(options.output, stdinData?.output);
  let outputPath: string;

  try {
    outputPath = hasText(rawOutput)
      ? validateOutputPath(rawOutput)
      : generateFilename();
  } catch (error) {
    handleError(error, "INVALID_OUTPUT_PATH", emitOpts.format);
  }

  const seed = validateOption(emitOpts.format, () =>
    options.seed !== undefined || stdinData?.seed !== undefined
      ? parseIntegerOption(options.seed ?? stdinData?.seed ?? 0, "seed")
      : undefined
  );

  const outputFormat = validateOption(emitOpts.format, () =>
    hasText(options.outputFormat) || hasText(stdinData?.outputFormat)
      ? validateEnumOption(
          options.outputFormat ?? stdinData?.outputFormat ?? "",
          OUTPUT_FORMATS,
          "output format"
        )
      : undefined
  );

  if (!hasText(rawOutput) && outputFormat !== undefined) {
    outputPath = withExtension(
      outputPath,
      outputFormat === "jpeg" ? ".jpg" : `.${outputFormat}`
    );
  }

  return { outputFormat, outputPath, rawOutput, seed };
}

function creativeOptions(creative: CreativeDirection | undefined): TaskInput {
  return {
    ...(hasText(creative?.look) && { look: creative.look }),
    ...(hasText(creative?.shot) && { shot: creative.shot }),
    ...(hasText(creative?.lens) && { lens: creative.lens }),
    ...(hasText(creative?.mood) && { mood: creative.mood }),
  };
}

async function editSources(
  paths: readonly string[] | undefined,
  options: CliOptions,
  stdinData: StdinPayload | null,
  emitOpts: EmitOptions
) {
  const mask = options.mask ?? stdinData?.maskImageUrl;
  const markup = options.markup ?? stdinData?.markupImageUrl;

  // Read independent files together, but report failures in argument order.
  const [references, maskImage, markupImage] = await Promise.allSettled([
    paths === undefined ? undefined : imageSources(paths),
    hasText(mask) ? imageSource(mask) : undefined,
    hasText(markup) ? imageSource(markup) : undefined,
  ]);

  if (references.status === "rejected") {
    handleError(references.reason, "INVALID_EDIT_PATH", emitOpts.format);
  }

  if (maskImage.status === "rejected") {
    handleError(maskImage.reason, "INVALID_EDIT_PATH", emitOpts.format);
  }

  if (markupImage.status === "rejected") {
    handleError(markupImage.reason, "INVALID_EDIT_PATH", emitOpts.format);
  }

  return {
    references: references.value,
    mask: maskImage.value,
    markup: markupImage.value,
  };
}

export async function generateImage(
  prompt: string,
  options: CliOptions,
  stdinData: StdinPayload | null,
  config: MotifConfig,
  emitOpts: EmitOptions
): Promise<void> {
  const {
    aspect,
    creative,
    editFiles,
    numImages,
    request,
    resolution,
    warnings,
  } = generationSettings(prompt, options, stdinData, config, emitOpts);

  const { outputFormat, outputPath, rawOutput, seed } = generationOutput(
    options,
    stdinData,
    emitOpts
  );

  const transparent = (options.transparent ?? stdinData?.transparent) === true;
  const ephemeral = (options.ephemeral ?? stdinData?.ephemeral) === true;
  const editPaths = resolveEditPaths(editFiles, emitOpts.format);

  const { references, mask, markup } = await editSources(
    editPaths,
    options,
    stdinData,
    emitOpts
  );

  const common = commonInput(
    {
      model: firstText(options.model, stdinData?.model),
      param: options.param,
      tier: firstText(options.tier, stdinData?.tier),
    },
    emitOpts.format
  );

  const input: TaskInput = {
    ...common,
    prompt,
    ...request,
    ...(numImages > 1 && { count: numImages }),
    ...(seed !== undefined && { seed }),
    ...(outputFormat !== undefined && { outputFormat }),
    ...(transparent && { transparent }),
    ...(references !== undefined && { references }),
    ...(mask !== undefined && { mask }),
    ...(markup !== undefined && { markup }),
    ...creativeOptions(creative),
    ...(ephemeral && { ephemeral }),
  };

  await runGeneration(
    {
      aspect,
      async: options.async === true || stdinData?.async === true,
      basePrompt: prompt,
      command: "generate",
      creative,
      dryRun: options.dryRun === true,
      editPaths,
      ephemeral,
      explicitOutput: hasText(rawOutput),
      input,
      open: options.open === true || stdinData?.open === true,
      numImages,
      outputPath,
      resolution,
      task: "generate",
      transparent,
      warnings,
    },
    config,
    emitOpts
  );
}
