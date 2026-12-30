# @howells/motif-cli

[Motif](https://motif-sdk.dev) · [Quickstart](https://motif-sdk.dev/docs/quickstart) · [Command reference](https://motif-sdk.dev/docs/commands)

Generate and edit images from your terminal with the same options across models. Choose a task and Motif picks a model that supports your settings. The CLI uses the [Motif SDK](https://motif-sdk.dev/docs/sdk).

## Install

Use Node.js 22.12 or later.

```bash
npm install -g @howells/motif-cli
```

## Quick start

Preview a request for free. You don’t need a fal key for a dry run.

```bash
motif "a ceramic desk lamp on an oak desk" -o lamp.png --dry-run
```

To see the model ID and cost fields, add `--format json`. The `cost` field is `null` if the price is unknown. For models billed by compute time, `costRate` gives the price per compute second in US dollars. See [results and costs](https://motif-sdk.dev/docs/results) for how to read a price or find a saved file.

[Set your fal key](https://motif-sdk.dev/docs/setup) before generating the image. Each of these commands uses fal credits.

```bash
motif "a ceramic desk lamp on an oak desk" -o lamp.png
motif erase "the cable" lamp.png -o cordless.png
motif upscale cordless.png --scale 2 -o large.png
```

Use `motif --help` to list commands or `motif erase --help` to check the options for one task.

## Choose a tier

The default is `balanced`. Try `motif "a ceramic desk lamp" --tier fast --dry-run` to check the cost at a different tier.

| Tier | Image models |
| --- | --- |
| `balanced` | GPT Image 2.6 Sunburst (`sunburst`, default), Nano Banana 3 (`banana3`), MAI Image 2.7 (`mai-image-2.7`) |
| `quality` | GPT Image 2.5 Sunburst (`sunburst2.5`) |
| `fast` | Muse Image 2 (`muse-image-2`, $0.01 per image) |

To choose a model directly, pass an ID such as `--model sunburst`. An explicit model takes priority over a look, a pin in your CLI settings and the tier ranking. See [generate and vary](https://motif-sdk.dev/docs/commands/generate) for the selection rules and [Formguide](https://formguide.dev/image-editing) for the rankings.

## For agents

```bash
motif --describe tasks --format json   # find a command by task
motif --describe --format json         # inspect inputs, outputs and errors
```

Use `--format json` in scripts. For a dry run, read `output`. Once Motif saves a file, read `images[].path` for generation and variations, or `path` for a task such as `erase`.

For a long request, add `--async`. Use `motif resume` to list pending jobs, `motif resume <requestId> --status` to check progress and `motif resume <requestId>` to collect the original result. Resubmitting the command can cost you twice.

See the [agent guide](https://motif-sdk.dev/docs/agents) for installation and examples. The package includes `AGENTS.md` and a `docs/` directory for offline reference.
