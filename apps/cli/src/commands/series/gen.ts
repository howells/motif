/** `motif series gen`: one or more images in a Series' style. */

import { basename } from "node:path";

import {
  ASPECT_RATIOS,
  enrichPrompt,
  formatCost,
  RESOLUTIONS,
  sanitizePrompt,
} from "@howells/motif-sdk";
import chalk from "chalk";
import ora from "ora";

import { loadConfig, loadHistory } from "../../utils/config";
import { costFields, formatRunCost } from "../../utils/cost";
import {
  exitForErrorCode,
  exitIfNotRecorded,
  exitIfNotSaved,
  handleError,
  recordingFailure,
  validateOption,
} from "../../utils/errors";
import {
  parseIntegerOption,
  validateEnumOption,
  validateOutputPath,
  validateResourceId,
} from "../../utils/input";
import {
  imageSources,
  motifClient,
  planForOutput,
  redactDataUrls,
} from "../../utils/motif-client";
import { emit, emitError, isStructured, savedLine } from "../../utils/output";
import type { EmitOptions } from "../../utils/output";
import { openAfterRun, prepareOutput } from "../../utils/output-files";
import {
  buildSeriesPrompt,
  loadSeries,
  recordOutput,
  resolveRefs,
  seriesOutputsDir,
  slugify,
} from "../../utils/series";
import type { SeriesConfig } from "../../utils/series";
import { exitTaskError, identityFields } from "../../utils/task-model";
import { hasText } from "../../utils/text";
import { saveGeneratedImages } from "../save-images";
import {
  runSeriesTask,
  sentSize,
  seriesCreativeDirection,
  seriesInput,
} from "./shared";

interface SeriesGenerateOptions {
  aspect?: string;
  dryRun?: boolean;
  lens?: string;
  look?: string;
  model?: string;
  mood?: string | false;
  open?: boolean;
  num?: string;
  output?: string;
  refs?: string;
  resolution?: string;
  shot?: string;
}

function generationSettings(
  slug: string,
  opts: SeriesGenerateOptions,
  config: SeriesConfig,
  sanitized: string,
  emitOpts: EmitOptions
) {
  if (hasText(opts.model)) {
    validateOption(emitOpts.format, () => {
      validateResourceId(opts.model ?? "", "model");
    });
  }

  const aspect = hasText(opts.aspect)
    ? validateOption(emitOpts.format, () =>
        validateEnumOption(opts.aspect ?? "", ASPECT_RATIOS, "aspect")
      )
    : config.defaultAspect;

  const resolution = hasText(opts.resolution)
    ? validateOption(emitOpts.format, () =>
        validateEnumOption(opts.resolution ?? "", RESOLUTIONS, "resolution")
      )
    : config.defaultResolution;

  const numImages = validateOption(emitOpts.format, () =>
    parseIntegerOption(opts.num ?? "1", "num images", { min: 1 })
  );

  const outputDir = seriesOutputsDir(slug);
  const outputNum = String(config.outputs.length + 1).padStart(3, "0");

  const outputFilename = hasText(opts.output)
    ? opts.output
    : `${outputNum}-${slugify(sanitized.slice(0, 40))}.png`;

  let outputPath: string;

  try {
    outputPath = hasText(opts.output)
      ? validateOutputPath(opts.output)
      : `${outputDir}/${outputFilename}`;
  } catch (error) {
    handleError(error, "INVALID_OUTPUT_PATH", emitOpts.format);
  }

  return { aspect, numImages, outputFilename, outputPath, resolution };
}

