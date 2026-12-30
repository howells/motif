#!/usr/bin/env node
/**
 * Print the real input shape, output shape, and price of a fal endpoint.
 * Registry entries in packages/motif-sdk/src/tool-registry/* must match what
 * this prints — endpoint ids, input field names and output keys guessed from a
 * model page are wrong often enough to matter, and a wrong entry only fails at
 * runtime, after the call has been billed.
 *
 * Schemas come from fal's public OpenAPI documents. Unit prices require
 * FAL_KEY for fal's read-only pricing API. The public cards round tiny prices
 * to zero. Check the model's documentation for tiers and unit semantics.
 * This maintenance command never runs a model.
 *
 *   node scripts/fal-schema.mjs fal-ai/sam-3/image
 *   node scripts/fal-schema.mjs --json fal-ai/patina fal-ai/qwen-image-layered
 *   node scripts/fal-schema.mjs --no-price fal-ai/sam-3/image   # schema only
 */

import { importSdkSource } from "./sdk-source.mjs";

const OPENAPI = "https://fal.ai/api/openapi/queue/openapi.json?endpoint_id=";
const PRICING = "https://api.fal.ai/v1/models/pricing";

/** Follow a local `#/components/schemas/X` ref one level. */
function deref(schemas, node) {
  if (node && typeof node.$ref === "string") {
    const name = node.$ref.split("/").at(-1);

    return schemas[name] ?? {};
  }

  return node ?? {};
}

/** Render a property's type compactly: `string`, `list[string]`, `enum(a|b)`. */
function typeOf(schemas, prop) {
  const node = deref(schemas, prop);

  if (Array.isArray(node.enum)) {
    return `enum(${node.enum.join("|")})`;
  }

  if (node.type === "array") {
    return `list[${typeOf(schemas, node.items)}]`;
  }

  if (Array.isArray(node.anyOf)) {
    return node.anyOf
      .map((entry) => typeOf(schemas, entry))
      .filter((name) => name !== "null")
      .join("|");
  }

  return node.type ?? node.title ?? "object";
}

function pick(schemas, suffix) {
  const name = Object.keys(schemas).find((key) => key.endsWith(suffix));

  return name ? { name, schema: schemas[name] } : null;
}

/** Preserve fal's original unit and full USD rate, including fractional cents. */
async function fetchPrice(endpointId, apiKey) {
  const url = new URL(PRICING);
  url.searchParams.set("endpoint_id", endpointId);

  const response = await fetch(url, {
    headers: { Authorization: `Key ${apiKey}` },
    redirect: "error",
  });

  if (!response.ok) {
    throw new Error(
      `Pricing for ${endpointId} failed (HTTP ${response.status}).`
    );
  }

  const { prices } = await response.json();
  const row = prices.find((entry) => entry.endpoint_id === endpointId);

  if (
    row?.currency !== "USD" ||
    !Number.isFinite(row.unit_price) ||
    row.unit_price < 0 ||
    !row.unit
  ) {
    throw new Error(`No USD rate and unit for ${endpointId}.`);
  }

  return { price: row.unit_price, unit: row.unit };
}

async function describe(endpointId, apiKey) {
  const response = await fetch(`${OPENAPI}${encodeURIComponent(endpointId)}`);

  if (!response.ok) {
    return {
      endpointId,
      error: `HTTP ${response.status} — endpoint id not found`,
    };
  }

  const doc = await response.json();
  const schemas = doc.components?.schemas ?? {};
  const input = pick(schemas, "Input");
  const output = pick(schemas, "Output");

  if (!input || !output) {
    return { endpointId, error: "no Input/Output schema in document" };
  }

  const required = new Set(input.schema.required);

  const inputs = Object.entries(input.schema.properties ?? {}).map(
    ([key, prop]) => {
      const fallback = deref(schemas, prop).default;

      return {
        key,
        required: required.has(key),
        type: typeOf(schemas, prop),
        ...(fallback !== undefined && { default: fallback }),
      };
    }
  );

  return {
    endpointId,
    inputs,
    // The registry's `inputField` must be one of these, and its `outputKeys`
    // must all appear in `outputs`. Keep this in step with the `inputField`
    // and `referenceField` unions in packages/motif-sdk/src/tool-types.ts: a field missing here reads
    // as "no media input" and gets an endpoint wrongly dropped.
    mediaFields: inputs
      .filter(({ key }) =>
        /^(image_url|image_urls|input_image_url|mask_image_url|mask_url|person_image_url|product_image_url|video_url)$/.test(
          key
        )
      )
      .map(({ key }) => key),
    outputs: Object.keys(output.schema.properties ?? {}),
    ...(apiKey && { price: await fetchPrice(endpointId, apiKey) }),
  };
}

const args = process.argv.slice(2);
const asJson = args.includes("--json");
const withPrice = !args.includes("--no-price");
const ids = args.filter((arg) => !arg.startsWith("--"));

if (ids.length === 0) {
  console.error(
    "usage: node scripts/fal-schema.mjs [--json] [--no-price] <endpoint-id>..."
  );
  process.exit(2);
}

const env = withPrice ? await importSdkSource("env.ts") : undefined;
const apiKey = env?.getFalKeyFromEnv();

if (withPrice && !apiKey?.trim()) {
  console.error(
    "Set FAL_KEY to read unit prices or pass --no-price for the public schema alone."
  );
  process.exit(2);
}

const results = [];

for (const id of ids) {
  results.push(await describe(id, apiKey));
}

if (asJson) {
  console.log(JSON.stringify(results, null, 2));
} else {
  for (const result of results) {
    if (result.error) {
      console.log(`\n✗ ${result.endpointId}\n  ${result.error}`);
      continue;
    }

    console.log(`\n✓ ${result.endpointId}`);
    console.log(
      `  media in : ${result.mediaFields.length > 0 ? result.mediaFields.join(", ") : "(none)"}`
    );
    console.log(`  outputs  : ${result.outputs.join(", ")}`);
    const required = result.inputs.filter((entry) => entry.required);

    if (required.length > 0) {
      console.log(
        `  required : ${required.map((entry) => `${entry.key}:${entry.type}`).join(", ")}`
      );
    }

    const defaulted = result.inputs.filter(
      (entry) => entry.default !== undefined
    );

    if (defaulted.length > 0) {
      console.log(
        `  defaults : ${defaulted.map((entry) => `${entry.key}=${JSON.stringify(entry.default)}`).join(", ")}`
      );
    }

    if (withPrice) {
      console.log(`  price    : $${result.price.price}/${result.price.unit}`);
    }
  }
}

if (results.some((result) => result.error)) {
  process.exit(1);
}
