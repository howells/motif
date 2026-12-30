/** `motif series run`: a themed set of scenes, each generated in the one Series' style. */

import { basename } from "node:path";

import {
  ASPECT_RATIOS,
  enrichPrompt,
  formatCost,
  modelProfile,
  RESOLUTIONS,
  sanitizePrompt,
  TIERS,
} from "@howells/motif-sdk";
import type { ResolvedCost, TaskOutput } from "@howells/motif-sdk";
import chalk from "chalk";
import ora from "ora";

import { loadConfig, loadHistory } from "../../utils/config";
import { costFields, formatTotal } from "../../utils/cost";
import {
  exitForErrorCode,
  exitIfNotRecorded,
  exitIfNotSaved,
  handleError,
  recordingFailure,
  validateOption,
} from "../../utils/errors";
import type { RecordingFailure } from "../../utils/errors";
import {
  parseIntegerOption,
  validateEnumOption,
  validateResourceId,
} from "../../utils/input";
import {
  imageSource,
  imageSources,
  motifClient,
} from "../../utils/motif-client";
import { emit, emitError, isStructured } from "../../utils/output";
import type { EmitOptions } from "../../utils/output";
import { openAfterRun, prepareOutput } from "../../utils/output-files";
import type { FailedFile } from "../../utils/output-files";
import {
  loadSeries,
  recordOutput,
  resolveRefs,
  seriesOutputsDir,
  slugify,
} from "../../utils/series";
import { exitTaskError, identityFields } from "../../utils/task-model";
import { hasText } from "../../utils/text";
import { saveGeneratedImages } from "../save-images";
import {
  buildSeriesRunScenes,
  buildSeriesRunStylePrompt,
  loadOrCreateRunSeries,
  SERIES_RUN_MAX_COUNT,
} from "./scenes";
import {
  anchoredSize,
  PLANNING_ANCHOR,
  planScenes,
  runSeriesTask,
  sentSize,
  seriesCreativeDirection,
  seriesInput,
  splitRefTags,
} from "./shared";

/** Retain the breakdown if even one scene has no dollar amount. */
function seriesCost(scenes: readonly ResolvedCost[]) {
  const costs = { measured: 0, projected: 0, unknown: 0 };

  for (const scene of scenes) {
    if (scene.usd === null || scene.basis === "unknown") {
      costs.unknown += 1;
    } else {
      costs[scene.basis] += scene.usd;
    }
  }

  const cost = costs.unknown > 0 ? null : costs.measured + costs.projected;

  const costBasis =
    cost === null
      ? "unknown"
      : scenes.some((scene) => scene.basis === "projected")
        ? "projected"
        : "measured";

  return { cost, costBasis, costs };
}

interface SeriesRunOptions {
  aspect?: string;
  count?: string;
  dryRun?: boolean;
  lens?: string;
  look?: string;
  model?: string;
  mood?: string | false;
  open?: boolean;
  refs?: string;
  resolution?: string;
  series?: string;
  shot?: string;
  style?: string;
  tier?: string;
}

async function seriesSettings(
  theme: string,
  opts: SeriesRunOptions,
  emitOpts: EmitOptions
) {
  const sanitizedTheme = sanitizePrompt(theme);

  if (!sanitizedTheme) {
    emitError(
      { code: "EMPTY_PROMPT", message: "Theme is empty after sanitization" },
      emitOpts.format
    );
    exitForErrorCode("EMPTY_PROMPT");
  }

  const existingSeries = hasText(opts.series)
    ? await loadSeries(opts.series)
    : null;

  if (hasText(opts.model)) {
    validateOption(emitOpts.format, () => {
      validateResourceId(opts.model ?? "", "model");
    });
  }

  const count = validateOption(emitOpts.format, () =>
    parseIntegerOption(opts.count ?? "4", "series run count", {
      max: SERIES_RUN_MAX_COUNT,
      min: 1,
    })
  );

  const aspect = hasText(opts.aspect)
    ? validateOption(emitOpts.format, () =>
        validateEnumOption(opts.aspect ?? "", ASPECT_RATIOS, "aspect")
      )
    : (existingSeries?.defaultAspect ?? "1:1");

  const resolution = hasText(opts.resolution)
    ? validateOption(emitOpts.format, () =>
        validateEnumOption(opts.resolution ?? "", RESOLUTIONS, "resolution")
      )
    : (existingSeries?.defaultResolution ?? "2K");

  const tier = hasText(opts.tier)
    ? validateOption(emitOpts.format, () =>
        validateEnumOption(opts.tier ?? "", TIERS, "tier")
      )
    : undefined;

  return { aspect, count, existingSeries, resolution, sanitizedTheme, tier };
}

