/**
 * motif CLI — agent-first image generation.
 *
 * Security posture: the agent is not a trusted operator.
 * All inputs are validated. Output paths must stay inside the git root (or CWD outside a repo).
 * Use --dry-run before mutating commands.
 */

import {
  ASPECT_RATIOS,
  RESOLUTIONS,
  sanitizePrompt,
  TIERS,
} from "@howells/motif-sdk";
import chalk from "chalk";
import { Command } from "commander";

import { runDescribe } from "./commands/describe";
import { generateImage } from "./commands/generate";
import { runHistory } from "./commands/history";
import { helpTaskList, taskCorrection } from "./commands/verbs/tasks";
import type { CliOptions, StdinPayload } from "./utils/cli-types";
import { getLastGeneration, loadConfig } from "./utils/config";
import { formatRunCost } from "./utils/cost";
import {
  commanderErrorRouter,
  exitForErrorCode,
  handleError,
  validateOption,
} from "./utils/errors";
import {
  parseIntegerOption,
  readStdinJson,
  reservedPromptSuggestion,
} from "./utils/input";
import { emit, emitError, isStructured, resolveFormat } from "./utils/output";
import type { EmitOptions, OutputFormat } from "./utils/output";
import { addPresetOptions, PRESET_IDS } from "./utils/presets";
import { firstText, hasText } from "./utils/text";

/** Commander collector: each `-e <file>` or `--param` adds one value. */
function collectRepeatable(value: string, previous?: string[]): string[] {
  return [...(previous ?? []), value];
}

// -- Commands --

async function showLastGeneration(emitOpts: EmitOptions): Promise<void> {
  const last = await getLastGeneration();

  if (!last) {
    if (isStructured(emitOpts.format)) {
      emit({ command: "last", result: null }, emitOpts);
    } else {
      console.log(chalk.yellow("No previous generations found"));
    }

    return;
  }

  if (isStructured(emitOpts.format)) {
    emit({ command: "last", ...last }, emitOpts);

    return;
  }

  console.log(chalk.bold("\nLast generation:"));
  console.log(
    `  Prompt: ${chalk.cyan(last.prompt.slice(0, 60))}${last.prompt.length > 60 ? "..." : ""}`
  );
  console.log(`  Aspect: ${last.aspect} | Resolution: ${last.resolution}`);
  console.log(`  Output: ${chalk.dim(last.output)}`);
  console.log(`  Cost:   ${chalk.yellow(formatRunCost(last))}`);
  console.log(`  Time:   ${new Date(last.timestamp).toLocaleString()}`);
}

/**
 * Refuse positionals led by a task word, naming the command it means, the
 * same way a prompt matching a command word is refused. Returns when the
 * first positional is not a task word.
 */
function refuseTaskWord(positionals: string[], format: OutputFormat): void {
  const correction = taskCorrection(positionals);

  if (correction === null) {
    return;
  }

  const { invocation, row } = correction;
  emitError(
    {
      code: "INVALID_OPTION",
      details: { didYouMean: invocation, task: positionals[0] },
      message: `${JSON.stringify(positionals[0])} isn't a motif command. Did you mean '${invocation}'?`,
      suggestions: [
        `Run '${invocation}'`,
        `motif ${row.command}: ${row.whenToUse}`,
      ],
    },
    format
  );
  exitForErrorCode("INVALID_OPTION");
}

// -- The generate command --

/** The description generate and the bare program share: the commands, by task. */
const PROGRAM_DESCRIPTION = `Motif: images and video through fal\n\n${helpTaskList()}`;

/**
 * `motif generate`, and what `motif` runs when its first word is no other
 * command: `motif "prompt"` is `motif generate "prompt"`. It also carries the
 * flags that answer instead of generating (`--describe`, `--history`, `--last`).
 */
export function registerGenerate(program: Command, parseFormat: OutputFormat) {
  const command = program
    .command("generate", { isDefault: true })
    .description(PROGRAM_DESCRIPTION)
    .argument("[prompt]", "Image generation prompt")
    // Agent-first global flags
    .option(
      "--format <format>",
      "Choose human, json or ndjson. Defaults to human in a terminal and json when piped."
    )
    .option(
      "--fields <fields>",
      "Select JSON fields by name, separated by commas."
    )
    .option(
      "--dry-run",
      "Preview the request and any estimated cost without calling fal"
    )
    .option(
      "--async",
      "Queue the request and return its ID. Use motif resume to get the result"
    )
    .option(
      "--ephemeral",
      "Save locally, then delete inputs and outputs from fal"
    )
    // Model choice
    .option("--tier <tier>", `Choose a tier (${TIERS.join(", ")})`)
    .option("-m, --model <id>", "Use a specific model")
    .option(
      "--param <key=value>",
      "Set a model-specific option. Requires -m. Repeat for each option",
      collectRepeatable
    )
    .option(
      "-e, --edit <file>",
      "Add a reference image. Repeat -e for each image",
      collectRepeatable
    )
    .option(
      "-a, --aspect <ratio>",
      `Aspect ratio (${ASPECT_RATIOS.join(", ")})`
    )
    .option("-r, --resolution <res>", `Resolution (${RESOLUTIONS.join(", ")})`)
    .option("-o, --output <file>", "Output filename")
    .option("-n, --num <count>", "Number of images");

  addPresetOptions(command, PRESET_IDS);
  command
    // Output options
    .option("--transparent", "Transparent background PNG")
    .option("--mask <path>", "Mask image for an edit with -e")
    .option(
      "--markup <path>",
      "Guide an edit with a transparent PNG of arrows, circles or notes. Requires -e"
    )
    .option("--last", "Show the last generation")
    .option("--open", "Open the result in a viewer")
    .option("--seed <n>", "Set a seed for repeatable results")
    .option(
      "--output-format <format>",
      "Image format: jpeg, png, webp, gif, svg (default: png)"
    )
    // Creative direction
    .option("--look <id>", "Visual style, e.g. editorial")
    .option("--shot <id>", "Framing or camera angle, e.g. low-angle")
    .option("--lens <id>", "Lens, e.g. 85mm")
    .option("--mood <id>", "Lighting, e.g. overcast")
    .option(
      "--no-mood",
      "Ignore the lighting mood, including any set in the JSON input"
    )
    // Introspection & history
    .option(
      "--describe [command]",
      "List commands, options and output fields as JSON"
    )
    .option("--history", "Show generation history")
    .option("--limit <n>", "Number of history entries to show (default 10)")
    .option("--offset <n>", "Number of history entries to skip");

  // Surplus positionals led by a task word, such as
  // `motif remove "the car" x.png`, name the command that word means.
  command.exitOverride(
    commanderErrorRouter(parseFormat, (err) => {
      if (err.code === "commander.excessArguments") {
        refuseTaskWord(command.args, parseFormat);
      }
    })
  );

  command.action(async (prompt: string | undefined, options: CliOptions) => {
    await runGenerate(program, prompt, options);
  });

  return command;
}

