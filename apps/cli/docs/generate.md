# Generate and vary

Everything `generate` and `vary` accept: Tiers, override Models, references, looks and moods, stdin JSON, transparency and prompt warnings. Part of the [CLI agent guide](../AGENTS.md). Other Tasks are in [tasks](verbs.md).

## generate

`motif "prompt"` - make an image from a prompt, or change an image you pass as a reference with `-e`.

Instead: variations of an image you already have (vary), or a consistent set of images (series run).

```bash
motif "a ceramic desk lamp on oak" --dry-run
motif "a ceramic desk lamp on oak" --tier quality --landscape -n 2 --dry-run
motif "turn this into a watercolour poster" -e photo.png -e palette.png --dry-run
```

Task options any capable Model can honour: `-a/--aspect` or a preset (`--og`, `--square`, `--cover`, `--portrait`, `--landscape`, `--story`, `--reel`, `--feed`, `--wallpaper`, `--wide`, `--ultra`), `-r/--resolution`, `-n/--num` (1-4; one request, never a loop), `--seed`, `--output-format`, `--transparent`, `-e/--edit` (a reference, repeatable) and `--mask` (with `-e`). `--open` shows the first result in a viewer; nothing opens without it. A request that needs something narrows the Models that qualify: several references, transparency, a mask or more than one image rule out Models that can't take them. MAI Image 2.7 makes one image per request, and Sunburst makes one when the output is SVG; every other Model makes at least 4, so `-n` up to 4 works at every Tier. `--describe generate` lists each Model's `maxCount`.

Both GPT Image Sunbursts are sized exactly: `-a` and `-r` become a width and height in that ratio, kept inside fal's limits (edges in multiples of 16, long edge up to 3840, 8.3 MP at most). `-r 4K` gives the largest size in the ratio, e.g. 3264×2448 at 4:3. With no `-r` they make 2K. An edit with no `-a` is sized from its source image, so `-r` on an edit needs `-a`.

`-e` takes one path per flag and repeats: `motif -e a.png -e b.png "a cat"`. The prompt can go anywhere.

## vary

`motif vary [image]` - make variations of an image you already have.

Instead: a specific change to an image described in words (generate with a reference), or a set of different scenes in one style (series run).

