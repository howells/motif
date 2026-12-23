// This spends no credits: it only fetches fal's public OpenAPI schema documents
// and never runs a model.
//
// Checks both registries against fal's live OpenAPI documents. Every endpoint
// must still exist. A tool's `outputKeys` and the inputs Motif sends it must be
// in its schema, and every request a generation Model's entry allows must be one
// fal accepts: each field known, each value inside its enum or limits.
// A stale entry otherwise fails only at runtime, for whoever runs it first.
//
// Mirrors the fetch-and-parse approach in scripts/fal-schema.mjs.

import { describe, expect, it } from "vitest";

import { ASPECT_RATIOS, RESOLUTIONS } from "../src/aspects";
import { outputFormatsOf } from "../src/capabilities";
import { isRecord } from "../src/fal-parse";
import { buildGenerateBody } from "../src/generate";
import { MODELS } from "../src/models";
import type { FalToolConfig } from "../src/tool-types";
import { FAL_TOOL_IDS, FAL_TOOLS } from "../src/tools";
import type { FalToolId } from "../src/tools";
import type { GenerateOptions, ModelConfig } from "../src/types";

const OPENAPI_URL =
  "https://fal.ai/api/openapi/queue/openapi.json?endpoint_id=";
const REQUEST_TIMEOUT_MS = 30_000;
const MAX_CONCURRENCY = 6;
const IMAGE = "https://example.com/image.png";

const describeDrift =
  process.env.RUN_REGISTRY_DRIFT === "1" ? describe : describe.skip;

type Schema = Record<string, unknown>;

interface EndpointSchema {
  input: Schema;
  outputKeys: string[];
  schemas: Schema;
}

function propertiesOf(schema: unknown): Schema {
  return isRecord(schema) && isRecord(schema.properties)
    ? schema.properties
    : {};
}

