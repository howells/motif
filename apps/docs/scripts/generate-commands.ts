// Generate the command pages from the built CLI, SDK registries and checked
// examples. The dev server and production build both regenerate docs/commands/.
// A missing command, failed dry run or missing sample breaks the build.

import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { TASKS } from "@howells/motif-sdk";
import type { TaskId } from "@howells/motif-sdk";
import { z } from "zod";

import { here, motif } from "./cli";
import { GROUPS } from "./commands";
import type { CommandSpec, Picture } from "./commands";
import { dryRun } from "./dry-run";
import { modelTable } from "./model-table";

const CLI_BUILD = here("../../cli/dist/index.js");
const OUT = here("../docs/commands");
const IMAGES = here("../public/images/commands");

// ─── The CLI ────────────────────────────────────────────────────────────

const OPTION = z.object({
  description: z.string(),
  flags: z.string(),
  long: z.string(),
});

const COMMAND_LINE = z.object({
  options: z.array(OPTION),
  synopsis: z.string(),
});

const DESCRIBE = z.object({
  commands: z.record(
    z.string(),
    z.object({
      cli: COMMAND_LINE.extend({
        subcommands: z
          .array(
            COMMAND_LINE.extend({ description: z.string(), name: z.string() })
          )
          .optional(),
      }).optional(),
      description: z.string(),
      supports_dry_run: z.boolean().optional(),
    })
  ),
  common_options: z.array(OPTION),
});

type Option = z.infer<typeof OPTION>;

type Described = z.infer<typeof DESCRIBE>;

/** What a command page says about the command line: read from `--describe`. */
interface Facts {
  readonly description: string;
  /** Every option the command takes, common ones included. */
  readonly options: readonly Option[];
  readonly subcommands: readonly { description: string; usage: string }[];
  readonly supportsDryRun: boolean;
  /** One line each: the command, and the subcommands it has. */
  readonly synopsis: readonly string[];
}

function readDescribe(cwd: string, home: string): Described {
  const { code, out } = motif(["--describe", "--format", "json"], cwd, home);

  if (code !== 0) {
    throw new Error(`motif --describe exited ${code}`);
  }

  return DESCRIBE.parse(JSON.parse(out));
}

/** `motif x [options] [y]` as `motif x [y] [options]`, so every synopsis ends
 * the same way. A synopsis with no `[options]` is left as it is. */
function optionsLast(usage: string): string {
  const tokens = usage.split(" ");

  return tokens.includes("[options]")
    ? `${tokens.filter((token) => token !== "[options]").join(" ")} [options]`
    : usage;
}

const withoutOptions = (usage: string): string =>
  usage
    .split(" ")
    .filter((token) => token !== "[options]")
    .join(" ");

/** The facts of one command's page. A command with subcommands leads with
 * the one its spec names. */
function factsFor(spec: CommandSpec, described: Described): Facts {
  const entry = described.commands[spec.id];

  if (entry === undefined) {
    if (spec.undescribed === true) {
      return {
        description: spec.summary ?? "",
        options: [],
        subcommands: [],
        supportsDryRun: false,
        synopsis: [spec.example.args],
      };
    }

    throw new Error(`motif --describe has no command "${spec.id}"`);
  }

  const { cli } = entry;

  if (cli === undefined) {
    throw new Error(`motif --describe gave "${spec.id}" no command line`);
  }

  const subcommands = cli.subcommands ?? [];
  const lead = subcommands.find((sub) => sub.name === spec.leads);

  if (subcommands.length > 0 && lead === undefined) {
    throw new Error(
      `${spec.id} has subcommands, so its spec must name the one that leads (leads: ...)`
    );
  }

  return {
    description: entry.description,
    options: [...(lead?.options ?? []), ...cli.options],
    subcommands: subcommands.map((sub) => ({
      description: sub.description,
      usage: withoutOptions(sub.synopsis),
    })),
    supportsDryRun: entry.supports_dry_run === true,
    synopsis: [
      ...(lead === undefined ? [] : [optionsLast(lead.synopsis)]),
      optionsLast(cli.synopsis),
    ],
  };
}

/** The options a page lists as its own. A command that takes every common
 * option leaves them to the All commands page; any other lists what it takes. */
function ownOptions(
  options: readonly Option[],
  common: readonly Option[]
): readonly Option[] {
  const longs = new Set(options.map((option) => option.long));

  if (!common.every((option) => longs.has(option.long))) {
    return options;
  }

  const shared = new Set(common.map((option) => option.long));

  return options.filter((option) => !shared.has(option.long));
}

// ─── Text ───────────────────────────────────────────────────────────────

/** Make a CLI string safe in MDX and in a table cell. */
const escapeText = (text: string): string =>
  text
    .replaceAll("\\", "\\\\")
    .replaceAll("{", "\\{")
    .replaceAll("}", "\\}")
    .replaceAll("<", "&lt;")
    .replaceAll("|", "\\|");

