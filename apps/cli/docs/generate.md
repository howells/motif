# Generate and vary

See the [CLI agent guide](../AGENTS.md) for how to run Motif from a script, and the [task reference](verbs.md) for other commands.

## Generate an image

Run `motif "prompt"` to create an image. To edit an existing image, pass the file with `-e` and describe the change.

Use `vary` for variations on one image or `series run` for different scenes in the same style.

```bash
motif "a ceramic desk lamp on oak" --dry-run
motif "a ceramic desk lamp on oak" --tier quality --landscape -n 2 --dry-run
motif "turn this into a watercolour poster" -e photo.png -e palette.png --dry-run
```

### Options

- **Aspect ratio.** Use `-a` or `--aspect` with a ratio such as `4:3`. The presets are `--og`, `--square`, `--cover`, `--portrait`, `--landscape`, `--story`, `--reel`, `--feed`, `--wallpaper`, `--wide` and `--ultra`.
- **Resolution.** Set `-r` or `--resolution`. See [sizes](#sizes) for the dimensions.
- **Image count.** Use `-n` or `--num` to request up to 10 images. Nano Banana 3 allows up to 4. MAI Image 2.7 and SVG output allow 1. Check `ranking[].maxCount` in `motif --describe generate` for each model’s limit.
- **References.** Repeat `-e` or `--edit` for each file. Use `--mask` with `-e` to select an area.
- **Format.** Set `--output-format` to choose a file type. Add `--transparent` for a transparent background.
- **Seed.** Use `--seed` for repeatable results on supported models.
- **Preview.** Add `--open` to open the first result in a viewer after saving.

Motif skips models that don’t support the options you chose.

For both GPT Image Sunburst models, Motif converts the aspect ratio and resolution into exact pixel dimensions. Each side is a multiple of 16 pixels. The long edge can be up to 3840 pixels and the image can contain up to 8.3 MP.

The default resolution is `2K`. Use `-r 4K` for the largest size at your chosen aspect ratio, such as 3264 × 2448 at 4:3. Edits use the source image’s dimensions by default. To change the resolution of an edit, include both `-r` and `-a`.

You can put the prompt before or after the options. For example, `motif -e a.png -e b.png "a cat"` uses two references.

## Make variations

Run `motif vary [image]` to generate variations. Without an image path, Motif uses the last image you generated.

For a specific edit, use `motif "prompt" -e image.jpg`. For a set of scenes in one style, use `series run`.

For images in your history, `vary` can reuse the original prompt and model. Pass `--prompt <text>` to change the prompt. If the original model no longer supports editing, Motif chooses from the editing rankings.

You can also set `-n` or `--num`, `--look`, `--mood`, `--no-mood`, `--tier`, `-m`, `--param`, `--seed` and `--open`.

```bash
motif vary hero.png -n 4 --dry-run
motif vary hero.png --prompt "the same room at night" --dry-run
```

## Tiers

Use `--tier` to choose which models Motif considers first.

- `balanced` (default) starts with GPT Image 2.6 Sunburst. Expect 35 to 60 seconds.
- `fast` starts with Muse Image 2 at $0.01 per image. The model has no resolution setting.
- `quality` starts with GPT Image 2.5 Sunburst, the highest-scoring model in the Arena ranking used by this version.

For a seed or 8K output, Motif uses Nano Banana 3.

An explicit `-m` takes priority, followed by the model for your `--look`, then `tasks.generate.model` in your config. Motif uses the tier ranking when none of those settings specifies a model.

## Choose a model by ID

All five models support generation and editing. Use `-m <id>` to choose a model directly. The table lists models in order of preference within each tier.

| Tier | Models |
| --- | --- |
| quality | `sunburst2.5` (GPT Image 2.5) |
| balanced | `sunburst` (GPT Image 2.6, the default), `banana3`, `mai-image-2.7` |
| fast | `muse-image-2` |

The rankings use [Formguide’s price and quality comparison](https://formguide.dev/image-editing) from 27 December 2026. At that point, no cheaper model had a higher Arena score than any of the five listed above. Editing with `-e` uses the same order.

Both Sunbursts use `quality: "high"`. In testing, `--param quality=max` cost about four times as much for a new image with little visible difference. Arena tested 2.6 at `medium`.

See the [cost reference](costs.md#generate-and-vary) for prices. In `motif --describe generate --format json`, each `ranking` entry gives the model’s `name`, such as `GPT Image 2.6 Sunburst`. Check `benchmark.evaluatedModel` for the version Arena tested and `benchmark.note` for differences from the current version.

### Model-only options

Pass `-m` and `--param key=value` for model-specific settings such as quality, thinking level and web search. Motif parses values as JSON where possible.

Use the task flag when one exists. For example, `--param num_images=4` gives `INVALID_OPTION` with a suggestion to use `-n`. Motif numbers multiple files `-1`, `-2` and so on according to the number of images returned.

Nano Banana 3 (`banana3`) supports up to 14 references, resolutions of 1K, 2K, 4K and 8K, and `jpeg`, `png` and `webp` output. The model doesn’t support 0.5K or `svg`. Billing depends on token usage, so the dry-run cost is `null`.

Requests use fal’s queue because 4K and 8K can take several minutes with `thinking_level=high`. The default is `medium`. To change the setting, pass `-m banana3 --param thinking_level=high`. Use `--param system_prompt=...` for a system instruction.

```bash
motif "a jazz night poster" -m sunburst --param quality=high --dry-run
motif "today's weather in Lisbon as a poster" -m banana3 --param enable_web_search=true --dry-run
```

To set a specific quality level such as `xhigh` or `max` on the GPT Image models, pass `--param` with `--model`.

```bash
motif "a ceramic vase in window light" -m sunburst --param quality=xhigh --dry-run
```

### Sizes

The pixel dimensions of `0.5K`, `1K`, `2K`, `4K` and `8K` depend on the model.

- The two Sunburst models support `0.5K`, `1K`, `2K` and `4K`. At `1K` the long edge is 1536 pixels. A square `4K` image is 2880 pixels across.
- MAI Image 2.7 supports `1K` and `2K`. As with Sunburst, the aspect ratio and resolution determine the exact dimensions.
- Nano Banana 3 supports `1K`, `2K`, `4K` and `8K`. The model chooses the final dimensions.
- Muse Image 2 produces images of about 2.4 MP with no resolution setting.

Presets set an aspect ratio and sometimes a resolution. For example, `--og` sets `16:9`. At the default settings, Sunburst requests 2048 × 1152 pixels. Use `--dry-run --format json` to check the dimensions before a request. An exact size appears as `size: {width, height}`. If the model or source image determines the dimensions, `size` is `null`.

For details, check `sizing` in `motif --describe <task>`. Each model lists its sizing method, supported resolutions, default resolution and exact dimensions when known.

### Output format

Models with a choice of formats default to PNG. For JPEG or WebP, use `--output-format jpeg|webp` or a filename ending in `.jpg`, `.jpeg` or `.webp`. For single-format models, convert the file after download if you need another format.

### GIF, SVG and markup

Motif uses Sunburst 2.6 for animated GIFs (`--output-format gif`) and vector images (`--output-format svg`).

- **GIF.** Set `frame_count` (2 to 64, default 9) and `frame_duration_ms` (20 to 2000, default 200) with `--param`.
- **SVG.** Start from a text prompt and request one image. SVG doesn’t support `-e` or multiple images such as `-n 2`.

```bash
motif "a candle flame flickering, seamless loop" --output-format gif -m sunburst --param frame_count=12 --dry-run
motif "a flat line-art fox logo" --output-format svg --dry-run
```

Draw arrows, circles or notes on a transparent PNG the same size as your source. Pass the PNG with `--markup <path>` on `vary` or an edit with `-e`. Markup uses Sunburst 2.6 and can’t be combined with `--mask`.

```bash
motif vary photo.png --markup marks.png --prompt "make the circled cup blue" --dry-run
```

## Looks and moods

A look sets the visual style, default model and aspect ratio. A mood sets the lighting. Use `--look <id>` and `--mood <id>`. Run `motif --describe --format json` to see the sentences Motif adds to your prompt.

- Looks include `editorial`, `still-life`, `interior`, `architectural`, `portrait`, `object`, `surface`, `abstract` and `illustration`.
- Moods include `window`, `dawn`, `raking`, `overcast`, `lamplit` and `nocturne`.

Use `--shot <id>` for framing and camera angle and `--lens <id>` for the lens. Motif adds these settings after the look and before the mood.

- Shots include `close-up`, `full`, `wide`, `low-angle`, `high-angle` and `overhead`.
- Lenses include `24mm`, `35mm`, `85mm`, `135mm` and `macro`.

An explicit `-a` or aspect preset overrides the look’s aspect ratio, which takes priority over `defaultAspect` in your config. Model selection follows the [tier rules](#tiers).

The `object`, `surface`, `abstract` and `illustration` looks don’t support a shot, lens or mood. Those combinations give `INVALID_OPTION`. Use `--no-mood` to skip a saved mood, including one set for a series. For lettering, use `-m sunburst` without a look.

```bash
motif "a green kitchen" --look interior --mood overcast --dry-run
```

## Stdin JSON

```bash
echo '{"prompt":"a cat","tier":"fast","aspect":"16:9","numImages":2}' | motif --dry-run
echo '{"prompt":"a cat","model":"banana3"}' | motif --landscape -r 4K --dry-run
```

Use one source for each field. Flags such as `--aspect` take priority over stdin, but `numImages` in JSON takes priority over `-n`. Here is a request for two images.

```json
{
  "prompt": "A desk lamp with a green metal shade",
  "aspect": "4:3",
  "numImages": 2,
  "output": "lamp.png",
  "creative": { "look": "editorial", "mood": "overcast" }
}
```

Use `editImages` for local reference paths, `model` for a model ID and `preset` for a preset name without the leading `--`. Only generation accepts stdin JSON.

Run `motif --describe generate --format json` to check which fields the installed CLI accepts.

## Transparency

Nano Banana 3, MAI Image 2.7 and both Sunbursts support transparent backgrounds. Muse Image 2 doesn’t, so with `--tier fast --transparent` Motif chooses another model. All supported models use your `FAL_KEY` and charge by the token. A dry run shows `null` for the cost.

Motif checks each saved PNG for an alpha channel and at least one fully transparent pixel. If either is missing, the command fails with `TRANSPARENCY_MISSING` (status `502`, exit `5`, retriable). The file stays on disk at the path in `details.paths`, with no entry in history.

## Prompt warnings

Motif checks your prompt for common problems before generating an image. The check skips the look and mood text. Warnings appear in yellow in a terminal and as `warnings: [{rule, match, message}]` in dry-run and result JSON. An empty list means no rule matched. Warnings don’t stop generation.

| Rule | Fires on | Why |
| --- | --- | --- |
| `negated-object` | `no <word>` (optionally `no a/an/the <word>`), except text, logos, logo, people, person, faces, watermark, watermarks, words, lettering | Negating an object tends to draw it into the picture; describe what is present instead |
| `text-bearing-object` | `no text` or `no words` together with sign, label, poster, book, menu, newspaper, packaging, card, ticket, magazine or screen | The model is likely to render text on the object anyway |
| `edit-has-verb` | A prompt starting with remove, erase, extend or outpaint with `-e` set | Use `motif erase` to remove an object or `motif reframe` to extend the edges of the image |
