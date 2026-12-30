# 0001. Tasks replace models as the public API

## Decision

Organise the CLI, `--describe` and the SDK around tasks such as `erase`, `reframe`, `upscale` and `relight`. The SDK chooses the highest-ranked model in the requested tier that supports the inputs and options. The words in the prompt don’t affect that choice.

## Why tasks

Users and agents used to need a working knowledge of fal’s catalogue. Several commands could do the same job, and model names changed more often than the work people wanted to do.

We considered four alternatives.

- Keeping a second API organised by model would give each task two entry points and keep model names in application code.
- Choosing the model in the CLI would split the ranking from the model metadata. Both belong in the SDK so other callers get the same choice.
- A `motif tool` command listing fal endpoints would put the catalogue back in the CLI.
- Choosing a model from the wording of a prompt would make a change of model harder to predict or explain.

## Consequences

- JSON output and history record the chosen model so a caller can repeat a run, check the price or make variations. The homepage, terminal summaries and help focus on tasks. The documentation can list models and prices. Use `--model` to select a model for one request.
- The SDK stores rankings as data. We rank models by price and quality unless a benchmark sets the order. A ranking change ships in a minor release and can affect output. To keep using the same model, pass `--model` or pin the model in your config.
- Shared options include aspect ratio, count, seed, transparency, references, a mask, a negative prompt and output format. Use `--tier` to choose a quality level. Model-specific options require an explicit model and `--param key=value`.
- The task resolver chooses the model. Providers in the image layer send requests to the selected model.
- `sheet`, `series`, `--history`, `--last`, `--describe` and `studio` have no model ranking of their own. A command such as `series run` uses the ranking of the underlying task.
