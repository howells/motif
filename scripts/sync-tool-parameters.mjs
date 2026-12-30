#!/usr/bin/env node
/**
 * Read the parameters accepted by each fal tool from public OpenAPI documents.
 * Run `node scripts/sync-tool-parameters.mjs` to update the table or add
 * `--check` to compare it with fal. This script never runs a model.
 */

import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { importSdkSource } from "./sdk-source.mjs";

const ROOT = join(import.meta.dirname, "..");

const TARGET = join(
  ROOT,
  "packages/motif-sdk/src/tool-parameters.generated.json"
);

const { FAL_TOOLS, FAL_TOOL_IDS } = await importSdkSource("tools.ts");

/** Present on nearly every endpoint and says nothing about what a tool can do. */
const PLUMBING = new Set(["sync_mode"]);

const ids = FAL_TOOL_IDS.toSorted((a, b) => (a < b ? -1 : a > b ? 1 : 0));
const endpoints = ids.map((id) => FAL_TOOLS[id].endpoint);

const fetched = spawnSync(
  "node",
  [join(ROOT, "scripts/fal-schema.mjs"), "--json", "--no-price", ...endpoints],
  { encoding: "utf-8", maxBuffer: 64 * 1024 * 1024 }
);

if (!fetched.stdout) {
  console.error(fetched.stderr || "fal-schema.mjs produced no output");
  process.exit(fetched.status ?? 1);
}

const schemas = JSON.parse(fetched.stdout);
const byEndpoint = Object.fromEntries(schemas.map((s) => [s.endpointId, s]));

const parameters = {};
let total = 0;

for (const id of ids) {
  const tool = FAL_TOOLS[id];
  const schema = byEndpoint[tool.endpoint];

  if (!schema || schema.error) {
    throw new Error(`${id}: ${schema?.error ?? "no schema"}`);
  }

  const media = new Set(schema.mediaFields);

  const params = schema.inputs
    .filter((input) => !media.has(input.key) && !PLUMBING.has(input.key))
    .sort((a, b) => a.key.localeCompare(b.key));

  total += params.length;
  parameters[id] = params.map(({ key, type, required, default: fallback }) => ({
    key,
    type,
    ...(required && { required: true }),
    ...(fallback !== undefined && { fallback }),
  }));
}

const formatted = execFileSync(
  join(ROOT, "node_modules/.bin/howells-oxfmt"),
  ["--stdin-filepath", TARGET],
  {
    cwd: ROOT,
    encoding: "utf-8",
    input: `${JSON.stringify(parameters, null, 2)}\n`,
  }
);

if (process.argv.includes("--check")) {
  const before = readFileSync(TARGET, "utf-8");

  if (before !== formatted) {
    console.error(
      "tool-parameters.generated.json is stale - fal's schemas have moved.\n" +
        "Run: node scripts/sync-tool-parameters.mjs"
    );
    process.exit(1);
  }

  console.log(`up to date - ${ids.length} tools, ${total} arguments`);
} else {
  writeFileSync(TARGET, formatted);
  console.log(`wrote ${TARGET}`);
  console.log(`${ids.length} tools, ${total} arguments`);
}
