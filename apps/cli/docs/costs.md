# Cost reference

Add `--dry-run --format json --fields model,cost,costBasis,costRate` to preview the model and estimated cost. The rates come from the installed SDK, so no network request is needed. See the [CLI agent guide](../AGENTS.md).

## Reading a cost

| `costBasis` | Meaning |
| --- | --- |
| `projected` | An estimate based on the request, even after the run finishes |
| `measured` | A USD amount reported by fal or calculated from actual billed units or output dimensions |
| `unknown` | `cost` is `null`. Keep the run in the count of unpriced requests |

Motif uses the dollar amount fal reports, including an explicit zero. When the model charges by compute time, `costRate` gives the price per compute second. If fal reports billable compute seconds without a dollar amount, Motif multiplies those seconds by the rate and records the quantity in `billableUnits`.

For example, 0.25 compute seconds at $0.000575 per second costs $0.00014375. If neither the charge nor the billable units are available, the total stays unknown. Don’t use clip length, queue time or elapsed time as compute time.

The compute rates below come from [fal’s pricing API](https://fal.ai/docs/documentation/model-apis/pricing), checked on 29 December 2026. When present, the [billable units header](https://fal.ai/docs/documentation/model-apis/common-parameters) gives a quantity in the model’s billing unit. Treat that number as a dollar amount only when the model bills in dollars at $1 per unit.

A measured amount can reflect the list price. For example, [Nano Banana 3](https://fal.ai/models/google/nano-banana-3/api) reports `usage.cost` before account discounts. Check fal’s billing records for the final charge.

In these tables, MP means one million pixels. Video rates apply to the input clip for `cutout` and `upscale`, and to the requested output duration for `animate`. Queue time does not count towards the compute charge.

## generate and vary

| Model | Tier | Price | Notes |
| --- | --- | --- | --- |
| `sunburst2.5` | quality | Metered | GPT Image 2.5 defaults to `high`. Supports 16 references, masks and transparency. |
| `sunburst` | balanced | Metered | GPT Image 2.6 is the default. At 2K and `high`, expect about $0.055 for a new image or $0.08 to $0.12 for an edit. A test at `max` cost $0.22 for generation and $0.33 for editing. Supports 16 references, masks, transparency, GIF, SVG and markup. |
| `banana3` | balanced | Metered | $0.065 to $0.08 at the default size. Supports 14 references and 1K, 2K, 4K or 8K output. The final amount depends on resolution, input, reasoning and search usage. |
| `mai-image-2.7` | balanced | Metered | Supports 5 references, 1K or 2K output and transparency. A square image costs about $0.08 at 1K or $0.14 at 2K. Edits keep the source size and cost about $0.045 at 1024 × 1024. |
| `muse-image-2` | fast | $0.01 | 10 references. Any aspect from 1:4 to 4:1 at about 2.4 MP |

All five models support generation and editing. If fal omits the charge for a metered model, the total stays unknown after the run. Larger images, more references and `quality=max` can increase the cost.

## animate

| Model | Tier | Price |
| --- | --- | --- |
| `kling` | balanced | $0.112 per second without audio or $0.168 with audio. A five-second clip with audio costs $0.84. |
| `kling-turbo` | fast | $0.14 per second of output video |

## erase

| Model | Tier or mode | Price |
| --- | --- | --- |
| `sunburst` | balanced | Metered. A typical edit costs $0.08 to $0.12. |
| `sunburst2.5` | quality | Metered |
| `muse-image-2` | fast | $0.01, at about 2.4 megapixels |
| `finegrain-eraser` | by name | $0.27 by default, $0.18 for express or $0.36 for premium |
| `object-removal` | by name | $0.024. Can leave shadows and smears |
| `bria-eraser` | quality, with `--mask` | $0.04 |
| `object-removal-mask` | balanced, with `--mask` | $0.024 |
| `object-removal-bbox` | `--boxes` | $0.024 |
| `text-removal` | `--text` | $0.04 |
| `bria-genfill` | `--with` | $0.04 |

## cutout

| Model | Tier | Price |
| --- | --- | --- |
| `bria-rmbg` | quality | $0.018 by default or $0.03 with a prompt naming what to keep or drop |
| `birefnet` | balanced | $0.000575/compute-second |
| `ben-v2` | balanced | $0.025/MP |
| `rembg` | fast | $0.000575/compute-second |
| `bria-video-rmbg-v3` | video | $0.05 per second of input video |
| `bria-video-rmbg` | video | $0.14 per second of input video |

## reframe

| Model | Tier or mode | Price |
| --- | --- | --- |
| `bria-expand` | balanced | $0.04, at the source's own size |
| `ideogram-reframe` | by name, or for a ratio Bria can't do such as 21:9 | $0.06 by default. Use `--param` to choose turbo ($0.03) or quality ($0.09). Output is about 1 MP and can include blank bars. |
| `flux-outpaint` | `--margin` | $0.03 for the first output MP, then $0.015 per extra MP of input and output |
| `smart-resize` | `--sizes` | $0.15 per output image, doubled at 4K, plus $0.05 a request |

## upscale

A scale of 4 multiplies both width and height by 4. A 2 MP photo becomes 32 MP. At $0.08 per block of 24 output MP, rounded up, `topaz-precision` costs $0.16 for that photo.

| Model | Tier or mode | Price |
| --- | --- | --- |
| `topaz-precision` | quality | $0.08 per 24 output MP |
| `topaz-image` | quality | $0.08 up to 24 MP, $0.16 up to 48 MP, with a maximum of $1.36 |
| `clarity` | balanced | $0.03/MP |
| `seedvr-upscale` | balanced | $0.001/MP |
| `crystal` | fast | $0.016/MP of output. Scale goes to 200, so check `--dry-run`. |
| `topaz-transparent` | `--transparent` | $0.08 per 24 output MP |
| `topaz-video` | video | Per second of input video, $0.01 for output up to 720p, $0.02 up to 1080p or $0.08 above 1080p. Double the rate at 60 fps or higher. Halve the rate for Gaia 2. |
| `topaz-generative` | `--generative` | $0.08 per 8 output MP, rounded up |
| `topaz-creative` | `--creative` | $0.08 per 2 output MP, rounded up |

## restore

| Model | Mode | Price |
| --- | --- | --- |
| `topaz-restore` | (none), `--scratches` | $0.48 per 24 output MP, $0.08 with Dust-Scratch V2 |
| `topaz-denoise` | `--noise` | $0.08 per 24 output MP, $0.16 with Denoise Max |
| `topaz-sharpen` | `--softness` | $0.08 per 24 output MP, $0.16 with Super Focus |
| `topaz-adjust` | `--tone` | $0.08 per 24 output MP |
| `mai-image-2.7` | `--dark` | Metered. About $0.045 at 1024 × 1024. |
| `ddcolor` | `--colour` | $0.001/MP |

## relight

| Model | Mode | Price |
| --- | --- | --- |
| `mai-image-2.7` | (none), `--mood` | Metered. About $0.045 at 1024 × 1024. |
| `banana3` | with `--mask` | Metered |
| `muse-image-2` | `--tier fast` | $0.01 |
| `lighting-restoration` | `--even` | $0.035/MP |
| `remove-lighting` | `--flat` | $0.035/MP |

## restyle and try-on

| Model            | Task              | Price                       |
| ---------------- | ----------------- | --------------------------- |
| `sunburst`       | restyle, quality  | Metered                     |
| `banana3`        | restyle, balanced | Metered. About $0.07 at 2K. |
| `muse-image-2`   | restyle, fast     | $0.01                       |
| `virtual-try-on` | try-on            | $0.075                      |

## segment

| Model | Tier or mode | Price |
| --- | --- | --- |
| `sam3-1-image` | quality | $0.01 |
| `sam3-image` | balanced | $0.005 |
| `sam3-1-video` | quality, video | $0.01 per 16 input frames, rounded up |
| `sam3-video` | balanced, video | $0.005 per 16 input frames, rounded up |
| `sam2-auto` | `--auto` | $0.001111111/compute-second |
| `sam3-image-rle`, `sam3-video-rle` | `--rle` | $0.005 a request, or per 16 frames of video |

## ask

| Model | Mode | Price |
| --- | --- | --- |
| `moondream-query`, `moondream-caption`, `moondream-detect`, `moondream-point` | (none) and `--read`, `--caption`, `--detect`, `--point` | $0.40 per million input tokens and $3.50 per million output tokens. Motif assumes 737 input tokens and estimates the length of the answer. |
| `nsfw` | `--safe` | $0.001/image |

## layers

| Model | Tier or mode | Price |
| --- | --- | --- |
| `banana3-layers` | quality | Per million tokens, $1.764 for input, $8.823 for text and reasoning, and $35.294 for image output. The price is unknown until fal reports usage. A test on 23 December 2026 cost $0.21 for three 2K layers. |
| `seedream-layerize` | quality | $0.03375 per layer for smaller images and $0.0675 for larger images. The cutoff is 1536 × 1536. The layer count is unknown before the run. |
| `qwen-layered` | balanced | $0.05 a call |
| `ideogram-layerize-text` | `--text` | $0.09 |

## vectorize

| Model | Tier | Price |
| --- | --- | --- |
| `recraft-vectorize` | balanced | $0.04 by default or $0.08 with a vector style |
| `image2svg` | fast | $0.005 |

## map

All map models charge by compute time. The rate is $0.000575 per compute second for `marigold-depth` and `midas-depth`, $0.0006 for [DWPose](https://fal.ai/models/fal-ai/dwpose/api) and $0.00125 for the other models below.

| Mode          | quality          | balanced             | fast          |
| ------------- | ---------------- | -------------------- | ------------- |
| (none), depth | `marigold-depth` | `depth-anything`     | `midas-depth` |
| `--edges`     | `teed`           | `hed`                | `pidi`        |
| `--lineart`   |                  | `lineart`            |               |
| `--lines`     |                  | `mlsd`               |               |
| `--metric`    |                  | `zoe-depth`          |               |
| `--normals`   |                  | `midas-preprocessor` |               |
| `--pose`      |                  | `dwpose`             |               |
| `--scribble`  |                  | `scribble`           |               |
| `--segments`  |                  | `sam-preprocessor`   |               |

## material and tile

| Model | Task and mode | Price |
| --- | --- | --- |
| `patina` | material | $0.01 base plus $0.01/MP per map, about $0.06 for five 1 MP maps |
| `patina-extract` | material `--extract` | $0.10 base plus $0.02/MP and $0.01/MP per map |
| `ideogram-tiling` | tile | $0.06/MP by default, $0.03/MP for turbo or $0.10/MP for quality |
| `seedvr-seamless` | tile `--upscale` | $0.0025/MP |

## mesh

| Model | Tier or mode | Price |
| --- | --- | --- |
| `meshy-v7.5` | quality, and `--rig` | $1.20 textured, $0.80 with `--param should_texture=false`. Add $0.20 for rigging, $0.20 for 2K or 4K geometry, $0.20 for 8K textures, $0.40 for low-poly |
| `hunyuan3d-v3` | quality | $0.375 |
| `trellis-2` | balanced | $0.30 at 1024p |
| `sam3-3d-body` | `--body` | Unknown. fal lists $0.02 per unit but doesn’t define the unit |
| `sam3-3d-objects` | `--objects` | Unknown. fal lists $0.02 per unit but doesn’t define the unit. Each detected object gets a separate mesh |
