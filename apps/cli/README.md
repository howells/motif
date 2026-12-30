# @howells/motif-cli

[Motif](https://motif-sdk.dev) · [Quickstart](https://motif-sdk.dev/docs/quickstart) · [Command reference](https://motif-sdk.dev/docs/commands)

Images and video through fal.ai, by task. Say what you want done and Motif chooses from a curated set of Models at the Tier you ask for. A dry run shows the request and its available cost estimate before you spend. For compute-priced tools, `costRate` gives the USD rate per compute second. Missing usage leaves `cost` at `null`. See [costs](docs/costs.md).

## Install

```bash
npm install -g @howells/motif-cli
export FAL_KEY="your-fal-key"
```

## Quick start

```bash
motif "a ceramic desk lamp on an oak desk" --dry-run    # plan the call without spending
motif "a ceramic desk lamp on an oak desk"              # make it
motif "a ceramic desk lamp" --tier fast --dry-run        # a cheaper, quicker choice
motif erase "the cable" lamp.png                         # take something out
motif upscale lamp-erase.png --scale 2                   # make it larger
```

`--tier fast|balanced|quality` moves the choice; the default is `balanced`. Run `motif` with no arguments for help, and `motif <verb> --help` for one Task.

Motif uses five image Models, the ones on [Formguide's price and quality frontier](https://formguide.dev/image-editing): GPT Image 2.6 Sunburst (the default), Nano Banana 3 and MAI Image 2.7 at `balanced`, GPT Image 2.5 Sunburst at `quality`, and Muse Image 2 ($0.01) at `fast`. See [generate and vary](docs/generate.md). Looks and pinned Models keep their own choices.

## For agents

```bash
motif --describe tasks --format json   # task words mapped to verbs, and what to use instead
motif --describe --format json         # full schema: Tasks, looks, moods, errors
```

Add `--format json` to any command for structured output. A run that fails after fal accepted it names `motif resume <requestId>`, which collects the same job without paying again. The guide ships with this package: [AGENTS.md](AGENTS.md), and every verb's modes, flags and examples are in [docs/verbs.md](docs/verbs.md).