async function prepareGeneration(
  config: SeriesConfig,
  slug: string,
  prompt: string,
  opts: SeriesGenerateOptions,
  emitOpts: EmitOptions
) {
  const appConfig = await loadConfig();

  const sanitized = sanitizePrompt(prompt);

  if (!sanitized) {
    emitError(
      { code: "EMPTY_PROMPT", message: "Prompt is empty after sanitization" },
      emitOpts.format
    );
    exitForErrorCode("EMPTY_PROMPT");
  }

  const creative = seriesCreativeDirection(opts, config);

  const creativeResult = creative
    ? validateOption(emitOpts.format, () =>
        enrichPrompt({ creative, prompt: sanitized })
      )
    : undefined;

  const requestPrompt = creativeResult?.prompt ?? sanitized;

  // The style prefix and the scene; the SDK appends the Look, Shot, Lens and Mood.
  const basePrompt = buildSeriesPrompt(config, sanitized);

  // Resolve which reference images to include
  const refTags = opts.refs?.split(",").map((t) => t.trim());
  const refPaths = resolveRefs(config, refTags);
  const settings = generationSettings(slug, opts, config, sanitized, emitOpts);
  const { aspect, numImages, resolution } = settings;

  let references: string[];

  try {
    references = await imageSources(refPaths);
  } catch (error) {
    handleError(error, "INVALID_IMAGE_PATH", emitOpts.format);
  }

  const dryRun = opts.dryRun === true;
  const client = motifClient(appConfig);

  const rawInput = seriesInput({
    count: numImages,
    creative,
    model: opts.model,
    prompt: basePrompt,
    references,
    size: sentSize(opts, { aspect, resolution }),
  });

  const planned = planForOutput(
    client,
    "generate",
    rawInput,
    opts.output,
    dryRun
  );

  if (planned.isErr()) {
    exitTaskError(planned.error, emitOpts.format, { task: "generate" });
  }

  const { input, plan } = planned.value;
  const fullPrompt = plan.prompt ?? basePrompt;
  const cost = plan.cost.usd;

  return {
    ...settings,
    client,
    config,
    cost,
    creative,
    creativeResult,
    dryRun,
    fullPrompt,
    input,
    plan,
    refPaths,
    refTags,
    requestPrompt,
    sanitized,
    slug,
  };
}

type PreparedGeneration = Awaited<ReturnType<typeof prepareGeneration>>;

function previewGeneration(
  run: PreparedGeneration,
  emitOpts: EmitOptions
): void {
  const {
    aspect,
    config,
    cost,
    creativeResult,
    fullPrompt,
    numImages,
    plan,
    refPaths,
    refTags,
    requestPrompt,
    resolution,
    sanitized,
    slug,
  } = run;

  const dryResult = {
    dryRun: true,
    command: "series-generate",
    series: slug,
    prompt: fullPrompt,
    scenePrompt: sanitized,
    enrichedScenePrompt: requestPrompt,
    stylePrompt: config.stylePrompt,
    ...identityFields(plan),
    provider: plan.provider,
    aspect,
    resolution,
    size: plan.size,
    numImages,
    refs: refPaths,
    refTags: refTags ?? config.refs.map((r) => r.tag),
    estimatedCost: cost,
    costBasis: plan.cost.basis,
    request: redactDataUrls(plan.body),
    ...(creativeResult && {
      creative: creativeResult.creative,
    }),
    valid: true,
  };

  emit(dryResult, emitOpts);

  if (!isStructured(emitOpts.format)) {
    console.log(chalk.bold(`\nDry run: series ${config.name}\n`));
    console.log(`  Style:   ${chalk.dim(config.stylePrompt || "(none)")}`);
    console.log(`  Scene:   ${chalk.dim(sanitized.slice(0, 80))}`);
    console.log(`  Full:    ${chalk.dim(fullPrompt.slice(0, 100))}...`);
    const refWord = refPaths.length === 1 ? "image" : "images";
    console.log(`  Refs:    ${refPaths.length} ${refWord}`);
    console.log(`  Cost:    ${chalk.yellow(formatCost(cost))}`);
  }
}

