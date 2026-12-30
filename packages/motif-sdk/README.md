# @howells/motif-sdk

[Motif](https://motif-sdk.dev) · [Node.js SDK guide](https://motif-sdk.dev/docs/sdk)

Public Node SDK for Motif: Task-first image, video and utility work on fal.ai, plus a provider-agnostic image layer.

## Install

```bash
npm install @howells/motif-sdk
```

## Run a Task

The Task client, `createMotif`, is the fal surface: name a Task and, optionally, a Tier, and Motif chooses the Model, builds its request and runs it on fal. `createMotifImage` (`@howells/motif-sdk/image`) is the provider-agnostic generate/edit layer across openrouter, openai, replicate, and fal. See [Image layer](#image-layer-howellsmotif-sdkimage) below.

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

Every Task function returns `Result<TaskOutput, MotifError>` from `neverthrow` and does not throw for fal request failures; check `isErr()` / `isOk()`.

Failures stay in the Result, including an invalid JSON response from fal (`INVALID_RESPONSE`). Billable requests (synchronous runs and queue submissions) are sent once and never retried: if fal gives no clear answer (a connection error, a timeout or a 5xx), the error is `SUBMISSION_UNCERTAIN` and says fal may have accepted and may bill for it, so check fal's dashboard before submitting again. Status polls, result fetches and storage calls cannot bill and are retried. Once fal has accepted a queued run, every failure after that carries `requestId` and `details.endpoint`; pass the id to `resume` to wait for the same job.

## Curated Models and Tiers

Motif uses five image Models: the ones on [Formguide's price and quality frontier](https://formguide.dev/image-editing), where no cheaper Model scores higher on Arena. The list was read on 27 December 2026 and changes only with a release. `TASKS.generate` and `TASKS.vary` expose the current choices, Tiers and evidence in `basis` and `rankedAt`.

| Tier | Models, first choice first |
| --- | --- |
| `quality` | GPT Image 2.5 Sunburst (`sunburst2.5`) |
| `balanced` (default) | GPT Image 2.6 Sunburst (`sunburst`), Nano Banana 3 (`banana3`), MAI Image 2.7 (`mai-image-2.7`) |
| `fast` | Muse Image 2 (`muse-image-2`), $0.01 |

Generating and editing share this order. A request the first choice can't do goes to the next Model that can. Explicit Models, Looks and pins take precedence.

Nano Banana 3 takes up to 14 References, makes 1K, 2K, 4K and 8K (the only Model with 8K), takes a `seed` (the only one that does), and always runs through fal's queue. It comes ahead of MAI Image 2.7 for those reasons, though MAI scores slightly higher.

Both Sunbursts take up to 16 References, make 0.5K to 4K, and run at `quality: "high"`; `params: { quality: "max" }` with an explicit `model` overrides it, for about four times the price of a new image. Arena scored 2.6 at medium, not `high`, and its benchmark carries a `note` saying so. Sunburst 2.6 also returns an animated GIF (`outputFormat: "gif"`, with `params.frame_count` and `params.frame_duration_ms`) or, from text, an SVG (`outputFormat: "svg"`), and takes `markup`: a transparent PNG of arrows, circles and notes the size of the image being edited, which guides a vary or an edit with References.

A plan carries `size`, the exact `{ width, height }` requested (null when the Model decides the pixels), and `modelProfile(id).sizing` says what each resolution tier means for that Model: tiers are not pixel counts. With no `outputFormat`, every Model that takes a format returns PNG (in the spelling its endpoint uses); a Model with no format setting is left alone, and `params.output_format` replaces the default. Asking for a format or markup limits the choice to Models that support it. The direct provider image layer described below has its own adapter capabilities and chooses no Model.

Except for Muse Image 2, the generation Models use token billing. Their plans report `cost: { usd: null, basis: "unknown" }`. When fal reports a USD amount, the output carries it as `measured`.

Compute-priced tools carry the rate even when fal omits usage. For example, `cutout` with BirefNet plans `{ basis: "unknown", usd: null, rate: { kind: "compute-second", usd: 0.000575 } }`. A reported USD amount takes precedence, including zero. Otherwise the finished response's [billable units](https://fal.ai/docs/documentation/model-apis/common-parameters) can supply `cost.billableUnits`. At 0.25 compute seconds the measured amount is $0.00014375. Without usage, `usd` stays `null`. Media duration and elapsed time never stand in for compute seconds.

Prices computed only from a request stay `projected`. `measured` includes reported prices and calculations based on actual units or output dimensions. [Nano Banana 3](https://fal.ai/models/google/nano-banana-3/api) reports the list price in `usage.cost`. Your invoice can reflect account discounts.

`sumCosts` returns the known subtotal and unpriced count. Keep projected amounts separate when reporting spend. Use `formatCost(usd, "amount")` for a measured result and `formatCost(usd, "total")` for a total.

Pass `onProgress(status, queuePosition)` to hear fal's queue state while a run waits: `"queued"` with its place in line, then `"processing"`, then `"completed"` (or `"failed"`). Passing it sends a generation through fal's queue, since only the queue reports state; a tool that runs synchronously reports nothing. The queue reports state, not a percentage.

Pass `onSubmitted(requestId)` to hear the request id the moment fal's queue accepts the run, before any wait. Keep it: after a restart, `motif.resume(task, input, requestId)` waits for that same job and returns its output, submitting nothing and so paying nothing twice. Passing `onSubmitted` also queues the run; `runsQueued(plan, input)` says whether a run will queue, and only a queued run has an id to resume.

A caller that cannot keep the input, which may include whole images, keeps the plan instead: `plan` is plain JSON, and `motif.resumePlan(plan, requestId)` reads the same job from it. A body with a placeholder for an image still reads the output and uses the same cost rules as a direct run. A request fal has no record of, because the id is wrong, belongs to another endpoint or has expired, is `REQUEST_NOT_FOUND` (status 404). A job fal reports failed returns fal's own error with `details.jobFailed: true`.

## Plan without calling fal

`plan(task, input, { dryRun: true })` resolves the Model and returns the endpoint, body and projected cost with no I/O and no key.

```ts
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

- `createMotif` - the Task client: one function per Task plus `run`, `plan`, `upload` and `deletePayloads`.
- `TASKS`, `TASK_IDS`, `TIERS`, `resolveTask`, `modelProfile`, `tierChangesChoice` - the Task registry and Model resolution.
- `createMotifImage` (`@howells/motif-sdk/image`) - provider-agnostic generate/edit/best-of-N across openrouter, openai, replicate, and fal.
- `ASPECT_RATIOS`, `RESOLUTIONS`, `FORMAT_PRESETS` - shared sizing metadata.
- `LOOKS`, `CREATIVE_TAXONOMY`, `enrichPrompt`, `validateCreativeDirection` - house looks, shots, lenses and moods.
- `formatCost`, `sumCosts` - cost formatting and totals.
- `getFalKeyFromEnv` - `@howells/envy` backed key parsing.
- Re-exported `neverthrow` helpers: `ok`, `err`, `Result`, `ResultAsync`.

## Common types

- `MotifClient`, `MotifClientConfig`, `TaskInput`, `TaskOutput`, `TaskPlan`, `TaskFile`
- `TaskId`, `Tier`, `TaskDefinition`, `RankedModel`, `TaskRequest`, `TaskResolution`, `ModelProfile`
- `AspectRatio`, `Resolution`, `CustomImageSize`, `ImageSizeBounds`, `MotifError`

## Image layer (`@howells/motif-sdk/image`)

The provider-agnostic image generation + editing layer, for callers who choose the provider and model themselves. It is an ESM-only subpath export, built on the Vercel AI SDK image interface (`ai`'s `generateImage`).

```bash
npm install @howells/motif-sdk
```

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

Both `generate()` and `edit()` return `Result<MotifImageResult, MotifError>`, matching the rest of the SDK — no throws, check `isOk()` / `isErr()`.

Four providers are implemented, each reading its own API key from the environment (or a `MotifImageConfig` override):

| Provider | Env var | Notes |
| --- | --- | --- |
| `openrouter` | `OPENROUTER_API_KEY` | Default provider; Gemini gen + edit through OpenRouter (`google/*`), no masks |
| `openai` | `OPENAI_API_KEY` | GPT Image 2.6 Flare and Sunburst |
| `replicate` | `REPLICATE_API_TOKEN` | flux-1.1-pro-ultra |
| `fal` | `FAL_KEY` | fal-hosted adapter |

`generate()` and `edit()` take a provider model id; Task resolution chooses which model to pass, not the image layer. Every result carries a normalised per-call `cost: { usd, source }`. A table price is an estimate. If any call lacks a price, `usd` is `null`. For a split request, `cost.totals` carries measured and projected USD and the unpriced call count.

Both `gpt-image-2.6-flare` and `gpt-image-2.6-sunburst` support generation and multi-image editing:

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

These models use token-based billing. Motif has no static per-image estimate for them, so `cost` is `{ usd: null, source: "unknown" }` unless the provider supplies a cost. See the official [Flare](https://developers.openai.com/api/docs/models/gpt-image-2.6-flare) and [Sunburst](https://developers.openai.com/api/docs/models/gpt-image-2.6-sunburst) model pages. Set quality (`auto`, `low`, `medium`, `high`, `xhigh` or `max`) and `background: "transparent"` through `providerOptions.openai`. The Task client and the CLI run Sunburst on fal as `sunburst`, with up to 16 edit references, masks and transparent backgrounds. Fal generation estimates are `null` (metered).

### Best-of-N with an injectable judge

`bestOfN()` generates `n` candidates in parallel and picks a winner. It reuses the same options as `generate()` (text→image) or `edit()` (pass `images` for the edit path), plus `n` and an optional `judge`. When a `seed` is given each candidate uses `seed + index`, so the N vary. The judge is a caller-provided function — the layer takes no text-client dependency, so it pairs well with `@howells/ai`'s vision client but does not require it. Omit the judge and candidate 0 wins.

```ts
const best = await img.bestOfN({
  prompt: "a plain room, bare concrete wall",
  n: 4,
  seed: 100, // candidates get seeds 100, 101, 102, 103
  // Caller-provided judge: receives the successful candidates + context,
  // returns the winning index. Wire in @howells/ai here if you want a vision judge.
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

If some candidates fail, the judge sees only the survivors; if all `n` fail, `bestOfN()` returns `Result.err`.

## Testing

```bash
pnpm --filter @howells/motif-sdk test
pnpm --filter @howells/motif-sdk typecheck
```