const withStop = (text: string): string =>
  /[.!?]$/u.test(text) ? text : `${text}.`;

const fence = (body: string, lang = "sh"): string =>
  `\`\`\`${lang}\n${body}\n\`\`\``;

const inline = (code: string): string => `\`${code.replaceAll("`", "")}\``;

// ─── Pictures ───────────────────────────────────────────────────────────

function pictures(items: readonly Picture[]): string {
  const ratio = items.find((item) => item.ratio !== undefined)?.ratio;

  const style =
    ratio === undefined
      ? ""
      : ` style={{ aspectRatio: "${ratio}", objectFit: "cover" }}`;

  const figures = items.map((item) => {
    if (!existsSync(join(IMAGES, item.file))) {
      throw new Error(`Missing picture public/images/commands/${item.file}`);
    }

    return [
      "  <figure>",
      `    <img src="/images/commands/${item.file}" alt="${item.alt}" loading="eager" fetchpriority="high"${style} />`,
      `    <figcaption>${item.caption}</figcaption>`,
      "  </figure>",
    ].join("\n");
  });

  return [
    `<div class="docs-pictures docs-pictures-${items.length}">`,
    ...figures,
    "</div>",
    // The first frame waits for this, so the pictures are there to move
    // (../guide-transition.ts).
    '<span id="docs-pictures-end"></span>',
  ].join("\n");
}

// ─── Pages ──────────────────────────────────────────────────────────────

const isTask = (id: string): id is TaskId => id in TASKS;

const optionsTable = (options: readonly Option[]): string =>
  [
    "| Flag | Description |",
    "| --- | --- |",
    ...options.map(
      (entry) =>
        `| ${inline(entry.flags)} | ${escapeText(withStop(entry.description))} |`
    ),
  ].join("\n");

function modelsSection(spec: CommandSpec, facts: Facts): string[] {
  if (isTask(spec.id)) {
    return [
      "## Models and price",
      "",
      ...modelTable(
        spec.id,
        new Set(facts.options.map((option) => option.long))
      ),
      "",
    ];
  }

  if (spec.id === "series") {
    return [
      "## Models and price",
      "",
      "Each image in a series is billed separately at the [generation rates](/commands/generate#models-and-price).",
      "",
    ];
  }

  if (spec.id === "sheet") {
    return [
      "## Models and price",
      "",
      "Contact sheets are free. No fal key is required.",
      "",
    ];
  }

  return [];
}

function dryRunSection(spec: CommandSpec, facts: Facts): string[] {
  if (spec.dryRunNote !== undefined) {
    return ["## Dry run", "", spec.dryRunNote, ""];
  }

  if (!facts.supportsDryRun) {
    return [];
  }

  const hasFields = facts.options.some((entry) => entry.long === "--fields");

  const { command, hasRate, output, outputKind, unknownCost } = dryRun(
    spec,
    spec.example,
    hasFields
  );

  const costSentence = hasRate
    ? "`costRate` is the price per compute second. The total stays `null` unless fal reports a charge or billable usage. [How to read a price](/results#read-a-price)."
    : unknownCost
      ? "The price depends on usage. A cost of `null` means the total is unknown."
      : "The dry run estimates the cost in US dollars without calling fal.";

  const outputSentence =
    outputKind === "path"
      ? " The example shows `output` relative to the current directory."
      : outputKind === "none"
        ? " For a text or data response, `output` is `null`."
        : "";

  return [
    "## Dry run",
    "",
    `${costSentence}${outputSentence}`,
    "",
    fence(command),
    "",
    fence(output, "json"),
    "",
  ];
}

/** The Options section: the options this command takes beyond the common ones,
 * and a pointer to those. */
function optionsSection(
  spec: CommandSpec,
  facts: Facts,
  own: readonly Option[],
  takesCommon: boolean
): string[] {
  const common = "[common options](/commands#common-options)";

  if (own.length === 0) {
    return takesCommon ? ["## Options", "", `See the ${common}.`, ""] : [];
  }

  return [
    "## Options",
    "",
    ...(facts.subcommands.length === 0
      ? []
      : [`These are the options for \`${spec.id} ${spec.leads}\`.`, ""]),
    optionsTable(own),
    "",
    ...(takesCommon ? [`You can also use the ${common}.`, ""] : []),
  ];
}

