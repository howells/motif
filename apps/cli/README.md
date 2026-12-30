# @howells/motif-cli

[Motif](https://motif-sdk.dev) · [Quickstart](https://motif-sdk.dev/docs/quickstart) · [Command reference](https://motif-sdk.dev/docs/commands)

Generate and edit images from your terminal with the same options across models. Choose a task and Motif picks a model that supports your settings. The CLI uses the [Motif SDK](https://motif-sdk.dev/docs/sdk).

## Install

```bash
npm install -g @howells/motif-cli
```

## Quick start

Preview a request for free. You don’t need a fal key for a dry run.

```bash
motif "a ceramic desk lamp on an oak desk" -o lamp.png --dry-run
```

To see the model ID and cost fields, add `--format json`. The `cost` field is `null` if the price is unknown. For models billed by compute time, `costRate` gives the price per compute second in US dollars. CLI 5.12.0 and earlier can show zero when the compute cost is unknown. See [costs](docs/costs.md).

[Set your fal key](https://motif-sdk.dev/docs/setup) before generating the image. Each of these commands uses fal credits.

```bash
motif "a ceramic desk lamp on an oak desk" -o lamp.png
motif erase "the cable" lamp.png
motif upscale lamp-erase.png --scale 2
```

Use `motif --help` to list commands or `motif erase --help` to check the options for one task.

## Choose a tier

The default is `balanced`. Try `motif "a ceramic desk lamp" --tier fast --dry-run` to check the cost at a different tier.

| Tier       | Image models                                                   |
| ---------- | -------------------------------------------------------------- |
| `balanced` | GPT Image 2.6 Sunburst (default), Nano Banana 3, MAI Image 2.7 |
| `quality`  | GPT Image 2.5 Sunburst                                         |
| `fast`     | Muse Image 2 ($0.01 per image)                                 |

The model for a look or a model pinned in your config overrides the tier. See [generate and vary](docs/generate.md) for the selection rules and [Formguide](https://formguide.dev/image-editing) for the rankings.

## For agents

```bash
motif --describe tasks --format json   # find a command by task
motif --describe --format json         # inspect inputs, outputs and errors
```

Use `--format json` in scripts. If a request is interrupted after fal accepts it, use `motif resume <requestId>` to retrieve the queued result without paying for another run.

The package includes the [agent guide](AGENTS.md) and [command reference](docs/verbs.md).