async function executeGeneration(
  run: PreparedGeneration,
  open: boolean | undefined,
  emitOpts: EmitOptions
): Promise<void> {
  const {
    aspect,
    client,
    config,
    cost,
    creative,
    creativeResult,
    fullPrompt,
    input,
    outputFilename,
    outputPath,
    plan,
    refPaths,
    refTags,
    requestPrompt,
    resolution,
    sanitized,
    slug,
  } = run;

  const { lens, look, mood, shot } = creative ?? {};
  // -- Generate --
  // Spending comes last: a history file that cannot be used must fail
  // before fal bills anything, not after.
  await loadHistory();
  await prepareOutput(outputPath, "file", emitOpts.format);

  if (!isStructured(emitOpts.format)) {
    console.log(chalk.bold(`\nSeries: ${config.name}`));
    console.log(`Refs: ${refPaths.length}`);
    console.log(`Prompt: ${chalk.dim(fullPrompt.slice(0, 100))}...`);
    console.log(`Estimated cost: ${chalk.yellow(formatCost(cost))}`);
  }

  const spinner = isStructured(emitOpts.format)
    ? null
    : ora("Generating...").start();

  const result = await runSeriesTask(client, input, emitOpts, {
    command: "series-generate",
    outputPath,
    plan,
    spinner,
  });

  if (result.files.length === 0) {
    spinner?.fail("Generation returned no images");
    throw new Error("Series generate returned no images");
  }

  spinner?.succeed("Generated");

  const saved = await saveGeneratedImages(result.files, outputPath, {
    aspect,
    cost: result.cost,
    lens,
    look,
    model: result.model,
    mood,
    prompt: result.prompt ?? fullPrompt,
    resolution,
    shot,
  });

  if (!isStructured(emitOpts.format)) {
    console.log(
      `Cost: ${chalk.yellow(formatRunCost(costFields(result.cost)))}`
    );

    for (const image of saved.images) {
      console.log(savedLine(image));
    }
  }

  // Record in series history
  const seriesFailure = await recordingFailure(async () => {
    await recordOutput(slug, {
      aspect,
      ...costFields(result.cost),
      filename: basename(saved.images[0]?.path ?? outputFilename),
      model: result.model,
      prompt: result.prompt ?? fullPrompt,
      refsUsed: refTags ?? config.refs.map((r) => r.tag),
      resolution,
      timestamp: new Date().toISOString(),
    });
  });

  const failure = saved.historyFailure ?? seriesFailure;

  if (isStructured(emitOpts.format)) {
    emit(
      {
        command: "series-generate",
        series: slug,
        prompt: result.prompt ?? fullPrompt,
        scenePrompt: sanitized,
        enrichedScenePrompt: requestPrompt,
        ...identityFields(result),
        aspect,
        resolution,
        images: saved.images.map(({ height, path, size, width }) => ({
          height,
          path,
          size,
          width,
        })),
        ...costFields(result.cost),
        ...(creativeResult && {
          creative: creativeResult.creative,
        }),
        outputIndex: config.outputs.length + 1,
        requestId: result.requestId,
        ...(saved.failed !== undefined && { failed: saved.failed }),
        ...(failure !== undefined && {
          historyFailure: failure,
          historyRecorded: false,
        }),
      },
      emitOpts
    );
  }

  openAfterRun(saved.images[0]?.path, open);
  exitIfNotSaved(
    saved.failed ?? [],
    { model: result.model, requestId: result.requestId, task: "generate" },
    emitOpts.format
  );
  exitIfNotRecorded(failure, emitOpts.format);
}

export async function cmdGenerate(
  slug: string,
  prompt: string,
  opts: SeriesGenerateOptions,
  emitOpts: EmitOptions
): Promise<void> {
  try {
    const config = await loadSeries(slug);
    const run = await prepareGeneration(config, slug, prompt, opts, emitOpts);

    if (run.dryRun) {
      previewGeneration(run, emitOpts);

      return;
    }

    await executeGeneration(run, opts.open, emitOpts);
  } catch (error) {
    handleError(error, "SERIES_GENERATE_FAILED", emitOpts.format);
  }
}
