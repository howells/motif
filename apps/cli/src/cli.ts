/**
 * motif CLI — agent-first image generation.
 *
 * Security posture: the agent is not a trusted operator.
 * All inputs are validated. Output paths must stay inside the git root (or CWD outside a repo).
 * Use --dry-run before mutating commands.
 */

import {
  ASPECT_RATIOS,
  formatCost,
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

  console.log(chalk.bold("\nLast Generation:"));
  console.log(
    `  Prompt: ${chalk.cyan(last.prompt.slice(0, 60))}${last.prompt.length > 60 ? "..." : ""}`
  );
  console.log(`  Aspect: ${last.aspect} | Resolution: ${last.resolution}`);
  console.log(`  Output: ${chalk.dim(last.output)}`);
  console.log(`  Cost:   ${chalk.yellow(formatCost(last.cost))}`);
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
      "Output format: json, human, ndjson (default: auto-detect from TTY)"
    )
    .option(
      "--fields <fields>",
      "Comma-separated fields to include in output (e.g. --fields id,cost,path)"
    )
    .option("--dry-run", "Validate inputs without making API calls")
    .option(
      "--async",
      "Submit to the queue and return a request id without waiting (collect with motif resume)"
    )
    .option(
      "--ephemeral",
      "Save output locally, then delete fal request IO payloads when possible"
    )
    // Model choice
    .option("--tier <tier>", `Trade cost against quality: ${TIERS.join(", ")}`)
    .option("-m, --model <id>", "Run this Model instead of the ranked choice")
    .option(
      "--param <key=value>",
      "A Model-only request field; repeat for more. Needs -m",
      collectRepeatable
    )
    .option(
      "-e, --edit <file>",
      "Reference image for editing; repeat for more (-e a.png -e b.png)",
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
      "Markup for an edit with -e: a transparent PNG of arrows, circles and notes"
    )
    .option("--last", "Show last generation info")
    .option("--open", "Open the result in a viewer")
    .option("--seed <n>", "Reproducible generation seed")
    .option("--negative <text>", "Negative prompt: what not to include")
    .option(
      "--output-format <format>",
      "Image format: jpeg, png, webp, gif, svg (default: png; convert afterwards, or ask for another here)"
    )
    // Creative direction
    .option("--look <id>", "House look id, e.g. editorial")
    .option("--shot <id>", "Shot id, e.g. low-angle")
    .option("--lens <id>", "Lens id, e.g. 85mm")
    .option("--mood <id>", "Light mood id, e.g. overcast")
    .option("--no-mood", "Drop any mood, including one from stdin JSON")
    // Introspection & history
    .option("--describe [command]", "Show CLI schema as JSON (for agents)")
    .option("--history", "Show generation history")
    .option("--limit <n>", "History: number of entries (default 10)")
    .option("--offset <n>", "History: skip first N entries");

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

async function runGenerate(
  program: Command,
  prompt: string | undefined,
  options: CliOptions
): Promise<void> {
  /**
   * Whether argv alone says what to do. When it does, stdin can only add to a
   * decided action, so waiting on it forever is what made the CLI hang under
   * `execFile` — a parent that holds the write end open never sends EOF. When
   * it does not, stdin is the whole input and must not be cut short.
   */
  const argvDecidesAction =
    prompt !== undefined ||
    options.describe !== undefined ||
    options.history === true ||
    options.last === true;

  // Resolve output format (TTY detection + explicit flag)
  const format = resolveFormat(options.format);
  const emitOpts: EmitOptions = {
    fields: options.fields,
    format,
    sanitize: true, // Always sanitize API responses
  };

  // -- Read stdin JSON if piped --
  let stdinData: StdinPayload | null = null;
  try {
    stdinData = await readStdinJson<StdinPayload>(!argvDecidesAction);
  } catch (error) {
    handleError(error, "INVALID_STDIN", format);
  }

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
          stdinData?.limit ??
          (hasText(options.limit)
            ? validateOption(format, () =>
                parseIntegerOption(options.limit ?? "", "limit", { min: 1 })
              )
            : undefined),
        offset:
          stdinData?.offset ??
          (hasText(options.offset)
            ? validateOption(format, () =>
                parseIntegerOption(options.offset ?? "", "offset", { min: 0 })
              )
            : undefined),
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