async function fetchSchema(endpoint: string): Promise<EndpointSchema | string> {
  const url = `${OPENAPI_URL}${encodeURIComponent(endpoint)}`;
  const response = await fetch(url, {
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (response.status === 404) {
    return `${endpoint} is gone from fal`;
  }
  if (!response.ok) {
    throw new Error(`fal returned HTTP ${response.status} for ${url}`);
  }
  const doc: unknown = await response.json();
  const schemas =
    isRecord(doc) &&
    isRecord(doc.components) &&
    isRecord(doc.components.schemas)
      ? doc.components.schemas
      : {};
  const named = (suffix: string): unknown =>
    Object.entries(schemas).find(([name]) => name.endsWith(suffix))?.[1];
  const input = named("Input");
  const outputKeys = Object.keys(propertiesOf(named("Output")));
  if (!isRecord(input) || outputKeys.length === 0) {
    return `${endpoint} has no input or output schema`;
  }
  return { input, outputKeys, schemas };
}

/** Whether fal's schema for one field takes this value. */
function accepts(schemas: Schema, schema: unknown, value: unknown): boolean {
  if (!isRecord(schema)) {
    return true;
  }
  if (typeof schema.$ref === "string") {
    return accepts(schemas, schemas[schema.$ref.split("/").pop() ?? ""], value);
  }
  const options = schema.anyOf ?? schema.oneOf ?? schema.allOf;
  if (Array.isArray(options)) {
    return options.some((option) => accepts(schemas, option, value));
  }
  if (Array.isArray(schema.enum)) {
    return schema.enum.includes(value);
  }
  switch (schema.type) {
    case "array": {
      return (
        Array.isArray(value) &&
        value.length <= Number(schema.maxItems ?? Number.POSITIVE_INFINITY)
      );
    }
    case "boolean": {
      return typeof value === "boolean";
    }
    case "integer":
    case "number": {
      return (
        typeof value === "number" &&
        value <= Number(schema.maximum ?? Number.POSITIVE_INFINITY) &&
        value >= Number(schema.minimum ?? Number.NEGATIVE_INFINITY)
      );
    }
    case "null": {
      return value === null;
    }
    case "object": {
      return isRecord(value);
    }
    default: {
      return typeof value === "string";
    }
  }
}

/** What fal would refuse in this request body. */
function refusedFields(schema: EndpointSchema, body: Schema): string[] {
  const properties = propertiesOf(schema.input);
  const required = Array.isArray(schema.input.required)
    ? schema.input.required.map(String)
    : [];
  return [
    ...required
      .filter((key) => !(key in body))
      .map((key) => `needs ${key}, which Motif does not send`),
    ...Object.entries(body).flatMap(([key, value]) => {
      if (!(key in properties)) {
        return [`has no ${key}`];
      }
      return accepts(schema.schemas, properties[key], value)
        ? []
        : [`does not take ${key} ${JSON.stringify(value).slice(0, 80)}`];
    }),
  ];
}

/** Requests that between them use everything a generation Model's entry claims. */
function claimedRequests(
  model: string,
  config: ModelConfig,
  editing: boolean
): GenerateOptions[] {
  const base: GenerateOptions = {
    model,
    prompt: "a chair",
    ...(editing && {
      editImageUrls: Array.from(
        { length: config.maxReferenceImages ?? 1 },
        () => IMAGE
      ),
    }),
  };
  const has = (
    claimed: boolean | undefined,
    options: Partial<GenerateOptions>
  ): GenerateOptions[] => (claimed === true ? [{ ...base, ...options }] : []);
  const aspects = config.supportedAspects ?? ASPECT_RATIOS;
  const resolutions = config.supportedResolutions ?? RESOLUTIONS;
  const formats = outputFormatsOf(config, editing);
  return [
    base,
    ...(config.supportsAspect
      ? aspects.flatMap((aspect) => has(true, { aspect }))
      : []),
    ...(config.supportsResolution
      ? resolutions.flatMap((resolution) =>
          has(true, { aspect: "1:1", resolution })
        )
      : []),
    ...(config.supportsOutputFormat === true
      ? formats.flatMap((outputFormat) => has(true, { outputFormat }))
      : []),
    ...(config.supportedQualities ?? []).flatMap((quality) =>
      has(true, { quality })
    ),
    ...has(config.supportsNumImages, { numImages: config.maxCount }),
    ...has(config.supportsBackground, { transparent: true }),
    ...has(config.supportsExpandPrompt, { expandPrompt: true }),
    ...has(config.supportsGuidanceScale, { guidanceScale: 3 }),
    ...has(config.supportsInferenceSteps, { numInferenceSteps: 20 }),
    ...has(config.supportsLimitGenerations, { limitGenerations: true }),
    ...has(editing && config.supportsMaskImage, { maskImageUrl: IMAGE }),
    ...has(editing && config.supportsMarkupImage, { markupImageUrl: IMAGE }),
    ...has(config.supportsNegativePrompt, { negativePrompt: "blur" }),
    ...has(config.supportsRenderingSpeed, { renderingSpeed: "TURBO" }),
    ...has(config.supportsSafetyChecker, { enableSafetyChecker: true }),
    ...has(config.supportsSafetyTolerance, { safetyTolerance: "2" }),
    ...has(config.supportsSeed, { seed: 7 }),
    ...has(config.supportsSyncMode, { syncMode: true }),
    ...has(config.supportsThinkingLevel, { thinkingLevel: "high" }),
    ...has(config.supportsWebSearch, { enableWebSearch: true }),
  ];
}

/** Everything wrong with one Model's entry. */
async function modelDrift(id: string, config: ModelConfig): Promise<string[]> {
  if (config.type !== "generation") {
    const schema = await fetchSchema(config.endpoint);
    if (typeof schema === "string") {
      return [schema];
    }
    const properties = propertiesOf(schema.input);
    return [config.scaleField, config.startFrameField]
      .filter((key) => key !== undefined && !(key in properties))
      .map((key) => `${config.endpoint} has no ${key}`);
  }
  const problems: string[] = [];
  for (const editing of config.supportsEdit ? [false, true] : [false]) {
    const requests = claimedRequests(id, config, editing).flatMap((options) => {
      try {
        return [buildGenerateBody(options)];
      } catch {
        // Motif refuses this combination itself, so fal never sees it.
        return [];
      }
    });
    const [first] = requests;
    if (first === undefined) {
      problems.push("Motif refuses even a plain request");
      continue;
    }
    const schema = await fetchSchema(first.endpoint);
    if (typeof schema === "string") {
      problems.push(schema);
      continue;
    }
    const refused = requests.flatMap(({ body }) => refusedFields(schema, body));
    problems.push(
      ...[...new Set(refused)].map((what) => `${first.endpoint} ${what}`)
    );
  }
  return problems;
}

/** Everything wrong with one tool's entry. */
async function toolDrift(id: FalToolId): Promise<string[]> {
  const tool: FalToolConfig = FAL_TOOLS[id];
  const schema = await fetchSchema(tool.endpoint);
  if (typeof schema === "string") {
    return [schema];
  }
  const properties = propertiesOf(schema.input);
  const sent = [tool.inputField, ...Object.keys(tool.defaultOptions ?? {})];
  return [
    ...sent
      .filter((key) => !(key in properties))
      .map((key) => `${tool.endpoint} has no input ${key}`),
    ...tool.outputKeys
      .filter((key) => !schema.outputKeys.includes(key))
      .map((key) => `${tool.endpoint} no longer returns ${key}`),
  ];
}

/** Run `check` over every id, a few at once, and list what each found. */
async function findDrift<Id extends string>(
  ids: readonly Id[],
  check: (id: Id) => Promise<string[]>
): Promise<string[]> {
  const found: string[] = [];
  const queue = [...ids];
  await Promise.all(
    Array.from({ length: MAX_CONCURRENCY }, async () => {
      for (let id = queue.shift(); id !== undefined; id = queue.shift()) {
        const problems = await check(id);
        found.push(...problems.map((problem) => `${id}: ${problem}`));
      }
    })
  );
  return found.toSorted();
}

describeDrift("fal registry drift", () => {
  it("keeps every tool's endpoint, inputs and outputs as fal has them", async () => {
    const drift = await findDrift(FAL_TOOL_IDS, toolDrift);
    expect(drift).toStrictEqual([]);
  }, 300_000);

  it("claims only requests fal takes on every Model", async () => {
    const drift = await findDrift(Object.keys(MODELS), async (id) => {
      const config = MODELS[id];
      return config === undefined ? [] : await modelDrift(id, config);
    });
    expect(drift).toStrictEqual([]);
  }, 300_000);
});
