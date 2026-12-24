# Cost reference

What each Model costs, by Task, for when you override the choice with `-m`. Part of the [CLI agent guide](../AGENTS.md). For the price of one call, run it with `--dry-run` and read `cost` and `costBasis`. Prices move with fal, so dry-run the call with `-m` before relying on this page.

## Reading a cost

| `costBasis` | Means |
| --- | --- |
| `projected` | A price worked out before the call from a flat or per-megapixel rate |
| `measured` | Worked out after the call from what came back (output size, provider metadata) |
| `unknown` | `cost` is `null`: compute seconds, a layer count, or a rate fal doesn't define. Not free |

An agent that sums `cost ?? 0` across a plan will under-budget. Video costs 5 to 10 times an image.

## generate and vary

vary offers the Models marked edit.

| Model | Tier | Price | Notes |
| --- | --- | --- | --- |
| `sunburst` | quality | Metered | Edit. Default quality is `max`, matching the benchmark variant; 16 references, masks, transparency |
| `flare` | quality | Metered | Edit. Default quality is `max`; 16 references, masks, transparency |
| `seedream5.5` | quality | $0.03 (1K) / $0.0525 (2K) / $0.1185 (4K) | Edit adds $0.012 per input image; 10 references, transparency |
| `seedream5` | quality | $0.0675 / $0.135 | Edit. $0.135 above 1536² |
| `banana3` | balanced | Metered | The default. Edit, 14 references, 1K/2K/4K/8K, queued. Google rates ~$0.034/$0.050/$0.113/$0.340 before fal partner markup and input/thinking/search usage |
| `banana21` | balanced | Metered | Edit, 14 references, 1K/2K/4K. Representative generation ~$0.040/$0.059/$0.134; input/thinking/search usage varies |
| `mai-image-2.7` | balanced | Metered | Edit, 5 references, 1K/2K, transparency. ~$0.08 (1K) or ~$0.14 (2K) square; an edit keeps the source's size, ~$0.045 at 1024x1024 |
| `muse-image-2` | balanced | $0.01 | Edit, 10 references. Any aspect from 1:4 to 4:1 at about 2.4 MP |
| `grok-image-2` | balanced | $0.06 (1K) / $0.08 (2K) | Edit adds $0.01 per input image |
| `muse-image` | balanced | $0.01 | Edit. 10 references; any aspect from 1:16 to 16:1 at about 2.5 MP |
| `banana2` | balanced | $0.06/$0.08/$0.12/$0.16 | Edit. 0.5K/1K/2K/4K; search +$0.015, high thinking +$0.002 |
| `qwen3` | balanced | $0.04 (1K) / $0.075 (2K) | Edit, 3 references. Negative-prompt and seed controls |
| `banana` | balanced | $0.15 / $0.30 (4K) | Edit. Pro; 14 references, search +$0.015 |
| `ideogram4` | balanced | $0.0075/$0.015/$0.025 per MP | TURBO/BALANCED/QUALITY. Design/text specialist |
| `flux2-flex` | balanced | $0.05/MP input and output | Edit. Guidance and step controls; rounded up to whole MP |
| `recraft41` | balanced | $0.035 | Design generation |
| `flux2-pro` | balanced | $0.03 first MP +$0.015 extra input/output MP | Edit. Retained for tuned Looks; rounded up to whole MP |
| `krea3` | balanced | $0.025/MP | Edit. 8 references, each billed as megapixels; fal defaults (berry, medium reasoning); no `num_images`; `--param reasoning_level=high` adds $0.125, `ultra` (edit only) is a flat $0.27-$0.35 and ignores the size |
| `grok-image-quality` | balanced | $0.05 (1K) / $0.07 (2K) | Edit adds $0.01 per input image; 3 references |
| `ideogram3-transparent` | balanced | $0.06 | Always transparent; chosen only for `--transparent` |
| `banana2-lite` | fast | Metered | Fixed 1K; image output ~$0.042 plus input/thinking. Edit, with weaker sequential-edit evidence |
| `grok-image` | fast | $0.02 | Edit. Budget alternative |
| `seedream5-lite` | fast | $0.035 | Edit. Budget alternative |
| `flux2-turbo` | fast | $0.008/MP | Inexpensive draft generation |

The curated Models are ordered by Arena (published 16 December 2026), with separate generation and editing boards. `null` for a metered Model means the total bill is unknown, even when a representative example price is published.

## animate

| Model | Tier | Price |
| --- | --- | --- |
| `kling` | balanced | $0.112/sec without audio, $0.168/sec with. A 5s clip with audio is $0.84 |
| `kling-turbo` | fast | $0.14/sec |

## erase

| Model | Tier or mode | Price |
| --- | --- | --- |
| `finegrain-eraser` | quality | $0.27. Removes shadows and reflections too; $0.18 express, $0.36 premium |
| `object-removal` | balanced | $0.024. Leaves cast shadows |
| `bria-eraser` | quality, with `--mask` | $0.04 |
| `object-removal-mask` | balanced, with `--mask` | $0.024 |
| `object-removal-bbox` | `--boxes` | $0.024 |
| `text-removal` | `--text` | $0.04 |
| `bria-genfill` | `--with` | $0.04 |

## cutout

| Model | Tier | Price |
| --- | --- | --- |
| `bria-rmbg` | quality | $0.018; $0.03 with a prompt naming what to keep or drop |
| `birefnet` | balanced | $0 (fal lists $0/compute-second) |
| `ben-v2` | balanced | $0.025/MP |
| `rembg` | fast | $0 (fal lists $0/compute-second) |
| `bria-video-rmbg-v3` | video | $0.05/sec, queued |
| `bria-video-rmbg` | video | $0.14/sec, queued |

## reframe

| Model | Tier or mode | Price |
| --- | --- | --- |
| `ideogram-reframe` | balanced | $0.06; $0.03 turbo, $0.09 quality through `--param` |
| `bria-expand` | fast | $0.04 |
| `flux-outpaint` | `--margin` | $0.03 for the first output MP, then $0.015 per extra MP of input and output |
| `smart-resize` | `--sizes` | $0.15 per output image, doubled at 4K, plus $0.05 a request. Queued |

## upscale

Topaz bills per 24 output megapixels, so a 4x upscale of a 2MP source (32MP out) costs more than the headline.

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
| `sam2-auto` | `--auto` | $0 (fal lists $0/compute-second). Queued |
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

Every map Model costs $0, fal's listed $0/compute-second, except `dwpose` (`--pose`): fal bills it at $0.0006 per compute second, and compute time isn't known until the call ends, so its `cost` is `null`.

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
