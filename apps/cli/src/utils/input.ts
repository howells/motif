/**
 * Input hardening for agent-first CLI design.
 *
 * Agents hallucinate differently from humans (they don't make typos,
 * they make structurally plausible but wrong inputs). This module
 * defends against those specific failure modes.
 */

import { existsSync, readlinkSync, realpathSync } from "node:fs";
import {
  basename,
  dirname,
  isAbsolute,
  join,
  relative,
  resolve,
  sep,
} from "node:path";

import type { StdinPayload } from "./cli-types";
import { isRecord } from "./stored-json";

// -- Control character filtering --

/** Characters that should never appear in user prompts */
// oxlint-disable-next-line no-control-regex,sonarjs/stateful-regex -- intentionally matches control characters for sanitization (replace()/replaceAll() reset lastIndex each call)
const CONTROL_CHAR_REGEX = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

export { sanitizePrompt } from "@howells/motif-sdk";

// -- Reserved command-word prompts --

/**
 * Bare words that are motif commands or flags, mapped to the invocation the
 * caller almost certainly meant. A positional prompt that is exactly one of
 * these is nearly always a mistyped command (`motif history` instead of
 * `motif --history`), not a generation request — refuse it before spending
 * credits. Prompts passed via stdin JSON bypass this guard deliberately.
 */
const RESERVED_PROMPT_WORDS: Record<string, string> = {
  describe: "motif --describe",
  edit: 'motif -e <image> "prompt"',
  enhance: "motif upscale [image]",
  help: "motif --help",
  history: "motif --history",
  last: "motif --last",
  models: "motif --describe generate",
  rmbg: "motif cutout [image]",
  series: "motif series list",
  studio: "motif studio",
  tool: "motif --describe tasks",
  tools: "motif --describe tasks",
  up: "motif upscale [image]",
  version: "motif --version",
  video: 'motif animate "prompt" [image]',
};

/**
 * If a positional prompt is a single reserved command word, return the
 * invocation the caller most likely meant; otherwise return null.
 */
export function reservedPromptSuggestion(prompt: string): string | null {
  const word = prompt.trim().toLowerCase();

  if (word === "" || /\s/.test(word)) {
    return null;
  }

  return RESERVED_PROMPT_WORDS[word] ?? null;
}

// -- Path traversal defense --

/** Percent-encoded path traversal patterns */
const PERCENT_TRAVERSAL_REGEX = /%2e|%2f|%5c/i;