async function prepareSeriesRun(
  theme: string,
  opts: SeriesRunOptions,
  emitOpts: EmitOptions
) {
  const settings = await seriesSettings(theme, opts, emitOpts);

  const { aspect, count, existingSeries, resolution, sanitizedTheme, tier } =
    settings;

  const stylePrompt =
    opts.style ??
    existingSeries?.stylePrompt ??
    buildSeriesRunStylePrompt(sanitizedTheme);

  const refTags = splitRefTags(opts.refs);
  const refPaths = existingSeries ? resolveRefs(existingSeries, refTags) : [];
  const creative = seriesCreativeDirection(opts, existingSeries);
  const appConfig = await loadConfig();
  const dryRun = opts.dryRun === true;
  const client = motifClient(appConfig);

  // The style and the scene; the SDK appends the Look, Shot, Lens and Mood.
  const withStyle = (prompt: string) =>
    stylePrompt ? `${stylePrompt}. ${prompt}` : prompt;

  const scenes = buildSeriesRunScenes(sanitizedTheme, count).map(
    (baseScene) => {
      const enriched = creative
        ? validateOption(emitOpts.format, () =>
            enrichPrompt({ creative, prompt: baseScene })
          )
        : undefined;

      const scene = enriched?.prompt ?? baseScene;

      return {
        baseScene,
        clauses: enriched?.creative.clauses,
        full: withStyle(scene),
        request: withStyle(baseScene),
        scene,
      };
    }
  );

  let references: string[];

  try {
    references = await imageSources(refPaths);
  } catch (error) {
    handleError(error, "INVALID_IMAGE_PATH", emitOpts.format);
  }

  const size = sentSize(opts, { aspect, resolution });
  const anchored = anchoredSize(opts, { aspect, resolution });

  const sceneInput = (index: number, model?: string, extra: string[] = []) =>
    seriesInput({
      count: 1,
      creative,
      model,
      prompt: scenes[index]?.request ?? sanitizedTheme,
      references: [...references, ...extra],
      size: extra.length > 0 ? anchored : size,
      tier,
    });

  // Every scene runs on the first scene's Model, so the set stays one style.
  const planned = client.plan("generate", sceneInput(0, opts.model), {
    dryRun,
  });

  if (planned.isErr()) {
    exitTaskError(planned.error, emitOpts.format, { task: "generate" });
  }

  const plan = planned.value;
  const maxRefs = modelProfile(plan.model)?.maxReferences ?? 0;
  const canUseAnchorReference = refPaths.length < maxRefs;

  // Planning is pure and free: plan every scene as the run will send it,
  // later scenes anchored on the first, and refuse the whole run now if any
  // cannot be planned, rather than after the first scenes are paid for.
  const scenePlans = planScenes(count, (index) =>
    index === 0
      ? planned
      : client.plan(
          "generate",
          sceneInput(
            index,
            plan.model,
            canUseAnchorReference ? [PLANNING_ANCHOR] : []
          ),
          { dryRun }
        )
  );

  if ("error" in scenePlans) {
    exitTaskError(scenePlans.error, emitOpts.format, { task: "generate" });
  }

  const estimate = seriesCost(
    scenePlans.plans.map((scenePlan) => scenePlan.cost)
  );

  return {
    ...settings,
    canUseAnchorReference,
    client,
    creative,
    dryRun,
    estimate,
    plan,
    refPaths,
    refTags,
    sceneInput,
    scenePlans,
    scenes,
    stylePrompt,
  };
}

