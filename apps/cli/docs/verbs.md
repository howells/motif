# Tasks

Use `motif erase --help` for a command’s options or `motif --describe erase --format json` for the schema. Replace `erase` with the command you need. To find a command by a term such as “inpaint”, “rmbg” or “depth”, run `motif --describe tasks --format json`.

See also the [CLI agent guide](../AGENTS.md), [generate and vary](generate.md) and the [cost reference](costs.md).

## Shared options and results

- Motif picks the highest-ranked model in your tier that supports the request. The wording of your prompt doesn’t affect the choice. Some models require a prompt and others don’t accept one. Masks, transparency, video, aspect ratio, format and image count can also narrow the choice.
- Choose `--tier fast`, `--tier balanced` (the default) or `--tier quality`. If no model in that tier supports the task, Motif checks the nearest tier.
- Use `-m <model>` with a model ID from `motif --describe <task>` to choose a specific model. You can then repeat `--param key=value` for each model-specific option.
- Choose one mode per request. For example, combining `--pose` and `--edges` on `map` gives `INVALID_OPTION`.
- When you omit the source image, Motif uses the last image you generated. In a pipeline, always pass the path explicitly.
- Add `--dry-run` to check the model, request and estimated cost offline without a key. The task commands also accept `--seed`, `-o`, `--format`, `--fields` and `--open`.
- To save every file, pass a directory ending in `/` to `-o`. Motif names the files by output key or label (for example, `basecolor.jpg` or `masks.png`). With a filename, `-o` saves only the main file.
- JSON results include `task`, `model`, `tier`, `chosenBy` (`ranking`, `model`, `look` or `pin`), `cost` and `costBasis` (`measured`, `projected` or `unknown`). Additional fields depend on the task.
  - Saved files include `path`, `width`, `height`, `size` and `files`.
  - A dry run includes `output` and `request` in place of `path`.
  - Some models return data such as `answer`, `boxes` or `scores`.
- `cost: null` with `costBasis: "unknown"` means the total is unknown. The charge may depend on tokens, output megapixels, seconds, maps or layers. For compute time, `costRate` gives the price per compute second. `billableUnits` appears only when fal supplies the quantity used to calculate the cost.
- A queued request can take several minutes, particularly for Topaz, Patina, layers, mesh, try-on or video segmentation. Don’t submit the same request again while you wait. Each submission can incur a separate charge.
- For `TASK_FAILED` (exit code `5`), check `details.task` and `details.model`.

## erase

`motif erase [what] [image]`

Remove an object or text and fill the gap.

Use `cutout` to remove the background or `reframe` to extend the canvas.

| Flag | Effect |
| --- | --- |
| (none) | Remove the object you describe |
| `--mask <path>` | Remove what the mask marks in white |
| `--boxes <x,y,w,h;...>` | Remove the objects inside these boxes, measured in pixels |
| `--text` | Remove all rendered text |
| `--with <fill>` | Describe what should replace the masked area. Requires `--mask` |

