# Series

Use a series to give several images the same look. You can save reference images, add scenes later and review past results. See the [CLI agent guide](../AGENTS.md) and [glossary](../../../GLOSSARY.md).

## Quick start

```bash
# One-shot themed run: plan six images before spending credits
motif series run "brutalist architecture" --count 6 --dry-run --format json

# Create a series from a cover image
motif series create "Luna's Adventure" --from cover.png --style "children's book, watercolour, soft pastels" -a 3:2

# Save the look and mood. Without -a, the interior look sets a 3:2 aspect ratio.
motif series create "Kitchen Stories" --style "warm family kitchens" --look interior --mood overcast

# Add tagged references
motif series ref-add luna-s-adventure character-luna.png --tag character -d "Luna front view"
motif series ref-add luna-s-adventure forest-clearing.png --tag location -d "Forest clearing"

# Generate with the style prompt and references included
motif series gen luna-s-adventure "Luna discovers a glowing mushroom in the clearing" --refs character,location --dry-run

# Inspect
motif series show luna-s-adventure
motif series history luna-s-adventure
```

## Arguments only

Pass the options for `motif series` on the command line. An open stdin won’t delay the command. You can put `--format` and `--fields` before or after the subcommand. Only `generate` accepts JSON on stdin.

## How it works

Start with a theme. Motif uses one style prompt for the whole series and a separate scene prompt for each image. Each history entry includes the prompt, references and cost.

### Choose a model

The same rules apply as for `generate`. Motif uses the model for your look, then `tasks.generate.model` from your config, then the ranking for your tier. You can specify `--tier` on `series run`. Pass `-m` to `series gen` or `series run` to use a specific model.

### Save a look and mood

`series create` saves a look and mood for future images. Only photographic looks support a mood. Other combinations give `INVALID_OPTION`, as with `generate`. When `series run` creates a series, Motif saves the look and mood from that run.

To override the saved settings for one call to `series gen` or `series run`, pass `--look` or `--mood`. Use `--no-mood` to skip the saved mood. Choose `--shot` and `--lens` for each call.

The prompt starts with `--style`, followed by the scene, look, shot, lens and mood.

### Use reference images

Motif sends the selected references with each request and skips models that don’t support that many images.

If the model supports references, the first image also guides the style of later scenes. Each subsequent scene is an edit with the same aspect ratio as the series (default `1:1`).

Before submitting any request, Motif checks every scene, including edits that will use the first image. If any scene fails the check, nothing runs and you pay nothing. Use `--dry-run` to see the `model` and `size` for each scene.

## Rules

- **Always run a preview first.** Use `--dry-run` before spending fal credits on a series.
- **Add references before generating** the images that depend on them.
- **Use `--refs` to pick tags** instead of sending every reference.
- Motif stores series data in `~/.motif/series/<slug>/`.

## All series commands

```bash
motif series create <name> [--from <img>] [--style <prompt>] [--look id] [--mood id] [-a aspect] [-r res]
motif series list
motif series show <slug>
motif series ref-add <slug> <image> [-t tag] [-d description]
motif series ref-remove <slug> <filename>
motif series gen <slug> "prompt" [--refs tags] [--look id] [--shot id] [--lens id] [--mood id] [--no-mood] [-m model] [-a aspect] [-r res] [-n count] [-o output] [--open] [--dry-run]
motif series run "theme" [--count n] [--series slug] [--style prompt] [--refs tags] [--look id] [--shot id] [--lens id] [--mood id] [--no-mood] [--tier tier] [-m model] [-a aspect] [-r res] [--open] [--dry-run]
motif series history <slug> [--limit n] [--offset n]
motif series delete <slug>
```
