# @howells/motif-sdk

Public Node SDK for Motif: Task-first image, video and utility work on fal.ai, plus a provider-agnostic image layer.

## Install

```bash
npm install @howells/motif-sdk
```

## Run a Task

The Task client, `createMotif`, is the fal surface: name a Task and, optionally, a Tier, and Motif chooses the Model, builds its request and runs it on fal. `createMotifImage` (`@howells/motif-sdk/image`) is the provider-agnostic generate/edit layer across openrouter, openai, replicate, and fal. See [Image Layer](#image-layer-howellsmotif-sdkimage) below.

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

Failures stay in the Result, including a fal response that is not the JSON it should be (`INVALID_RESPONSE`). A request that can bill, the synchronous run and the queue submission, is attempted once and never retried: if fal gives no clear answer (a connection error, a timeout or a 5xx), the error is `SUBMISSION_UNCERTAIN` and says fal may have accepted and may bill for it, so check fal's dashboard before submitting again. Status polls, result fetches and storage calls cannot bill and are retried. Once fal has accepted a queued run, every failure after that carries `requestId` and `details.endpoint`; pass the id to `resume` to wait for the same job.

## Curated Models and Tiers

The Task client curates 24 generation Models, with separate rankings for generation and editing. Both follow Arena, read 29 October 2026, with Nano Banana 3 placed ahead of Nano Banana 2.1 as Google's same-price successor (unscored on Arena). `TASKS.generate` and `TASKS.vary` expose the current choices, Tiers and evidence in `basis` and `rankedAt`. Sunburst and Flare run GPT Image 2.6; Arena has not scored 2.6 yet, so their benchmarks are the GPT Image 2.5 scores, and each carries a `note` saying so. A generation with `references` uses the editing ranking.

| Tier                 | Generation default | Editing default   |
| -------------------- | ------------------ | ----------------- |
| `quality`            | Sunburst at `max`  | Sunburst at `max` |
| `balanced` (default) | Nano Banana 3      | Grok Image 2      |
| `fast`               | Nano Banana 2 Lite | Grok              |

These are the first choices when the request's capabilities and available keys permit them. Explicit Models, Looks and pins take precedence. Selected specialists remain for typography, transparency, control and inexpensive drafts.

Nano Banana 3 (`banana3`) supports up to 14 References and 1K/2K/4K/8K output (the only Model with 8K), with no 0.5K output, and always runs through fal's queue. Nano Banana 2.1 (`banana21`) supports up to 14 References and 1K/2K/4K output, with no 0.5K output. Sunburst and Flare run GPT Image 2.6 on fal and default to `quality: "max"`; `params: { quality: "high" }` with an explicit `model` overrides it. Both also return an animated GIF (`outputFormat: "gif"`, with `params.frame_count` and `params.frame_duration_ms`) or, from text, an SVG (`outputFormat: "svg"`), and take `markup`: a transparent PNG of arrows, circles and notes the size of the image being edited, which guides a vary or an edit with References. A plan carries `size`, the exact `{ width, height }` requested (null when the Model decides the pixels), and `modelProfile(id).sizing` says what each resolution tier means for that Model: tiers are not pixel counts. With no `outputFormat`, every Model that takes a format returns PNG (in the spelling its endpoint uses); a Model with no format setting is left alone, and `params.output_format` replaces the default. Asking for a format or markup limits the choice to Models that support it. The direct provider image layer described below has its own adapter capabilities and chooses no Model.

Token-billed Task plans, including Sunburst, Flare, Nano Banana 3, Nano Banana 2.1, Banana Lite and MAI 2.5, report `cost: { usd: null, basis: "unknown" }`; a published representative price is not an exact total.

Pass `onProgress(status, queuePosition)` to hear fal's queue state while a run waits: `"queued"` with its place in line, then `"processing"`, then `"completed"` (or `"failed"`). Passing it sends a generation through fal's queue, since only the queue reports state; a tool that runs synchronously reports nothing. Models without streaming report state, not a percentage.

Pass `onSubmitted(requestId)` to hear the request id the moment fal's queue accepts the run, before any wait. Keep it: after a restart, `motif.resume(task, input, requestId)` waits for that same job and returns its output, submitting nothing and so paying nothing twice. Passing `onSubmitted` also queues the run; `runsQueued(plan, input)` says whether a run will queue, and only a queued run has an id to resume.

A caller that cannot keep the input, which may hold whole images, keeps the plan instead: `plan` is plain JSON, and `motif.resumePlan(plan, requestId)` reads the same job from it. A body that holds a placeholder for an image still reads the output, and prices it from the plan's projection. A request fal has no record of, because the id is wrong, belongs to another endpoint or has expired, is `REQUEST_NOT_FOUND` (status 404). A job fal reports failed returns fal's own error with `details.jobFailed: true`.

## Plan Without Calling fal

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

## Stream a Task

`stream(task, input, options?)` opens a direct inference stream on the resolved route. Streaming is explicitly supported for GPT Image 1.5, including its edit route. Other routes return `STREAMING_UNSUPPORTED` before any provider request; Motif never substitutes another model or retries a stream.

```ts
const controller = new AbortController();
const opened = await motif.stream(
  "generate",
  {
    model: "gpt",
    prompt: "editorial product photo",
    references: ["https://example.com/reference.png"],
  },
  { signal: controller.signal, timeout: 300_000 }
);

if (opened.isErr()) throw opened.error;
for await (const result of opened.value.events) {
  if (result.isErr()) throw result.error;
  const event = result.value;
  if (event.type === "images") render(event.files);
  if (event.type === "progress") showProgress(event.progress, event.message);
}
```

Events use `images`, `progress` or `provider` types. Images carry the same `TaskFile` URL shape as ordinary Task outputs, including data URIs. Progress fractions are normalised only when explicitly between zero and one. The raw provider payload remains available as `raw` or `data`, and SSE event/id metadata is preserved. Preview images depend on the model; an images event is not labelled preview or final, and transport EOF does not prove generation success.

The handle exposes `plan`, optional `requestId` and `abort()`. Consume its events once. Abort, iterator exit and the overall deadline close local consumption; this does not guarantee cancellation of provider work or a refund. There is no queue submission, reconnection or retry. `plan()` remains a normal execution plan, so its `queued` flag, which says whether the Model always uses fal's queue, describes `run()`, not `stream()`.

For a local checkout, `node packages/motif-sdk/examples/stream.mjs` prints the resolved request without a provider call. Adding `--run` spends provider credits; it requires `FAL_KEY` and a built SDK. The runner is a repository example, not a packaged public API.

## Main Exports

- `createMotif` - the Task client: one function per Task plus `run`, `stream`, `plan`, `upload` and `deletePayloads`.
- `TASKS`, `TASK_IDS`, `TIERS`, `resolveTask`, `modelProfile`, `tierChangesChoice` - the Task registry and Model resolution.
- `createMotifImage` (`@howells/motif-sdk/image`) - provider-agnostic generate/edit/best-of-N across openrouter, openai, replicate, and fal.
- `ASPECT_RATIOS`, `RESOLUTIONS`, `FORMAT_PRESETS` - shared sizing metadata.
- `LOOKS`, `CREATIVE_TAXONOMY`, `enrichPrompt`, `validateCreativeDirection` - house looks, shots, lenses and moods.
- `formatCost`, `sumCosts` - cost formatting and totals.
- `getFalKeyFromEnv` - `@howells/envy` backed key parsing.
- Re-exported `neverthrow` helpers: `ok`, `err`, `Result`, `ResultAsync`.

## Common Types

- `MotifClient`, `MotifClientConfig`, `TaskInput`, `TaskOutput`, `TaskPlan`, `TaskFile`, `TaskStream`, `TaskStreamEvent`, `TaskStreamOptions`
- `TaskId`, `Tier`, `TaskDefinition`, `RankedModel`, `TaskRequest`, `TaskResolution`, `ModelProfile`
- `AspectRatio`, `Resolution`, `CustomImageSize`, `ImageSizeBounds`, `MotifError`

## Image Layer (`@howells/motif-sdk/image`)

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
  edited.value.cost; // { usd, source: "provider-metadata" | "table" | "unknown" }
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

`generate()` and `edit()` take a provider model id; Task resolution chooses which model to pass, not the image layer. Every result carries a normalized per-call `cost: { usd, source }`.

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

These models use token-based billing. Motif has no static per-image estimate for them, so `cost` is `{ usd: 0, source: "unknown" }` unless the provider supplies a cost; this does not mean generation is free. See the official [Flare](https://developers.openai.com/api/docs/models/gpt-image-2.6-flare) and [Sunburst](https://developers.openai.com/api/docs/models/gpt-image-2.6-sunburst) model pages. Set quality (`auto`, `low`, `medium`, `high`, `xhigh` or `max`) and `background: "transparent"` through `providerOptions.openai`. The Task client and the CLI run the same models on fal as `flare` and `sunburst`, with up to 16 edit references, masks and transparent backgrounds. Fal generation estimates are `null` (metered).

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
  best.value.totalCostUsd; // summed USD across all candidates generated
}
```

If some candidates fail, the judge sees only the survivors; if all `n` fail, `bestOfN()` returns `Result.err`.

## Testing

```bash
pnpm --filter @howells/motif-sdk test
pnpm --filter @howells/motif-sdk typecheck
```