type PreparedSeries = Awaited<ReturnType<typeof prepareSeriesRun>>;

function previewSeries(run: PreparedSeries, emitOpts: EmitOptions): void {
  const {
    aspect,
    canUseAnchorReference,
    count,
    creative,
    estimate,
    existingSeries,
    plan,
    refPaths,
    refTags,
    resolution,
    sanitizedTheme,
    scenePlans,
    scenes,
    stylePrompt,
  } = run;

  emit(
    {
      command: "series-run",
      count,
      costBasis: estimate.costBasis,
      costs: estimate.costs,
      dryRun: true,
      estimatedCost: estimate.cost,
      ...identityFields(plan),
      provider: plan.provider,
      aspect,
      resolution,
      size: plan.size,
      series: existingSeries?.slug ?? null,
      stylePrompt,
      theme: sanitizedTheme,
      refTags: refTags ?? existingSeries?.refs.map((ref) => ref.tag) ?? [],
      refs: refPaths,
      usesAnchorReference: canUseAnchorReference,
      ...(creative && {
        creative: {
          clauses: scenes[0]?.clauses ?? [],
          selected: creative,
        },
      }),
      scenes: scenes.map(({ baseScene, full, scene }, index) => ({
        baseScenePrompt: baseScene,
        enrichedScenePrompt: scene,
        index: index + 1,
        model: scenePlans.plans[index]?.model,
        prompt: full,
        scenePrompt: scene,
        size: scenePlans.plans[index]?.size,
      })),
      valid: true,
    },
    emitOpts
  );

  if (!isStructured(emitOpts.format)) {
    console.log(chalk.bold("\nDry run: series run\n"));
    console.log(`  Theme:  ${chalk.dim(sanitizedTheme)}`);
    console.log(`  Count:  ${count}`);
    console.log(`  Cost:   ${chalk.yellow(formatCost(estimate.cost))}`);
  }
}