function historyNumber(
  format: EmitOptions["format"],
  name: "limit" | "offset",
  value: string | undefined
): number | undefined {
  return hasText(value)
    ? validateOption(format, () =>
        parseIntegerOption(value, name, { min: name === "limit" ? 1 : 0 })
      )
    : undefined;
}

async function generateStdin(
  prompt: string | undefined,
  options: CliOptions,
  format: OutputFormat
): Promise<StdinPayload | null> {
  /**
   * Whether argv alone says what to do. When it does, stdin can only add to a
   * decided action, so waiting on it forever is what made the CLI hang under
   * `execFile` — a parent that leaves the write end open never sends EOF. When
   * it does not, stdin is the whole input and must not be cut short.
   */
  const argvDecidesAction =
    prompt !== undefined ||
    options.describe !== undefined ||
    options.history === true ||
    options.last === true;

  try {
    return await readStdinJson(!argvDecidesAction);
  } catch (error) {
    handleError(error, "INVALID_STDIN", format);
  }
}

function checkPositionalPrompt(
  prompt: string | undefined,
  format: OutputFormat
): void {
  // Refuse a bare positional prompt that is exactly a motif command word
  // (e.g. `motif history`): almost always a mistyped command, and generating
  // from it would spend credits. Checked before the API-key gate so the
  // mistake is reported even without FAL_KEY set. Stdin JSON prompts bypass
  // this deliberately — that is the escape hatch for intentional one-word
  // prompts that collide with command words.
  if (hasText(prompt)) {
    const didYouMean = reservedPromptSuggestion(prompt);

    if (didYouMean !== null) {
      emitError(
        {
          code: "RESERVED_PROMPT",
          details: { didYouMean, prompt: prompt.trim() },
          message: `Prompt ${JSON.stringify(prompt.trim())} matches a motif command word; refusing to generate. Did you mean '${didYouMean}'?`,
        },
        format
      );
      exitForErrorCode("RESERVED_PROMPT");
    }
  }
}

async function runGenerate(
  program: Command,
  prompt: string | undefined,
  options: CliOptions
): Promise<void> {
  // Resolve output format (TTY detection + explicit flag)
  const format = resolveFormat(options.format);

  const emitOpts: EmitOptions = {
    fields: options.fields,
    format,
    sanitize: true, // Always sanitize API responses
  };

  const stdinData = await generateStdin(prompt, options, format);

  // Stdin can specify a command
  const stdinCommand = stdinData?.command;

  if (stdinData?.dryRun === true) {
    options.dryRun = true;
  }

  // -- Describe (schema introspection) --
  if (options.describe !== undefined || stdinCommand === "describe") {
    const cmdName =
      typeof options.describe === "string" ? options.describe : undefined;

    try {
      runDescribe(program, cmdName, emitOpts);
    } catch (error) {
      handleError(error, "DESCRIBE_FAILED", format);
    }

    return;
  }

  // -- History --
  if (options.history === true || stdinCommand === "history") {
    await runHistory(
      {
        limit:
          stdinData?.limit ?? historyNumber(format, "limit", options.limit),
        offset:
          stdinData?.offset ?? historyNumber(format, "offset", options.offset),
      },
      emitOpts
    );

    return;
  }

  // -- Last --
  if (options.last === true || stdinCommand === "last") {
    await showLastGeneration(emitOpts);

    return;
  }

  checkPositionalPrompt(prompt, format);

  // -- Generate --
  const resolvedPrompt = firstText(prompt, stdinData?.prompt);

  if (resolvedPrompt !== undefined) {
    const sanitized = sanitizePrompt(resolvedPrompt);

    if (!sanitized) {
      emitError(
        { code: "EMPTY_PROMPT", message: "Prompt is empty after sanitization" },
        format
      );
      exitForErrorCode("EMPTY_PROMPT");
    }

    await generateImage(
      sanitized,
      options,
      stdinData,
      await loadConfig(),
      emitOpts
    );

    return;
  }

  // No prompt and no command = show help.
  program.help();
}