With a text prompt, the model redraws the image to remove the object and its shadow. Check fine detail elsewhere in the image. `--tier fast` costs $0.01 and produces a smaller image. For a precise area, use `--mask` or `--boxes` to select a dedicated eraser. See [erase prices](costs.md#erase) for the available models.

```bash
motif erase "the parked car" street.jpg --dry-run
motif erase "the parked car" street.jpg --tier quality --dry-run
motif erase poster.png --text --dry-run
```

## cutout

`motif cutout [image-or-video]`

Remove the background from an image or video.

Use `segment` to isolate an object, such as a chair in a room. Use `erase` to remove the chair and fill the gap.

Choose `--output-format jpeg|png|webp` for images. The default is PNG. For a video, Motif selects a video model.

```bash
motif cutout product.jpg -o product-cutout.png --dry-run
motif cutout clip.mp4 --dry-run
```

## reframe

`motif reframe [image] --og`

Change the aspect ratio and fill in the new edges.

For a new image, specify the aspect ratio with `-a` when you generate the image.

| Flag | Effect |
| --- | --- |
| `-a <ratio>` or a preset: `--og`, `--square`, `--cover`, `--portrait`, `--landscape`, `--story`, `--wide` | Set a target ratio when you aren’t using `--margin` or `--sizes` |
| `--margin <px>` | Add the same number of pixels on every edge or supply `top,right,bottom,left` |
| `--sizes <WxH,...>` | Several target sizes at once, each recomposed |

```bash
motif reframe cover.png --story --dry-run
motif reframe cover.png --margin 200,0,200,0 --dry-run
motif reframe cover.png --sizes 1080x1920,1200x630 -o sizes/ --dry-run
```

## upscale

`motif upscale [image-or-video]`

Enlarge an image or video.

Use `restore` to fix noise, blur or colour at the original size.

| Flag            | Effect                                              |
| --------------- | --------------------------------------------------- |
| `--scale <n>`   | Upscale factor, 1 or more (default 2)               |
| `--transparent` | Keep the alpha channel                              |
| `--generative`  | Generate realistic detail while enlarging the image |
| `--creative`    | Add new details while enlarging the image           |

Topaz and Clarity support scale factors of 1 to 4, SeedVR 1 to 10 and Crystal 1 to 200. For `--scale 8`, Motif skips Topaz and Clarity and chooses SeedVR or Crystal. No model supports a factor above 200.

Check `scaleRange` with `motif --describe upscale`. Crystal charges per output megapixel, so preview large increases with `--dry-run` first.

```bash
motif upscale photo.jpg --scale 2 --dry-run
motif upscale photo.jpg --tier quality --dry-run
motif upscale logo.png --transparent --dry-run
```

## restore

`motif restore [image]`

Repair damage or correct noise, blur, colour or tone.

Use `upscale` to increase the resolution.

| Flag          | Effect                                 |
| ------------- | -------------------------------------- |
| (none)        | General restoration                    |
| `--scratches` | Repair scratches, tears and damage     |
| `--noise`     | Remove noise                           |
| `--softness`  | Sharpen a soft or blurred image        |
| `--tone`      | Fix exposure, white balance and colour |
| `--dark`      | Brighten a dark or underexposed photo  |
| `--colour`    | Colourise a black-and-white photograph |

`--dark` redraws the photo at the same size with more light. Check small details such as text.

```bash
motif restore old-photo.jpg --scratches --dry-run
motif restore old-photo.jpg --colour --dry-run
```

## relight

`motif relight [image] [light]`

Change the lighting in a photo.

To generate a new scene with specific lighting, use `--mood` with a prompt.

| Flag | Effect |
| --- | --- |
| `"light"` positional | Relight to a described light |
| `--mood <id>` | Choose a lighting preset from `window`, `dawn`, `raking`, `overcast`, `lamplit`, `nocturne` |
| `--mask <path>` | Relight only what the mask marks in white |
| `--even` | Restore natural, even lighting |
| `--flat` | Strip baked-in light and shadow |

```bash
motif relight kitchen.jpg "low warm evening sun from the left" --dry-run
motif relight kitchen.jpg --mood overcast --dry-run
motif relight linen.jpg --flat --dry-run
```

## restyle

`motif restyle [image] --like <image>`

Match the style of a reference image.

Use `--look` with a prompt to apply a built-in style.

```bash
motif restyle photo.jpg --like watercolour.jpg --dry-run
```

The reference guides the medium, line, palette and texture. The source image sets the composition. `--tier fast` costs $0.01.

## segment

`motif segment [what] [image-or-video]`

Mask or cut out an object in an image or video.

Use `cutout` to remove the background or `ask --detect` for bounding boxes.

| Flag     | Effect                                               |
| -------- | ---------------------------------------------------- |
| (none)   | Masks of matching objects, with `boxes` and `scores` |
| `--auto` | Segment every region without a prompt                |
| `--rle`  | Run-length encoded masks instead of mask images      |

```bash
motif segment "the white ceramic bowl" shelf.jpg -o segment/ --dry-run
motif segment "the white ceramic bowl" shelf.jpg --rle --dry-run
```

## ask

`motif ask [question] [image]`

Ask a question, caption an image or find and count objects.

Use `segment` for a mask of each matching object.

| Flag               | Returns                                   |
| ------------------ | ----------------------------------------- |
| (none)             | `answer` and, when available, `reasoning` |
| `--caption`        | A caption in `answer`                     |
| `--detect <thing>` | Bounding boxes in `objects`               |
| `--point <thing>`  | A point on every instance in `points`     |
| `--read`           | The transcribed text                      |
| `--safe`           | Whether the image is safe for work        |

When you choose a mode, pass only the image as a positional argument. `ask` saves no files and leaves no history. Most modes charge by the token, so a dry run shows an estimate. `--safe` has a [fixed price per image](costs.md#ask).

```bash
motif ask "how many bottles are there?" shelf.jpg --dry-run
motif ask --detect "amber bottle" shelf.jpg --dry-run
motif ask --read label.jpg --dry-run
```

## layers

`motif layers [image]`

Separate an image into transparent layers.

Use `segment` for a mask of one object or `cutout` to remove the background.

| Flag | Effect |
| --- | --- |
| (none) | Stacked RGBA layers |
| `--layer <text>` | Describe one layer. Repeat `--layer` 3 to 6 times, background first |
| `--text` | Separate the text from the artwork, returning the plate and the type as data |

By default, Motif saves every layer in `<source>-layers/` next to the original image. Pass a directory ending in `/` to `-o` to change the destination. If you give a filename, Motif saves only the first file the model returns, which may be a foreground layer.

If exactly one layer is opaque, Motif lists that layer first in `files` as `background.png`. Unnamed foreground layers follow in the order fal returned them, starting with `layer-1.png` and `layer-2.png`. Motif keeps any names the model supplies. Check the files before matching layers to descriptions because fal doesn’t report the correspondence.

At `--tier quality`, Nano Banana 3 (`banana3-layers`) fills in the background behind the objects and returns aligned transparent RGBA layers up to 8K. Only this model accepts `--layer` descriptions, so the flag selects the same model at any tier. The cost is unknown in advance. Check the result for the amount fal reports.

```bash
motif layers poster.png -o layers/ --dry-run
motif layers room.jpg --layer "the empty room" --layer "the bench" --layer "the vases" -r 2K --dry-run
motif layers label.jpg --text -o layers/ --dry-run
```

## vectorize

`motif vectorize [image]`

Trace an image as SVG.

For a new illustration, generate an image from a prompt.

At `--tier fast`, the trace uses more paths and costs one eighth of the default price. Motif always saves an `.svg` file, regardless of the extension in `-o`.

```bash
motif vectorize logo.png -o logo.svg --dry-run
```

## map

`motif map [image]`

Create a depth, edge, line, normal or pose map.

Use `segment` for an object mask or `material` for PBR maps.

| Flag         | Map                                                    |
| ------------ | ------------------------------------------------------ |
| (none)       | Depth                                                  |
| `--metric`   | Estimated depth in metric units                        |
| `--normals`  | Surface normals                                        |
| `--edges`    | Soft edges                                             |
| `--lineart`  | Line art                                               |
| `--lines`    | Straight line segments, for architecture and interiors |
| `--scribble` | A loose scribble                                       |
| `--pose`     | Body, hand and face pose skeletons                     |
| `--segments` | A segmentation map                                     |

For a room, try `--lines` to keep walls and window frames straight. Use `--pose` for the position of a person’s joints, or `--edges` for outlines. [Map prices](costs.md#map) depend on compute time.

```bash
motif map room.jpg -o depth.png --dry-run
motif map figure.jpg --pose --dry-run
```

## material

`motif material [image]`

Create PBR maps from a surface photo.

Use `tile` for a seamless texture or `map` for the depth and normals of a scene.

`--extract <region>` extracts a tiling material from the named region instead. Pass `-o` ending in `/` to write `basecolor`, `normal`, `roughness`, `metalness` and `height`.

```bash
motif material linen.jpg -o pbr/ --dry-run
motif material sofa.jpg --extract "the linen upholstery" -o pbr/ --dry-run
```

## tile

`motif tile [prompt] [image]`

Create a seamless texture.

Use `material` for PBR maps of a surface.

You can start with a prompt alone. Use `--upscale` to enlarge an existing tile and preserve the seamless edges.

```bash
motif tile "worn terracotta floor tiles" --dry-run
motif tile tile.png --upscale --dry-run
```

## mesh

`motif mesh [image] [--rig]`

Create a textured 3D mesh from a photo.

Use `map` for a depth map or generate a still image from a prompt.

| Flag | Effect |
| --- | --- |
| (none) | One textured mesh (`.glb`) |
| `--rig` | Add a skeleton for animation. Only one model supports rigging, regardless of tier |
| `--objects <object>` | Reconstruct every instance of one named object |
| `--body` | Reconstruct a human body |

```bash
motif mesh chair.jpg --dry-run
motif mesh character.png --rig --dry-run
```

## try-on

`motif try-on [image] --garment <image>`

Show a person wearing a garment from another photo.

To describe an outfit in words, pass the original photo with `-e` and a prompt.

```bash
motif try-on person.jpg --garment coat.jpg --dry-run
```

## animate

`motif animate <prompt> [image]`

Turn a still image into a short video.

For still images, generate a new image from a prompt or use `vary` for variations.

| Flag                | Effect                       |
| ------------------- | ---------------------------- |
| `--duration <s>`    | Clip length in seconds       |
| `--negative <text>` | What the motion should avoid |

Motif queues the request and saves an MP4. The [video rate](costs.md#animate) applies to the length of the output clip. Check `--dry-run` before generating a long clip.

```bash
motif animate "the camera slowly pushes in" still.png --duration 5 --dry-run
motif animate "the camera slowly pushes in" still.png --tier fast --dry-run
```

## Other commands

The commands `sheet`, `series`, `studio`, `resume`, `--history`, `--last` and `--describe` have no model of their own.

```bash
motif sheet a.png b.png c.png -o sheet.png
motif sheet --last 6 --cols 3 --format json
```

Use `sheet` to arrange images on a PNG, JPEG or WebP contact sheet. Captions include the look, shot, lens, mood and cost when available in history. See the [series guide](series.md) to create related images.
