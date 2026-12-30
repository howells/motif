---
name: motif
description: Generate and edit images, cut out backgrounds, upscale, animate stills into video and make consistent image series on fal.ai with the Motif CLI. Use for AI image or video work from the command line, or Motif by name. Not for screenshots, charts or diagrams.
---

# Motif

Use `motif --describe <task> --format json` to check the available flags and model IDs. Motif chooses a model for each task.

- **Run the exact command with `--dry-run` first.** Check the model and price. Get approval before spending credits unless the user has already authorised the scope and cost.
- **Treat `cost: null` as unknown.** For compute pricing, quote `costRate.usd` per compute second. Never multiply by elapsed time or clip duration. For metered image generation, label any example from the [cost reference](https://github.com/howells/motif/blob/main/apps/cli/docs/costs.md) as an estimate. If the user needs an exact price, choose a model with a fixed price. Video and 3D can cost much more than a still image.
- **Check the dimensions.** The pixel size of `-r 2K` depends on the model. Check `size` in the dry-run JSON for exact dimensions. A `null` value means the request leaves the dimensions open. For supported resolutions, see `sizing` in `motif --describe <task>`.
- **Check the file format.** When a model offers a choice, PNG is the default. For JPEG or WebP, use `--output-format jpeg|webp` or a filename ending in `.jpg` or `.webp`. Convert the saved file if you need another format.
- **Never resubmit a slow request.** A second submission can incur another charge. If the error’s `suggestions` include `motif resume <requestId>`, use that command to retrieve the result. You can preview with `--dry-run` first. For `SUBMISSION_UNCERTAIN` or a synchronous request with no ID, check fal’s dashboard.
- **Use `--async` for long requests.** On `generate`, `vary` and other task commands, `--async` returns a `requestId` immediately. Check progress once with `motif resume <requestId> --status`. Omit `--status` to wait for the result and save the files.
- **Pass source paths explicitly.** Otherwise Motif may reuse the last image generated in another workflow.
- **Check the result before reporting success.** Open the image or play the video. Report the path and cost. Distinguish a dry run from a completed request.
- **Never print `FAL_KEY` or write the key to a file.**

## Setup

The CLI requires Node.js 22.12 or later. If `motif` is missing and the user has authorised installation, run `npm install -g @howells/motif-cli`. A request to fal needs `FAL_KEY`. Dry runs work without a key.

If a model is unavailable or the CLI rejects a documented flag, compare `motif --version` with `npm view @howells/motif-cli version` and offer to update the CLI. Providers sometimes withdraw models.

Call commands directly. `motif studio` requires an interactive terminal. Check the task list, then inspect the command you need.

```bash
motif --describe tasks --format json
motif --describe erase --format json
```

## Tasks

| Command | Use |
| --- | --- |
| `motif "prompt"` | Generate a new image or edit an image with `-e <reference>` |
| `vary` | Create variations of an image |
| `erase` | Remove an object and fill the gap |
| `cutout` | Remove the background |
| `segment` | Isolate one or more objects |
| `reframe` | Extend the canvas |
| `upscale` | Increase the resolution |
| `restore` | Fix noise, blur or colour |
| `relight` | Change the lighting |
| `restyle` | Match the style of a reference |
| `ask` | Caption an image, read text, count objects or answer a question |
| `layers` | Separate an image into transparent layers. To describe the layers, repeat `--layer <text>` 3 to 6 times, starting with the background |
| `vectorize` | Trace an image as SVG |
| `map` | Create a depth, edge, normal or pose map |
| `material` | Generate PBR maps from a surface photo |
| `tile` | Create a seamless texture |
| `mesh` | Create a 3D mesh |
| `try-on` | Show a person wearing a garment |
| `animate` | Turn a still image into a video |
| `series run` | Generate a set of images from one theme |
| `series` | Save a style and references for later images |
| `sheet` | Arrange saved images on a contact sheet |
| `resume <requestId>` | Retrieve a queued result after an interruption |

Let Motif choose the model. Set `--tier fast|balanced|quality` to balance cost, speed and quality. When the user names a model, pass `-m` with an ID from the schema. Never pass a fal endpoint. Model-specific options require `-m` and `--param key=value`.

## Run

```bash
motif "a ceramic desk lamp on an oak desk" -o lamp.png --dry-run --format json --fields model,size,cost,costBasis,output
motif erase "the cable" lamp.png -o cordless.png --dry-run --format json --fields model,cost,costBasis,costRate,output
motif series run "brutalist architecture" --count 6 --dry-run --format json
```

The first dry run leaves no file on disk. Use an existing `lamp.png` for the second example. Parse JSON with `--format json` and select fields with `--fields`. For a series, check `count` and `estimatedCost` before submitting.

### Save files

Choose a new path inside the Git repository, or inside the current directory outside a repository. Keep the source file intact. Motif opens a viewer only if you pass `--open`.

- For `generate` and `vary`, use a filename. For multiple results, `-o a.png` produces `a-1.png`, `a-2.png` and so on.
- For image tasks other than `generate` and `vary`, use a directory ending in `/` to save all files or a filename to save only the main file. Use a directory for `material` to keep every map.
- By default, `layers` saves every layer in `<source>-layers/`. Inspect each file. Only `background.png` identifies the contents by name.

### Read results

- `generate` and `vary` return `images[].path`.
- Other tasks return `path` for the main file and `files[].path` for each saved file. For a question, `ask` returns the text in `answer`.
- A dry run reports the planned path in `output` and saves no image.

Read `cost` with `costBasis`. Report `projected` as an estimate and `measured` as a cost based on provider data. Preserve an explicit zero. Keep `unknown` requests separate from dollar totals. See [results and costs](https://motif-sdk.dev/docs/results).

Read errors as JSON on stderr. Exit code `2` means invalid input, `3` means authentication failed, `4` means a file or request was missing and `5` means the provider or request failed.

## Series, looks, shots, lenses and moods

Use a series to save a user’s style and reference images across scenes. Read `motif series --help` and the subcommand’s help before planning a series.

Check the schema for available IDs.

- `--look` sets a built-in visual style. The look’s model takes priority over the tier.
- `--shot` sets the framing and camera angle.
- `--lens` selects a focal length or macro lens.
- `--mood` sets the lighting.

The `object`, `surface`, `abstract` and `illustration` looks don’t support shots, lenses or moods.

See the [series guide](https://github.com/howells/motif/blob/main/apps/cli/docs/series.md) for longer workflows or the [SDK guide](https://motif-sdk.dev/docs/sdk) for Node.js integration.
