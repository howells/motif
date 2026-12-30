# @howells/motif-sdk

[Motif](https://motif-sdk.dev) · [Node.js SDK guide](https://motif-sdk.dev/docs/sdk)

Use the same options for size, format and reference images across models. The [CLI](https://motif-sdk.dev/docs/quickstart) uses this SDK, so the same task and settings select the same model.

## Install

```bash
npm install @howells/motif-sdk
```

**Upgrading from 9.x?** The image client now returns `null` for unknown costs. Check `cost.usd` on each result and `totalCostUsd` on the result of `bestOfN()` before formatting or adding amounts. See the [upgrade notes](https://github.com/howells/motif/blob/main/packages/motif-sdk/CHANGELOG.md#upgrading-from-9x).

## Run a task

Set `FAL_KEY` and use `createMotif()` to run tasks on fal. Motif chooses a model for each task. You can [preview the request](#plan-without-calling-fal) for free before using your fal credits.

To choose a provider and model yourself, see [the image layer](#image-layer-howellsmotif-sdkimage).

```ts
import { createMotif } from "@howells/motif-sdk";

const motif = createMotif(); // reads FAL_KEY

const result = await motif.generate({
  prompt: "editorial product photo",
  resolution: "2K",
  tier: "quality",
});

if (result.isErr()) {
  throw result.error;
}

console.log(result.value.model, result.value.files[0]?.url, result.value.cost);
```

Each task returns a `Result<TaskOutput, MotifError>` from `neverthrow`. Check `isErr()` before reading `result.value`. For example, if fal sends invalid JSON, `result.error.code` is `INVALID_RESPONSE`.

### Recover a failed request

If you get `SUBMISSION_UNCERTAIN`, check your fal dashboard before trying again. A timeout, connection error or HTTP 5xx can happen after fal accepts a paid request. Motif won’t resubmit the request automatically.

If a status check fails for a queued request that fal has accepted, the error includes `requestId` and `details.endpoint`. Use `motif.resume(task, input, requestId)` with the original task and input to retrieve the result without paying for a second run.

Motif retries status checks, result downloads and storage requests after temporary failures. A rate limit (HTTP 429) also allows a retry because fal declined the request before starting work.

## Curated models and tiers

The five models below were selected using [Formguide’s image rankings](https://formguide.dev/image-editing) on 27 December 2026. At the time, no cheaper model had a higher Arena score. The rankings in Motif change only with a release. See `basis` and `rankedAt` in `TASKS.generate` and `TASKS.vary`.

| Tier | Models in order of preference |
| --- | --- |
| `quality` | GPT Image 2.5 Sunburst (`sunburst2.5`) |
| `balanced` (default) | GPT Image 2.6 Sunburst (`sunburst`), Nano Banana 3 (`banana3`), MAI Image 2.7 (`mai-image-2.7`) |
| `fast` | Muse Image 2 (`muse-image-2`), $0.01 |

Generation and editing use the same order. Motif picks the first model in your tier that supports your options. An explicit `model` takes priority, followed by the default model for a look, then a model pinned in your configuration.

Nano Banana 3 ranks ahead of MAI Image 2.7 despite a slightly lower Arena score. Of the five models, only Nano Banana 3 supports `seed` and 8K output. You can use up to 14 reference images and choose 1K, 2K, 4K or 8K. All Nano Banana 3 requests go through fal’s queue.

Both Sunburst models support up to 16 reference images and resolutions from 0.5K to 4K. The default quality is `"high"`. To use `params: { quality: "max" }`, specify the model explicitly. For a new image, `"max"` costs about four times as much. Arena tested Sunburst 2.6 at `"medium"`, as noted in `benchmark.note`.

Sunburst 2.6 also supports animated GIFs (`outputFormat: "gif"` with `params.frame_count` and `params.frame_duration_ms`) and text-to-SVG (`outputFormat: "svg"`). To guide an edit or variation, pass `markup` as a transparent PNG the same size as the source image. Mark the changes with arrows, circles or notes.

### Size and format

Check `size` on the plan for the exact `{ width, height }` requested. A value of `null` means the request leaves the dimensions open. Use `modelProfile(id).sizing` to check which dimensions a resolution such as `2K` represents for each model.

PNG is the default for models with a format setting. You can override the default with `outputFormat` or `params.output_format`. When you specify a format or supply markup, Motif considers only models that support your request. The [image layer](#image-layer-howellsmotif-sdkimage) has different options for each provider.

### Costs

All the generation models except Muse Image 2 charge by the token, so the cost of a dry run is `{ usd: null, basis: "unknown" }`. If fal reports a charge, the result uses that amount, including zero.

For models billed by compute time, you can check the rate before a run. For example, here’s the cost on a `cutout` plan using BirefNet.

```json
{
  "basis": "unknown",
  "usd": null,
  "rate": { "kind": "compute-second", "usd": 0.000575 }
}
```

If fal reports [billable units](https://fal.ai/docs/documentation/model-apis/common-parameters) without a dollar amount, Motif multiplies `cost.billableUnits` by the rate. At 0.25 compute seconds the total is $0.00014375. Without a charge or billable units, `usd` stays `null`. Neither the length of a video nor the time spent waiting measures compute usage.

A `projected` cost is an estimate based on the request. A `measured` cost comes from fal or from actual usage, such as the dimensions of an image billed by the megapixel. [Nano Banana 3](https://fal.ai/models/google/nano-banana-3/api) reports the list price in `usage.cost`. Account discounts can affect your invoice.

`sumCosts` returns the known subtotal and the number of unpriced calls. Keep estimates separate from measured costs. Use `formatCost(usd, "amount")` for a single charge and `formatCost(usd, "total")` for a total.

### Queue progress and recovery

Pass `onProgress(status, queuePosition)` to track a request through fal’s queue. You’ll get `"queued"` with a position, then `"processing"` and finally `"completed"` or `"failed"`. There’s no progress percentage. Passing `onProgress` queues image generation. Synchronous tasks don’t report progress.

Pass `onSubmitted(requestId)` to queue a task and save the ID as soon as fal accepts the request. Check `runsQueued(plan, input)` to see whether a task will use the queue. Only queued tasks have a resumable ID.

After a restart, call `motif.resume(task, input, requestId)` with the original task and input. If you saved the plan as JSON, you can use `motif.resumePlan(plan, requestId)` instead. You can replace large images in the saved request body with placeholders. Motif can still fetch the result and apply the same pricing rules.

An incorrect or expired ID, or an ID for a different endpoint, gives `REQUEST_NOT_FOUND` (HTTP 404). If the task failed on fal, you’ll get the provider error with `details.jobFailed: true`.

## Plan without calling fal

Use `motif.plan` with `dryRun: true` to check the model, request body, endpoint and estimated cost. Like `motif --dry-run` in the CLI, this works offline without a key.

```ts
import { createMotif } from "@howells/motif-sdk";

const motif = createMotif();
const plan = motif.plan(
  "erase",
  {
    image: "https://example.com/room.png",
    prompt: "the chair",
  },
  { dryRun: true }
);

if (plan.isOk()) {
  console.log(plan.value.model, plan.value.cost);
}
```

## Main exports

| What you want to do | Exports |
| --- | --- |
| Run or plan a task on fal | `createMotif` |
| List tasks and tiers | `TASKS`, `TASK_IDS`, `TIERS` |
| Check which model a task will use and what the model supports | `resolveTask`, `modelProfile`, `tierChangesChoice` |
| Choose a provider and model directly | `createMotifImage` from `@howells/motif-sdk/image` |
| Check sizes and aspect ratios | `ASPECT_RATIOS`, `RESOLUTIONS`, `FORMAT_PRESETS` |
| Work with looks, shots, lenses and moods | `LOOKS`, `CREATIVE_TAXONOMY`, `enrichPrompt`, `validateCreativeDirection` |
| Format prices and add up costs | `formatCost`, `sumCosts` |
| Read `FAL_KEY` from the environment | `getFalKeyFromEnv` |

The client from `createMotif()` includes a method for each task as well as `run`, `plan`, `upload` and `deletePayloads`. The SDK also exports `ok`, `err`, `Result` and `ResultAsync` from `neverthrow`.

## Common types

- `MotifClient`, `MotifClientConfig`, `TaskInput`, `TaskOutput`, `TaskPlan`, `TaskFile`
- `TaskId`, `Tier`, `TaskDefinition`, `RankedModel`, `TaskRequest`, `TaskResolution`, `ModelProfile`
- `AspectRatio`, `Resolution`, `CustomImageSize`, `ImageSizeBounds`, `MotifError`

## Image layer (`@howells/motif-sdk/image`)

Import `createMotifImage` from `@howells/motif-sdk/image` to use OpenRouter, OpenAI, Replicate or fal directly. This module requires ESM and uses the Vercel AI SDK’s `generateImage` interface.

```ts
import { createMotifImage } from "@howells/motif-sdk/image";

const img = createMotifImage({ defaultProvider: "openrouter" });

// text -> image
const generated = await img.generate({
  model: "gemini-3.1-flash-image-preview",
  prompt: "a plain room, bare concrete wall",
  aspectRatio: "1:1",
});

// multi-image edit (images + instruction -> image out; masks need the openai provider)
const edited = await img.edit({
  model: "gemini-3.1-flash-image-preview",
  images: [roomBytes, tileBytes],
  instruction: "Apply the oak texture from image 2 onto the wall in image 1.",
});

if (edited.isOk()) {
  edited.value.images; // MotifImageFile[]
  edited.value.cost; // { usd, source: "provider-metadata" | "billable-units" | "table" | "unknown" }
  edited.value.provider; // resolved ImageProviderId
  edited.value.model; // resolved model id
}
```

Check `isOk()` or `isErr()` on the `Result<MotifImageResult, MotifError>` from `generate()` and `edit()`.

Set the environment variable for your provider or supply the key in `MotifImageConfig`.

| Provider | Environment variable | Notes |
| --- | --- | --- |
| `openrouter` | `OPENROUTER_API_KEY` | Default provider. Generate and edit with Gemini (`google/*`). Masks are unsupported. |
| `openai` | `OPENAI_API_KEY` | GPT Image 2.6 Flare and Sunburst |
| `replicate` | `REPLICATE_API_TOKEN` | flux-1.1-pro-ultra |
| `fal` | `FAL_KEY` | Models hosted on fal |

Pass the provider’s model ID to `generate()` or `edit()`. Check `cost.usd` and `cost.source` on the result. A source of `"table"` means the price is an estimate. If any call lacks a price, `usd` is `null`. For requests split across calls, `cost.totals` lists measured and estimated subtotals and the number of unpriced calls.

Both `gpt-image-2.6-flare` and `gpt-image-2.6-sunburst` support generation and multi-image editing.

```ts
const image = createMotifImage({ defaultProvider: "openai" });
const generated = await image.generate({
  prompt: "A ceramic vase in soft window light",
  model: "gpt-image-2.6-flare",
});
const refined = await image.edit({
  images: [referenceBytes],
  instruction: "Change only the vase glaze to deep green",
  model: "gpt-image-2.6-sunburst",
});
```

[Flare](https://developers.openai.com/api/docs/models/gpt-image-2.6-flare) and [Sunburst](https://developers.openai.com/api/docs/models/gpt-image-2.6-sunburst) charge by the token. Unless the provider supplies a cost, you’ll see `{ usd: null, source: "unknown" }`. Use `providerOptions.openai` to set quality (`auto`, `low`, `medium`, `high`, `xhigh` or `max`) and `background: "transparent"`.

In the CLI and `createMotif()`, `sunburst` runs on fal and supports up to 16 reference images, masks and transparent backgrounds. A Sunburst dry run reports `null` for the cost.

### Choose the best of several images

Use `bestOfN()` to generate `n` candidates in parallel. Pass the same options as `generate()`, or include `images` for an edit. If you set `seed`, each candidate uses `seed + index`.

Supply a `judge` function to choose between the successful results. You can use any scoring method, including the vision client in `@howells/ai`. Without a judge, you get the first successful result.

```ts
const best = await img.bestOfN({
  prompt: "a plain room, bare concrete wall",
  n: 4,
  seed: 100, // candidates get seeds 100, 101, 102, 103
  // Return an index into the list of successful candidates.
  judge: async (candidates, context) => {
    // ...score candidates[i].images[0] against context.prompt...
    return { index: 0, reason: "sharpest wall texture" };
  },
});

if (best.isOk()) {
  best.value.best; // the winning MotifImageResult
  best.value.chosenIndex; // its index within candidates
  best.value.reason; // the judge's rationale, if any
  best.value.candidates; // every successful candidate (generation order)
  best.value.totalCostUsd; // null if any successful candidate lacks a price
  best.value.costs; // measured USD, projected USD and unpriced call count
}
```

If all `n` requests fail, `bestOfN()` returns an error result.

## Testing

```bash
pnpm --filter @howells/motif-sdk test
pnpm --filter @howells/motif-sdk typecheck
```
