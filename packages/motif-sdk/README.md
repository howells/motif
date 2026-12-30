# @howells/motif-sdk

[Motif](https://motif-sdk.dev) · [Node.js SDK guide](https://motif-sdk.dev/docs/sdk)

Use the same options for size, format and reference images across models. The [CLI](https://motif-sdk.dev/docs/quickstart) uses this SDK, so the same task and settings select the same model.

## Install

Use Node.js 22.12 or later. The examples use ES modules. Keep API keys on the server.

```bash
npm install @howells/motif-sdk
```

**Upgrading from 9.x?** The image client now returns `null` for unknown costs. Check `cost.usd` on each result and `totalCostUsd` on the result of `bestOfN()` before formatting or adding amounts. See the [upgrade notes](https://github.com/howells/motif/blob/main/packages/motif-sdk/CHANGELOG.md#upgrading-from-9x).

## Plan without calling fal

Start with `plan`. The `dryRun` option lets you check the model, endpoint, request body and cost offline without a key. The request may contain private prompts and image data, so log only the fields you need.

```ts
import { createMotif } from "@howells/motif-sdk";

const motif = createMotif();
const plan = motif.plan(
  "erase",
  { image: "https://example.com/room.png", prompt: "the chair" },
  { dryRun: true }
);

if (plan.isErr()) throw plan.error;
console.log(plan.value.model, plan.value.size, plan.value.cost);
```

## Run a task

[Set `FAL_KEY`](https://motif-sdk.dev/docs/setup#add-your-fal-key) or pass `falKey` to `createMotif()`. Each new request uses fal credits.

```ts
import { createMotif } from "@howells/motif-sdk";

const motif = createMotif();
const result = await motif.generate({
  prompt: "Three stoneware cups on a walnut shelf",
  aspect: "4:3",
  resolution: "2K",
});

if (result.isErr()) throw result.error;
console.log(result.value.files, result.value.cost);
```

Each task returns a `Result<TaskOutput, MotifError>` from `neverthrow`. Check `isErr()` before reading `result.value`. For example, invalid JSON from fal gives `result.error.code` of `INVALID_RESPONSE`.

- `files` contains temporary URLs. Download the files you want to keep. The [SDK guide](https://motif-sdk.dev/docs/sdk#run-a-task) shows how to save a PNG.
- `data` contains answers, points and other values. For a text answer from `ask`, read `data.output`. Text responses may have no files.
- `raw` contains the provider response. Keep the `requestId` when available, especially if you need to recover a queued run.

### Edit a local photo

Give `generate` a prompt and one or more `references`. Use `image` for the source of a task such as `cutout` or `erase`. Both fields accept HTTPS URLs or data URLs. For a local JPEG, read the file first.

```ts
import { readFile } from "node:fs/promises";

import { createMotif } from "@howells/motif-sdk";

const motif = createMotif();
const photo = await readFile("vase.jpg", "base64");
const edit = await motif.generate({
  prompt: "Change the glaze to deep green",
  references: ["data:image/jpeg;base64," + photo],
});

if (edit.isErr()) throw edit.error;
console.log(edit.value.files, edit.value.cost);
```

For video, supply an HTTPS URL in `video`. To upload bytes separately, call `motif.upload(bytes, contentType, fileName)`. This returns a **public URL** on success. For other tasks, see [example inputs for each method](https://motif-sdk.dev/docs/sdk#task-inputs).

Set `ephemeral: true` on the task to send `X-Fal-Store-IO: 0`. To request deletion of a run’s payloads, call `await motif.deletePayloads(requestId)` and check the result. Uploads to fal storage are separate.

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

Use `await motif.submit(task, input)` to start a request without waiting for completion. Save `{ plan, requestId }` from the successful result in private storage. For a completion callback, pass `{ webhookUrl }` with an HTTPS URL as the third argument.

| Method | Purpose |
| --- | --- |
| `status(plan, requestId)` | Check once for `queued`, `processing`, `completed` or `failed`. |
| `collect(plan, requestId)` | Fetch the output of a completed request. |
| `resumePlan(plan, requestId)` | Wait for the original request and fetch the result. |
| `resume(task, input, requestId)` | Resume with the original task and input when you didn’t keep the plan. |

For regular calls, `onSubmitted(requestId)` queues the task and gives you the ID as soon as fal accepts the request. With `onProgress(status, queuePosition, logs)`, you get queue updates and any new log messages. Adding `onProgress` queues image generation. Synchronous tasks have no progress updates. Check `runsQueued(plan, input)` before relying on callbacks.

See [the queue example](https://motif-sdk.dev/docs/sdk#queue-a-request). If a status check fails for a queued request, look for `error.requestId` and `error.details.endpoint`. A wrong or expired ID gives `REQUEST_NOT_FOUND`. A job failure on fal sets `details.jobFailed` to `true`.

### Recover a failed request

After `SUBMISSION_UNCERTAIN`, check the fal dashboard before trying again. fal may have accepted a paid request even if you saw a timeout, connection error or HTTP 5xx. Motif won’t resubmit automatically.

Motif retries temporary failures on status checks, result reads and storage requests. A rate limit (HTTP 429) also allows a retry. Set `retries` and `timeout` in `createMotif()` to change the defaults of three retries and 120,000 milliseconds per request. Pass `fetch` to supply your own transport.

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

Call a task by name with `motif.run(task, input)` or use a method such as `motif.cutout(input)`. The SDK also exports `ok`, `err`, `Result` and `ResultAsync` from `neverthrow`.

## Common types

- `MotifClient`, `MotifClientConfig`, `TaskInput`, `TaskOutput`, `TaskPlan`, `TaskFile`, `SubmitOptions`, `SubmittedTask`, `TaskStatus`
- `TaskId`, `Tier`, `TaskDefinition`, `RankedModel`, `TaskRequest`, `TaskResolution`, `ModelProfile`
- `AspectRatio`, `Resolution`, `CustomImageSize`, `ImageSizeBounds`, `MotifError`

## Image layer (`@howells/motif-sdk/image`)

Use `createMotifImage` to call OpenRouter, OpenAI, Replicate or fal directly. This ESM module uses the Vercel AI SDK’s `generateImage` interface. Supply the provider’s model ID. You get image bytes in `images[].uint8Array` and the format in `images[].mediaType`.

For example, to edit a room photo using a second image as a material reference, set `OPENROUTER_API_KEY` and supply both files.

```ts
import { readFile } from "node:fs/promises";

import { createMotifImage } from "@howells/motif-sdk/image";

const image = createMotifImage({ defaultProvider: "openrouter" });
const edited = await image.edit({
  model: "gemini-3.1-flash-image-preview",
  images: [await readFile("room.jpg"), await readFile("oak.jpg")],
  instruction: "Apply the oak texture from image 2 to the wall in image 1.",
});

if (edited.isErr()) throw edited.error;
console.log(edited.value.images.length, edited.value.cost);
```

As with the task client, check `isErr()` before reading the result. The image client returns a `Result<MotifImageResult, MotifError>`.

Set the environment variable for your provider or supply the key in `MotifImageConfig`.

| Provider | Environment variable | Notes |
| --- | --- | --- |
| `openrouter` | `OPENROUTER_API_KEY` | Default provider. Generate and edit with Gemini (`google/*`). Masks are unsupported. |
| `openai` | `OPENAI_API_KEY` | GPT Image 2.6 Flare and Sunburst |
| `replicate` | `REPLICATE_API_TOKEN` | flux-1.1-pro-ultra |
| `fal` | `FAL_KEY` | Models hosted on fal |

Pass the provider’s model ID to `generate()` or `edit()`. Check `cost.usd` and `cost.source` on the result. A source of `"table"` means the price is an estimate. If any call lacks a price, `usd` is `null`. For requests split across calls, `cost.totals` lists measured and estimated subtotals and the number of unpriced calls.

Both `gpt-image-2.6-flare` and `gpt-image-2.6-sunburst` support generation and multi-image editing. With `OPENAI_API_KEY` set, this example generates a new image.

```ts
import { createMotifImage } from "@howells/motif-sdk/image";

const image = createMotifImage({ defaultProvider: "openai" });
const generated = await image.generate({
  prompt: "A ceramic vase in soft window light",
  model: "gpt-image-2.6-flare",
});

if (generated.isErr()) throw generated.error;
console.log(generated.value.images.length, generated.value.cost);
```

[Flare](https://developers.openai.com/api/docs/models/gpt-image-2.6-flare) and [Sunburst](https://developers.openai.com/api/docs/models/gpt-image-2.6-sunburst) charge by the token. Unless the provider supplies a cost, you’ll see `{ usd: null, source: "unknown" }`. Use `providerOptions.openai` to set quality (`auto`, `low`, `medium`, `high`, `xhigh` or `max`) and `background: "transparent"`.

In the CLI and `createMotif()`, `sunburst` runs on fal and supports up to 16 reference images, masks and transparent backgrounds. A Sunburst dry run reports `null` for the cost.

### Choose the best of several images

Use `bestOfN()` to generate `n` candidates in parallel. Each request can incur a charge. Pass the same options as `generate()`, or include `images` and `instruction` for an edit. On providers that support seeds, each candidate uses `seed + index`.

```ts
import { createMotifImage } from "@howells/motif-sdk/image";

const image = createMotifImage({ defaultProvider: "openrouter" });
const result = await image.bestOfN({
  model: "gemini-3.1-flash-image-preview",
  prompt: "A plain room with a bare concrete wall",
  n: 3,
});

if (result.isErr()) throw result.error;
const { candidates, chosenIndex, costs, totalCostUsd } = result.value;
console.log(candidates.length, chosenIndex, costs, totalCostUsd);
```

By default, `best` is the first successful candidate in generation order. To choose by your own criteria, supply `judge(candidates, context)`. Return `{ index, reason }` with a zero-based index into the successful candidates and an optional reason. The result includes `chosenIndex` and `reason`. If every request fails, `bestOfN()` returns an error.

`totalCostUsd` is `null` when a successful candidate lacks a price. Use `costs.measured` and `costs.projected` for the two dollar subtotals and `costs.unknown` for the number of unpriced calls.

## Testing

```bash
pnpm --filter @howells/motif-sdk test
pnpm --filter @howells/motif-sdk typecheck
```
