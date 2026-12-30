# Cost reference

Add `--dry-run --format json --fields model,cost,costBasis,costRate` to preview the model and estimated cost. The rates come from the installed SDK, so no network request is needed. See the [CLI agent guide](../AGENTS.md).

## Reading a cost

| `costBasis` | Meaning |
| --- | --- |
| `projected` | An estimate based on the request, even after the run finishes |
| `measured` | A USD amount reported by fal or calculated from actual billed units or output dimensions |
| `unknown` | `cost` is `null`. Keep the run in the count of unpriced requests |

Motif uses the dollar amount fal reports, including an explicit zero. When the model charges by compute time, `costRate` gives the price per compute second. If fal supplies `billableUnits` without a dollar amount, Motif multiplies the units by the rate.

For example, 0.25 compute seconds at $0.000575 per second costs $0.00014375. If neither the charge nor the billable units are available, the total stays unknown. Don’t use clip length, queue time or elapsed time as compute time.

The compute rates below come from [fal’s pricing API](https://fal.ai/docs/documentation/model-apis/pricing), checked on 29 December 2026. The [response header](https://fal.ai/docs/documentation/model-apis/common-parameters) gives billable units. Only a model priced at $1 per unit has a dollar cost equal to that number.

A measured amount can reflect the list price. For example, [Nano Banana 3](https://fal.ai/models/google/nano-banana-3/api) reports `usage.cost` before account discounts. Check fal’s billing records for the final charge.

## generate and vary

| Model | Tier | Price | Notes |
| --- | --- | --- | --- |
| `sunburst2.5` | quality | Metered | GPT Image 2.5. Runs at `high`; 16 references, masks, transparency |
| `sunburst` | balanced | Metered | The default. GPT Image 2.6 at `high`: ~$0.055 for a new image at the default 2K, $0.08 to $0.12 for an edit; `max` came to $0.22 and $0.33. 16 references, masks, transparency, GIF, SVG, markup |
| `banana3` | balanced | Metered | $0.065 to $0.08 at the default size. 14 references, 1K/2K/4K/8K, queued. Google rates ~$0.034/$0.050/$0.113/$0.340 before fal partner markup and input/thinking/search usage |
| `mai-image-2.7` | balanced | Metered | 5 references, 1K/2K, transparency. ~$0.08 (1K) or ~$0.14 (2K) square; an edit keeps the source's size, ~$0.045 at 1024x1024 |
| `muse-image-2` | fast | $0.01 | 10 references. Any aspect from 1:4 to 4:1 at about 2.4 MP |

All five models support generation and editing. If fal omits the charge for a metered model, the total stays unknown after the run. Larger images, more references and `quality=max` can increase the cost.

## animate

| Model | Tier | Price |
| --- | --- | --- |
| `kling` | balanced | $0.112/sec without audio, $0.168/sec with. A 5s clip with audio is $0.84 |
| `kling-turbo` | fast | $0.14/sec |

## erase

| Model | Tier or mode | Price |
| --- | --- | --- |
| `sunburst` | balanced | About $0.08 to $0.12; the finished run records a charge when available |
| `sunburst2.5` | quality | Metered; the finished run records a charge when available |
| `muse-image-2` | fast | $0.01, at about 2.4 megapixels |
| `finegrain-eraser` | by name | $0.27; $0.18 express, $0.36 premium |
| `object-removal` | by name | $0.024. Can leave shadows and smears |
| `bria-eraser` | quality, with `--mask` | $0.04 |
| `object-removal-mask` | balanced, with `--mask` | $0.024 |
| `object-removal-bbox` | `--boxes` | $0.024 |
| `text-removal` | `--text` | $0.04 |
| `bria-genfill` | `--with` | $0.04 |

## cutout

| Model | Tier | Price |
| --- | --- | --- |
| `bria-rmbg` | quality | $0.018; $0.03 with a prompt naming what to keep or drop |
| `birefnet` | balanced | $0.000575/compute-second |
| `ben-v2` | balanced | $0.025/MP |
| `rembg` | fast | $0.000575/compute-second |
| `bria-video-rmbg-v3` | video | $0.05/sec, queued |
| `bria-video-rmbg` | video | $0.14/sec, queued |

## reframe

| Model | Tier or mode | Price |
| --- | --- | --- |
| `bria-expand` | balanced | $0.04, at the source's own size |
| `ideogram-reframe` | by name, or for a ratio Bria can't do such as 21:9 | $0.06; $0.03 turbo, $0.09 quality through `--param`. About 1 megapixel, and can leave blank bars |
| `flux-outpaint` | `--margin` | $0.03 for the first output MP, then $0.015 per extra MP of input and output |
| `smart-resize` | `--sizes` | $0.15 per output image, doubled at 4K, plus $0.05 a request. Queued |

## upscale

Topaz bills per 24 output megapixels, so a 4x upscale of a 2MP source (32MP out) costs more than the headline price.

| Model | Tier or mode | Price |
| --- | --- | --- |
| `topaz-precision` | quality | $0.08 per 24 output MP. Queued |
| `topaz-image` | quality | $0.08 to 24MP, $0.16 to 48MP, up to $1.36. Queued |
| `clarity` | balanced | $0.03/MP |
| `seedvr-upscale` | balanced | $0.001/MP. Queued |
| `crystal` | fast | $0.016/MP of output. Scale goes to 200, so check `--dry-run`. |
| `topaz-transparent` | `--transparent` | $0.08 per 24 output MP. Queued |
| `topaz-video` | video | $0.01/sec to 720p output, $0.02 to 1080p, $0.08 above; doubled at 60fps. Queued |
| `topaz-generative` | `--generative` | $0.08 per started 8 output MP. Queued |
| `topaz-creative` | `--creative` | $0.08 per started 2 output MP. Queued |

## restore

| Model | Mode | Price |
| --- | --- | --- |
| `topaz-restore` | (none), `--scratches` | $0.48 per 24 output MP; $0.08 with Dust-Scratch V2. Queued |
| `topaz-denoise` | `--noise` | $0.08 per 24 output MP; $0.16 with Denoise Max. Queued |
| `topaz-sharpen` | `--softness` | $0.08 per 24 output MP; $0.16 with Super Focus. Queued |
| `topaz-adjust` | `--tone` | $0.08 per 24 output MP. Queued |
| `mai-image-2.7` | `--dark` | Metered: ~$0.045 at 1024x1024 |
| `ddcolor` | `--colour` | $0.001/MP |

## relight

| Model                  | Mode             | Price                         |
| ---------------------- | ---------------- | ----------------------------- |
| `mai-image-2.7`        | (none), `--mood` | Metered: ~$0.045 at 1024x1024 |
| `banana3`              | with `--mask`    | Metered                       |
| `muse-image-2`         | `--tier fast`    | $0.01                         |
| `lighting-restoration` | `--even`         | $0.035/MP                     |
| `remove-lighting`      | `--flat`         | $0.035/MP                     |

## restyle and try-on

| Model            | Task              | Price                 |
| ---------------- | ----------------- | --------------------- |
| `sunburst`       | restyle, quality  | Metered               |
| `banana3`        | restyle, balanced | Metered: ~$0.07 at 2K |
| `muse-image-2`   | restyle, fast     | $0.01                 |
| `virtual-try-on` | try-on            | $0.075. Queued        |

## segment

| Model | Tier or mode | Price |
| --- | --- | --- |
| `sam3-1-image` | quality | $0.01 |
| `sam3-image` | balanced | $0.005 |
| `sam3-1-video` | quality, video | $0.01 per 16 frames. Queued |
| `sam3-video` | balanced, video | $0.005 per 16 frames. Queued |
| `sam2-auto` | `--auto` | $0.001111111/compute-second. Queued |
| `sam3-image-rle`, `sam3-video-rle` | `--rle` | $0.005 a request, or per 16 frames of video |

## ask

| Model | Mode | Price |
| --- | --- | --- |
| `moondream-query`, `moondream-caption`, `moondream-detect`, `moondream-point` | (none) and `--read`, `--caption`, `--detect`, `--point` | $0.40/M input tokens, $3.50/M output; projected from 737 input tokens and an estimated output |
| `nsfw` | `--safe` | $0.001/image |

## layers

| Model | Tier or mode | Price |
| --- | --- | --- |
| `banana3-layers` | quality | Token-based: $1.764/M input, $8.823/M text/thinking output, $35.294/M image output; unknown before the call, and reported by fal after it. Three layers at 2K cost $0.21 (2026-12-23). Queued |
| `seedream-layerize` | quality | $0.03375 per layer below 1536x1536, $0.0675 above; unknown before the call, since the request doesn't set the layer count. Queued |
| `qwen-layered` | balanced | $0.05 a call. Queued |
| `ideogram-layerize-text` | `--text` | $0.09. Queued |

## vectorize

| Model               | Tier     | Price                            |
| ------------------- | -------- | -------------------------------- |
| `recraft-vectorize` | balanced | $0.04; $0.08 with a vector style |
| `image2svg`         | fast     | $0.005                           |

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
| `patina` | material | $0.01 base plus $0.01/MP per map, ~$0.06 for five maps at 1MP. Queued |
| `patina-extract` | material `--extract` | $0.10 base plus $0.02/MP and $0.01/MP per map. Queued |
| `ideogram-tiling` | tile | $0.06/MP; $0.03 turbo, $0.10 quality |
| `seedvr-seamless` | tile `--upscale` | $0.0025/MP. Queued |

## mesh

| Model | Tier or mode | Price |
| --- | --- | --- |
| `meshy-v7.5` | quality, and `--rig` | $1.20 textured, $0.80 with `--param should_texture=false`; plus $0.20 for rigging, $0.20 for 2K or 4K geometry, $0.20 for 8K textures, $0.40 for low-poly. Queued |
| `hunyuan3d-v3` | quality | $0.375. Queued |
| `trellis-2` | balanced | $0.30 at 1024p. Queued |
| `sam3-3d-body` | `--body` | Unknown before the call: fal lists "$0.02 per unit" and doesn't say what a unit is. Queued |
| `sam3-3d-objects` | `--objects` | Unknown before the call: fal lists "$0.02 per unit" without defining it, and returns one mesh per detected object. Queued |