async function generateScenes(
  run: PreparedSeries,
  opts: SeriesRunOptions,
  emitOpts: EmitOptions
) {
  const {
    aspect,
    canUseAnchorReference,
    client,
    count,
    creative,
    plan,
    refTags,
    resolution,
    sanitizedTheme,
    sceneInput,
    scenePlans,
    scenes,
    stylePrompt,
  } = run;

  const { lens, look, mood, shot } = creative ?? {};
  // Spending comes last: a history file that cannot be used must fail
  // before fal bills anything, not after.
  await loadHistory();

  // A new Series pins the look and mood this run used.
  const config = await loadOrCreateRunSeries({
    aspect,
    look,
    mood,
    resolution,
    series: opts.series,
    stylePrompt,
    theme: sanitizedTheme,
  });

  const outputDir = seriesOutputsDir(config.slug);
  await prepareOutput(outputDir, "directory", emitOpts.format);

  const spinner = isStructured(emitOpts.format)
    ? null
    : ora(`Generating ${count} image series...`).start();

  const savedImages: {
    height?: number;
    path: string;
    scenePrompt: string;
    size: string;
    width?: number;
  }[] = [];

  let anchorDataUrl: string | undefined;
  const completed: ResolvedCost[] = [];
  let lastResult: TaskOutput | undefined;
  let failure: RecordingFailure | undefined;
  let notSaved: FailedFile[] = [];
  let notSavedContext: { model?: string; requestId?: string } = {};

  for (const [i, scene] of scenes.entries()) {
    const outputNum = String(config.outputs.length + i + 1).padStart(3, "0");
    const filename = `${outputNum}-${slugify(sanitizedTheme.slice(0, 40))}-${String(i + 1).padStart(2, "0")}.png`;
    const sceneOutputPath = `${outputDir}/${filename}`;

    const anchor =
      anchorDataUrl !== undefined && canUseAnchorReference
        ? [anchorDataUrl]
        : [];

    const result = await runSeriesTask(
      client,
      sceneInput(i, plan.model, anchor),
      emitOpts,
      {
        command: "series-run",
        outputPath: sceneOutputPath,
        plan: scenePlans.plans[i],
        spinner,
      }
    );

    lastResult = result;
    completed.push(result.cost);
    const [file] = result.files;

    if (!file) {
      spinner?.fail("Series run returned no images");
      throw new Error("Series run returned no images");
    }

    // Recorded scene by scene: a later scene that fails must not lose the
    // ones already paid for.
    const prompt = result.prompt ?? scene.full;

    const saved = await saveGeneratedImages([file], sceneOutputPath, {
      aspect,
      cost: result.cost,
      lens,
      look,
      model: result.model,
      mood,
      prompt,
      resolution,
      shot,
    });

    const [image] = saved.images;

    if (image === undefined) {
      // The scene was paid for and not saved: report it, and stop before
      // paying for another.
      notSaved = saved.failed ?? [];
      notSavedContext = { model: result.model, requestId: result.requestId };
      break;
    }

    if (anchorDataUrl === undefined && canUseAnchorReference) {
      anchorDataUrl = await imageSource(image.path);
    }

    savedImages.push({
      height: image.height,
      path: image.path,
      scenePrompt: scene.scene,
      size: image.size,
      width: image.width,
    });

    const seriesFailure = await recordingFailure(async () => {
      await recordOutput(config.slug, {
        aspect,
        ...costFields(result.cost),
        filename: basename(image.path),
        model: result.model,
        prompt,
        refsUsed: [
          ...(refTags ?? config.refs.map((ref) => ref.tag)),
          ...(anchor.length > 0 ? ["series-anchor"] : []),
        ],
        resolution,
        timestamp: new Date().toISOString(),
      });
    });

    failure = saved.historyFailure ?? seriesFailure;

    if (failure !== undefined) {
      // Later scenes would be paid for and unrecorded too: stop here.
      break;
    }
  }

  spinner?.succeed("Generated series run");

  return {
    completed,
    config,
    failure,
    lastResult,
    notSaved,
    notSavedContext,
    savedImages,
  };
}

function reportSeries(
  run: PreparedSeries,
  result: Awaited<ReturnType<typeof generateScenes>>,
  open: boolean | undefined,
  emitOpts: EmitOptions
): void {
  const { aspect, count, plan, resolution, sanitizedTheme, stylePrompt } = run;

  const {
    completed,
    config,
    failure,
    lastResult,
    notSaved,
    notSavedContext,
    savedImages,
  } = result;

  const total = seriesCost(completed);

  if (!isStructured(emitOpts.format)) {
    const { measured, projected, unknown } = total.costs;
    console.log(
      `Cost: ${chalk.yellow(formatTotal(measured, unknown, projected))}`
    );
  }

  if (isStructured(emitOpts.format)) {
    emit(
      {
        aspect,
        command: "series-run",
        ...total,
        count,
        dryRun: false,
        images: savedImages,
        ...identityFields(lastResult ?? plan),
        resolution,
        series: config.slug,
        stylePrompt,
        theme: sanitizedTheme,
        ...(notSaved.length > 0 && { failed: notSaved }),
        ...(failure !== undefined && {
          historyFailure: failure,
          historyRecorded: false,
        }),
      },
      emitOpts
    );
  }

  openAfterRun(savedImages[0]?.path, open);
  exitIfNotSaved(
    notSaved,
    { ...notSavedContext, task: "generate" },
    emitOpts.format
  );
  exitIfNotRecorded(failure, emitOpts.format);
}

export async function cmdRun(
  theme: string,
  opts: SeriesRunOptions,
  emitOpts: EmitOptions
): Promise<void> {
  try {
    const run = await prepareSeriesRun(theme, opts, emitOpts);

    if (run.dryRun) {
      previewSeries(run, emitOpts);

      return;
    }

    const result = await generateScenes(run, opts, emitOpts);
    reportSeries(run, result, opts.open, emitOpts);
  } catch (error) {
    handleError(error, "SERIES_GENERATE_FAILED", emitOpts.format);
  }
}
