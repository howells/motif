import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { z } from "zod";

import { here, motif } from "./cli";
import type { CommandSpec, Example } from "./commands";

const IMAGES = here("../public/images/commands");

const OUTPUT = z.looseObject({ output: z.string().nullable().optional() });

/** Split a command line into arguments, honouring double quotes. */
export function tokenise(line: string): string[] {
  const tokens: string[] = [];

  for (const match of line.matchAll(/"([^"]*)"|(\S+)/gu)) {
    tokens.push(match[1] ?? match[2] ?? "");
  }

  return tokens;
}

/** Run the example for real, as a dry run, in a throwaway repo containing the
 * example's input files. Returns the command to show and what it printed. */
export function dryRun(
  spec: CommandSpec,
  example: Example,
  hasFields: boolean
) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "motif-docs-")));
  const home = join(root, "home");
  const work = join(root, "work");
  mkdirSync(home);
  mkdirSync(work);
  spawnSync("git", ["init", "--quiet"], { cwd: work });

  try {
    for (const name of example.inputs ?? []) {
      cpSync(join(IMAGES, name), join(work, name));
    }

    const base = example.args.replace(/^motif /u, "");

    const fields =
      example.fields?.join(",") ?? "model,cost,costBasis,costRate,output";

    const selection =
      hasFields || example.fields !== undefined ? ` --fields ${fields}` : "";

    const preview = `${base} --dry-run --format json${selection}`;
    const command = `motif ${preview}`;

    const args = tokenise(preview);
    const { code, err, out } = motif(args, work, home);

    if (code !== 0) {
      throw new Error(
        `The dry run for ${spec.id} failed (exit ${code}): ${err || out}`
      );
    }

    // Output paths come back absolute; the page shows them as you would type them.
    const shown = OUTPUT.parse(JSON.parse(out.replaceAll(`${work}/`, "")));

    const unknownCost =
      ("cost" in shown && shown.cost === null) ||
      ("estimatedCost" in shown && shown.estimatedCost === null);

    const outputKind =
      shown.output === undefined
        ? "omitted"
        : shown.output === null
          ? "none"
          : "path";

    return {
      command,
      hasRate: "costRate" in shown,
      output: JSON.stringify(shown, null, 2),
      outputKind,
      unknownCost,
    };
  } finally {
    rmSync(root, { force: true, recursive: true });
  }
}