function commandPage(
  spec: CommandSpec,
  facts: Facts,
  common: readonly Option[]
): string {
  const own = ownOptions(facts.options, common);
  const takesCommon = own.length < facts.options.length;

  const inputs = (spec.example.inputs ?? []).map(
    (file) => `[${file}](/images/commands/${file})`
  );

  const sameExample = facts.synopsis.join("\n") === spec.example.args;

  const lines: string[] = [
    "---",
    `title: ${JSON.stringify(spec.headline)}`,
    `description: ${JSON.stringify(withStop(spec.lede ?? spec.summary ?? facts.description))}`,
    "sidebar:",
    `  label: ${spec.id}`,
    "---",
    "",
    "{/* Generated by scripts/generate-commands.ts. Do not edit. */}",
    "",
    ...(sameExample
      ? []
      : ["## Synopsis", "", fence(facts.synopsis.join("\n")), ""]),
    "## Example",
    "",
    spec.example.note,
    "",
    ...(inputs.length === 0
      ? []
      : [`Save ${inputs.join(" and ")} in the current directory.`, ""]),
    ...(facts.supportsDryRun && spec.dryRunNote === undefined
      ? [
          "This command uses fal credits. [Preview for free](#dry-run) with `--dry-run`.",
          "",
        ]
      : []),
    fence(spec.example.args),
    "",
    ...(spec.example.output === undefined
      ? []
      : [fence(spec.example.output, "text"), ""]),
    ...(spec.example.pictures === undefined
      ? []
      : [pictures(spec.example.pictures), ""]),
    ...(facts.subcommands.length === 0
      ? []
      : [
          "## Subcommands",
          "",
          "Create a named series to reuse reference images and add scenes later. See the [series guide](https://github.com/howells/motif/blob/main/apps/cli/docs/series.md) for a worked example.",
          "",
          [
            "| Subcommand | Description |",
            "| --- | --- |",
            ...facts.subcommands.map(
              (row) =>
                `| ${inline(row.usage)} | ${escapeText(withStop(row.description))} |`
            ),
          ].join("\n"),
          "",
        ]),
    ...optionsSection(spec, facts, own, takesCommon),
    ...modelsSection(spec, facts),
    ...dryRunSection(spec, facts),
  ];

  return `${lines.join("\n").trimEnd()}\n`;
}

function indexPage(described: Described): string {
  const sections = GROUPS.flatMap((group) => [
    `## ${group.name}`,
    "",
    '<table class="docs-commands">',
    '  <thead class="docs-sr"><tr><th>Command</th><th>Description</th></tr></thead>',
    "  <tbody>",
    ...group.commands.map(
      (spec) =>
        `    <tr><td><a href="/commands/${spec.id}"><code>${spec.id}</code></a></td><td>${spec.summary ?? factsFor(spec, described).description}</td></tr>`
    ),
    "  </tbody>",
    "</table>",
    "",
  ]);

  return [
    "---",
    "title: Commands",
    'description: "Find a command by task or check the options you can use across commands."',
    "sidebar:",
    "  label: All commands",
    "---",
    "",
    "{/* Generated by scripts/generate-commands.ts. Do not edit. */}",
    "",
    'Use `motif "prompt"` to generate an image. For history, the last saved image or the command schema, use `motif --history`, `motif --last` or `motif --describe`.',
    "",
    ...sections,
    "## Common options",
    "",
    "The default tier is `balanced`. Motif picks a model that supports your options. Use `--dry-run` to check the request for free. See [results and costs](/results) for file paths, prices and queued requests, or [task inputs](/sdk#task-inputs) for the Node.js equivalents.",
    "",
    optionsTable(described.common_options),
    "",
  ].join("\n");
}

const meta = (title: string, pages: readonly string[]): string =>
  [
    'import { defineMeta } from "blume";',
    "",
    "export default defineMeta({",
    `  pages: ${JSON.stringify(pages)},`,
    `  title: ${JSON.stringify(title)},`,
    "});",
    "",
  ].join("\n");

// ─── Run ────────────────────────────────────────────────────────────────

function main(): void {
  if (!existsSync(CLI_BUILD)) {
    throw new Error(
      "The CLI is not built. Run `pnpm --filter @howells/motif-cli build` first; turbo does this before `@motif/docs` builds."
    );
  }

  const scratch = realpathSync(mkdtempSync(join(tmpdir(), "motif-docs-home-")));

  try {
    const described = readDescribe(scratch, scratch);

    rmSync(OUT, { force: true, recursive: true });
    mkdirSync(OUT, { recursive: true });
    writeFileSync(
      join(OUT, "meta.ts"),
      meta("Commands", ["index", ...GROUPS.map((group) => group.folder)])
    );
    writeFileSync(join(OUT, "index.mdx"), indexPage(described));

    for (const group of GROUPS) {
      const folder = join(OUT, `(${group.folder})`);
      mkdirSync(folder, { recursive: true });
      writeFileSync(
        join(folder, "meta.ts"),
        meta(
          group.name,
          group.commands.map((spec) => spec.id)
        )
      );

      for (const spec of group.commands) {
        writeFileSync(
          join(folder, `${spec.id}.mdx`),
          commandPage(spec, factsFor(spec, described), described.common_options)
        );
      }
    }
  } finally {
    rmSync(scratch, { force: true, recursive: true });
  }
}

main();