Flags: `--prompt <text>` (default: the source's prompt), `-n/--num`, `--look`, `--mood`, `--no-mood`, `--tier`, `-m`, `--param`, `--seed`, `--open`. The image falls back to the last generation. vary reuses the Model that made the image while that Model can still edit; otherwise it chooses from the editing ranking.

```bash
motif vary hero.png -n 4 --dry-run
motif vary hero.png --prompt "the same room at night" --dry-run
```

## Tiers

`--tier fast|balanced|quality` moves Motif's choice along the generation or editing ranking. The default is `balanced`. `fast` picks Muse Image 2, at $0.01 with no resolution setting; `quality` picks the GPT Image Sunbursts, which cost more and are often much slower. Nano Banana 3 leads `balanced`: it makes up to 8K, takes 14 references and is the only one with a seed.

A look carries its own Model, so `--tier` has no effect when `--look` is set. The order is `-m`, then the look's Model, then a pinned Model in config (`tasks.generate.model`), then the ranking at the chosen Tier.

## Override Models

`-m <id>` runs that Model instead of the ranked choice. The list is the ranking, first choice first within each Tier. All five generate and edit.

| Tier     | Models                                                    |
| -------- | --------------------------------------------------------- |
| quality  | `sunburst` (GPT Image 2.6), `sunburst2.5` (GPT Image 2.5) |
| balanced | `banana3` (the default), `mai-image-2.7`                  |
| fast     | `muse-image-2`                                            |

These are the Models on [Formguide's price and quality frontier](https://formguide.dev/image-editing), where no cheaper Model scores higher on Arena, read 27 December 2026. Editing and `-e` use the same order. Both Sunbursts default to `quality: "max"`; lower settings remain available through `--param quality=high`. Arena scored 2.6 at `medium`, not `max`.

Prices are in the [cost reference](costs.md#generate-and-vary). Read the live list from `motif --describe generate --format json`. Each `ranking` entry gives the Model's `name`, such as `GPT Image 2.6 Sunburst`; `benchmark.evaluatedModel` is what Arena measured, and `benchmark.note` says when that was an earlier version.

### Model-only options

Options only some Models understand (quality, thinking level, web search) go through `--param key=value`, which needs `-m`. Values parse as JSON where they can. A key a Task option owns is refused: `--param num_images=4` fails with `INVALID_OPTION` and points at `-n`, so what is sent, priced and saved always agree. Files are named from what comes back: more than one file is `-1`, `-2` and so on, whatever was asked for.

Nano Banana 3 (`banana3`) supports 1K, 2K, 4K and 8K output and up to 14 references, with no 0.5K output; it runs through fal's queue because 4K and 8K at `high` thinking can take several minutes. Omit `thinking_level` to use fal's `medium` default, or set it with `-m banana3 --param thinking_level=high` (and `--param system_prompt=...` for a system instruction). It is token-billed, so dry-run cost is `null`. It returns `jpeg`, `png` and `webp`, not `svg`.

```bash
motif "a jazz night poster" -m sunburst --param quality=high --dry-run
motif "today's weather in Lisbon as a poster" -m banana3 --param enable_web_search=true --dry-run
```

`--quality` values finer than the Tiers, such as `xhigh` or `max` on the GPT Image Models, need `--param` with `--model`:

```bash
motif "a ceramic vase in window light" -m sunburst --param quality=xhigh --dry-run
```

### Sizes

A resolution name (`0.5K`, `1K`, `2K`, `4K`, `8K`) is a tier, not a pixel count, and the pixels depend on the Model. Both Sunbursts, MAI Image 2.7 and every Task Model with an exact size turn the ratio and tier into a width and height (`1K` is a 1536 px long edge, a square `4K` is 2880 px; none takes `8K`); Nano Banana 3 takes the tier, `8K` included, and decides the pixels itself; Muse Image 2 takes no tier and makes about 2.4 MP. `--dry-run` reports `size: {width, height}` when Motif asks for an exact size, and `size: null` when the size is the Model's (or the source's) to decide. `motif --describe <task>` lists each Model's `sizing`: its kind, accepted tiers, default tier, and the pixels each tier asks for where known. For an exact need, run `--dry-run` first and check `size`.

### Output format

Images come back as PNG unless you ask for another format with `--output-format jpeg|webp`, or by ending `-o` in `.jpg`, `.jpeg` or `.webp`. Convert afterwards if you need something else. A Model with no format setting of its own returns what its endpoint returns.

### GIF, SVG and markup

`--output-format gif` asks for an animated GIF and `--output-format svg` for a vector image. Only Sunburst 2.6 makes them, so Motif chooses it. SVG works from text only, not with `-e`, and makes one image per request, so `-n 2` with SVG is refused. A GIF's frames and the length of each frame are Model-only fields: `frame_count` (2 to 64, default 9) and `frame_duration_ms` (20 to 2000, default 200).

```bash
motif "a candle flame flickering, seamless loop" --output-format gif -m sunburst --param frame_count=12 --dry-run
motif "a flat line-art fox logo" --output-format svg --dry-run
```

`--markup <path>` guides an edit with a transparent PNG of arrows, circles and notes drawn at the size of the image being edited. It works with `vary` and with `-e`, can't join `--mask`, and runs on Sunburst 2.6, the only Model that takes markup:

```bash
motif vary photo.png --markup marks.png --prompt "make the circled cup blue" --dry-run
```

## Looks and moods

A look is a house visual register added to the prompt, with its own Model and aspect ratio. A mood is a light condition. Set them with `--look <id>` and `--mood <id>`; `motif --describe --format json` carries the sentences each adds.

Looks: `editorial`, `still-life`, `interior`, `architectural`, `portrait`, `object`, `surface`, `abstract`, `illustration`. Moods: `window`, `dawn`, `raking`, `overcast`, `lamplit`, `nocturne`.

`--shot <id>` and `--lens <id>` add a camera position and a lens in photographers' terms, after the look and before the mood. Shots: `close-up`, `full`, `wide`, `low-angle`, `high-angle`, `overhead`. Lenses: `24mm`, `35mm`, `85mm`, `135mm`, `macro`.

Precedence for the Model: `-m`, then the look's Model, then a pinned Model, then the ranking at the chosen Tier. For the aspect: `-a` or a preset, then the look's, then `defaultAspect` in config. The flat looks `object`, `surface`, `abstract` and `illustration` refuse shot, lens and mood with `INVALID_OPTION`. `--no-mood` drops a mood, including one pinned on a Series. No look renders lettering; for type in the picture, use `-m sunburst`.

```bash
motif "a green kitchen" --look interior --mood overcast --dry-run
```

## Stdin JSON

```bash
echo '{"prompt":"a cat","tier":"fast","aspect":"16:9","numImages":2}' | motif --dry-run
echo '{"prompt":"a cat","model":"banana3"}' | motif --landscape -r 4K --dry-run
```

Flag values override stdin values for the same field. The schema:

```json
{
  "prompt": "string (required)",
  "tier": "fast | balanced | quality",
  "model": "curated Model id from --describe generate",
  "aspect": "auto | 1:1 | 4:3 | 3:4 | 16:9 | 9:16 | 3:2 | 2:3 | 4:5 | 5:4 | 21:9 | 4:1 | 1:4 | 8:1 | 1:8",
  "resolution": "0.5K | 1K | 2K | 4K | 8K",
  "numImages": 1,
  "output": "filename.png",
  "editImages": ["path/to/ref.png"],
  "transparent": false,
  "preset": "cover | square | landscape | portrait | story | reel | feed | og | wallpaper | wide | ultra",
  "creative": { "look": "editorial", "mood": "overcast" },
  "open": false
}
```

`motif --describe generate --format json` is the live schema.

## Transparency

`--transparent` narrows the choice to Models that return alpha. Nano Banana 3, MAI Image 2.7 and both Sunbursts do; Muse Image 2 does not, so `fast` moves on to one that can. All are token-billed (`null` before the call). Every transparency route runs on fal and needs only `FAL_KEY`.

Every `--transparent` run reads the saved PNG back. With no alpha channel or no fully transparent pixel it fails with `TRANSPARENCY_MISSING` (status `502`, exit `5`, retriable): nothing is reported as a success or recorded in history, and the file stays on disk (`details.paths`).

## Prompt warnings

`generate` puts `warnings: [{rule, match, message}]` in dry-run JSON and in successful JSON output (empty when nothing matches), and prints them in yellow in human output. They are advisory: generation still goes ahead. They check the caller's own prompt only, never the look or mood text.

| Rule | Fires on | Why |
| --- | --- | --- |
| `negated-object` | `no <word>` (optionally `no a/an/the <word>`), except text, logos, logo, people, person, faces, watermark, watermarks, words, lettering | Negating an object tends to draw it into the picture; describe what is present instead |
| `text-bearing-object` | `no text` or `no words` together with sign, label, poster, book, menu, newspaper, packaging, card, ticket, magazine or screen | The model is likely to render text on the object anyway |
| `edit-has-verb` | a prompt starting with remove, erase, extend or outpaint, with `-e` set | An edit regenerates the whole image; `motif erase` or `motif reframe` does that job and leaves the rest alone |