/** Embedded query params that agents might hallucinate into paths */
const EMBEDDED_QUERY_REGEX = /[?#]/;

/**
 * Validate a resource identifier (model name, preset name, etc.)
 * against agent hallucination patterns.
 */
export function validateResourceId(id: string, label: string): string {
  if (id.trim() === "") {
    throw new Error(`${label} cannot be empty`);
  }

  if (CONTROL_CHAR_REGEX.test(id)) {
    throw new Error(
      `${label} contains control characters: ${JSON.stringify(id)}`
    );
  }

  if (
    id === "." ||
    id.includes("..") ||
    id.includes("/") ||
    id.includes("\\")
  ) {
    throw new Error(`${label} contains path traversal: ${JSON.stringify(id)}`);
  }

  if (PERCENT_TRAVERSAL_REGEX.test(id)) {
    throw new Error(
      `${label} contains percent-encoded traversal: ${JSON.stringify(id)}`
    );
  }

  if (EMBEDDED_QUERY_REGEX.test(id)) {
    throw new Error(
      `${label} contains embedded query params: ${JSON.stringify(id)}`
    );
  }

  return id;
}

export function parseIntegerOption(
  value: number | string,
  label: string,
  options: { max?: number; min?: number } = {}
): number {
  const parsed = typeof value === "number" ? value : Number(value);

  if (!Number.isInteger(parsed)) {
    throw new TypeError(`${label} must be an integer: ${value}`);
  }

  if (options.min !== undefined && parsed < options.min) {
    throw new Error(`${label} must be >= ${options.min}: ${value}`);
  }

  if (options.max !== undefined && parsed > options.max) {
    throw new Error(`${label} must be <= ${options.max}: ${value}`);
  }

  return parsed;
}

export function parseNumberOption(
  value: number | string,
  label: string,
  options: { max?: number; min?: number } = {}
): number {
  const parsed = typeof value === "number" ? value : Number(value);

  if (!Number.isFinite(parsed)) {
    throw new TypeError(`${label} must be a number: ${value}`);
  }

  if (options.min !== undefined && parsed < options.min) {
    throw new Error(`${label} must be >= ${options.min}: ${value}`);
  }

  if (options.max !== undefined && parsed > options.max) {
    throw new Error(`${label} must be <= ${options.max}: ${value}`);
  }

  return parsed;
}

export function validateEnumOption<T extends string>(
  value: string,
  allowed: readonly T[],
  label: string
): T {
  const match = allowed.find((option) => option === value);

  if (match === undefined) {
    throw new Error(
      `${label} must be one of ${allowed.join(", ")}: ${JSON.stringify(value)}`
    );
  }

  return match;
}

/**
 * The directory output paths must stay inside: the git root of `cwd`, found by
 * walking up to the nearest `.git` (a directory, or a file in a linked
 * worktree), or `cwd` itself outside a repository.
 */
export function outputRoot(cwd: string = process.cwd()): string {
  let dir = resolve(cwd);

  for (;;) {
    if (existsSync(join(dir, ".git"))) {
      return dir;
    }

    const parent = dirname(dir);

    if (parent === dir) {
      return resolve(cwd);
    }

    dir = parent;
  }
}

/**
 * Validate an output path is safe:
 * - No percent-encoded traversal (%2e), embedded query params or control chars
 * - Must resolve within {@link outputRoot}: the git root, or `cwd` outside a repo
 */
export function validateOutputPath(
  outputPath: string,
  cwd: string = process.cwd()
): string {
  // Check for percent-encoded traversal before resolving
  if (PERCENT_TRAVERSAL_REGEX.test(outputPath)) {
    throw new Error(
      `Output path contains percent-encoded traversal: ${outputPath}`
    );
  }

  if (EMBEDDED_QUERY_REGEX.test(outputPath)) {
    throw new Error(
      `Output path contains embedded query params: ${outputPath}`
    );
  }

  if (CONTROL_CHAR_REGEX.test(outputPath)) {
    throw new Error(
      `Output path contains control characters: ${JSON.stringify(outputPath)}`
    );
  }

  const resolved = resolve(cwd, outputPath);
  const root = outputRoot(cwd);

  // Compared as real paths only: the same directory can be named through a
  // symlink (/tmp is /private/tmp on macOS), and a symlink out of the root
  // shows up here as a real path outside it.
  if (leavesRoot(realpathSync(root), realPathOf(resolved))) {
    throw new Error(
      `Output path must be within ${root} (the git root, or the current directory outside a repository): ${outputPath}`
    );
  }

  return resolved;
}

/** Whether `path` is not `root` or something under it. */
function leavesRoot(root: string, path: string): boolean {
  const rel = relative(root, path);

  return rel === ".." || rel.startsWith(`..${sep}`) || isAbsolute(rel);
}

/**
 * `path` with every symlink resolved, as far as it exists: the real path of
 * the deepest existing ancestor, then the names below it that do not exist
 * yet. A dangling symlink is followed to where it points, so it cannot hide a
 * target outside the root.
 */
const MAX_SYMLINK_HOPS = 40;

function realPathOf(path: string): string {
  let existing = path;
  const missing: string[] = [];
  const seen = new Set<string>();
  let hops = 0;

  for (;;) {
    try {
      return join(realpathSync(existing), ...missing);
    } catch (error) {
      if (!(
        error instanceof Error &&
        "code" in error &&
        error.code === "ENOENT"
      )) {
        throw error;
      }
    }

    try {
      const target = readlinkSync(existing);
      hops += 1;

      if (seen.has(existing) || hops > MAX_SYMLINK_HOPS) {
        throw new Error(`Symlink loop while resolving path: ${path}`);
      }

      seen.add(existing);
      existing = resolve(dirname(existing), target);
      continue;
    } catch (error) {
      if (
        error instanceof Error &&
        error.message.startsWith("Symlink loop while resolving path:")
      ) {
        throw error;
      }
      // Not a symlink: the name does not exist, so look one level up.
    }

    const parent = dirname(existing);

    if (parent === existing) {
      return path;
    }

    missing.unshift(basename(existing));
    existing = parent;
  }
}

/**
 * Validate an edit/reference image path:
 * - Must exist
 * - Must be a supported image format
 * - Must not contain traversal patterns
 */
export function validateEditPath(editPath: string): string {
  if (PERCENT_TRAVERSAL_REGEX.test(editPath)) {
    throw new Error(
      `Edit path contains percent-encoded traversal: ${editPath}`
    );
  }

  if (CONTROL_CHAR_REGEX.test(editPath)) {
    throw new Error(
      `Edit path contains control characters: ${JSON.stringify(editPath)}`
    );
  }

  const resolved = resolve(editPath);

  if (!existsSync(resolved)) {
    throw new Error(`Edit image not found: ${editPath}`);
  }

  const ext = resolved.toLowerCase();

  if (!(
    ext.endsWith(".png") ||
    ext.endsWith(".jpg") ||
    ext.endsWith(".jpeg") ||
    ext.endsWith(".webp")
  )) {
    throw new Error(`Edit image must be PNG, JPG, or WebP: ${editPath}`);
  }

  return resolved;
}

// -- Stdin JSON parsing --

/**
 * Read JSON from stdin if data is being piped.
 * Returns null if stdin is a TTY (interactive).
 */
/**
 * How long to wait for the first byte on a non-TTY stdin before giving up.
 *
 * A shell pipeline closes the write end when the producer finishes, so `end`
 * fires and this never matters. A parent that spawns the CLI programmatically —
 * `execFile`, `spawn` without `stdio: "ignore"` — leaves the write end open
 * forever, so `end` never arrives and the process hangs with no output and no
 * error. That is the worst failure a CLI built for agents can have, and it is
 * the exact shape reported from a batch script that stalled twice.
 *
 * Nothing can distinguish "the parent will send data in a moment" from "the
 * parent will never send anything", so a wait is unavoidable. This bounds it:
 * silence for this long means proceed without stdin. Only the *first* byte is
 * raced — once input starts arriving the read runs to completion with no
 * timeout, so a large or slow payload can never be truncated.
 */
const STDIN_FIRST_BYTE_TIMEOUT_MS = 250;

/**
 * @param waitIndefinitely
 *   True when argv gave the CLI nothing to do, so stdin is the only possible
 *   input and a slow producer must not be cut off. False when argv already
 *   determines the action and stdin would merely supplement it — that is the
 *   case a programmatic parent hits, and where the grace period applies.
 */
export async function readStdinJson(
  waitIndefinitely = true
): Promise<StdinPayload | null> {
  if (process.stdin.isTTY) {
    return null;
  }

  return await new Promise((resolve, reject) => {
    let data = "";
    let started = false;

    const giveUp = waitIndefinitely
      ? undefined
      : setTimeout(() => {
          if (!started) {
            process.stdin.pause();
            resolve(null);
          }
        }, STDIN_FIRST_BYTE_TIMEOUT_MS);

    const finish = (run: () => void) => {
      clearTimeout(giveUp);
      run();
    };

    process.stdin.setEncoding("utf-8");
    process.stdin.on("data", (chunk) => {
      // The first byte proves a writer exists, so stop racing the clock and
      // read to completion however long that takes.
      started = true;
      clearTimeout(giveUp);
      // setEncoding("utf-8") guarantees string chunks; toString() is a no-op
      // for strings and a utf-8 decode for the Buffer half of the type.
      data += chunk.toString();
    });
    process.stdin.on("end", () => {
      finish(() => {
        if (!data.trim()) {
          resolve(null);

          return;
        }

        let value: unknown;

        try {
          value = JSON.parse(data);
        } catch (error) {
          reject(
            new Error(
              `Invalid JSON on stdin: ${error instanceof Error ? error.message : String(error)}`
            )
          );

          return;
        }

        // Each command validates the fields it consumes.
        resolve(isRecord(value) ? value : null);
      });
    });
    process.stdin.on("error", (error) => {
      finish(() => {
        reject(error);
      });
    });
  });
}
