# Files, JSON and history

Choose the JSON fields you need, pass file paths between commands and browse earlier results. See the [CLI agent guide](../AGENTS.md) for the full list of commands.

## Find a saved file

Use `--format json` or pipe the result to select top-level keys with `--fields`. For a nested path, select the parent field and extract the path with `jq`.

| Command | Field | jq |
| --- | --- | --- |
| `generate`, `vary` | `images[].path` | `jq -r '.images[0].path'` |
| Other tasks that save a file | `path` | `jq -r .path` |
| Tasks with several outputs and `-o dir/` | `files[].path` | `jq -r '.files[].path'` |
| `sheet` | `path` | `jq -r .path` |
| `ask` with a question | `answer` | `jq -r .answer` |

For a dry run, read the planned path from `output`. For a saved image, use the local `path`. The `remoteUrl` in each `images` entry expires.

## Select JSON fields

| Workflow | Command | `--fields` |
| --- | --- | --- |
| Generate and confirm | `generate` | `images,cost,costBasis` |
| Cost tracking | `generate`, `vary` or a task | `model,tier,cost,costBasis,costRate,billableUnits` |
| Price before running | a task with `--dry-run` | `model,cost,costBasis,costRate,output` |
| Saved result | `erase`, `cutout` or another task with a primary file | `path,cost,costBasis` |
| All saved files | a task with several outputs and `-o dir/` | `files` |
| Segment geometry only | `segment` | `boxes,scores` |
| Ask | `ask` | `answer` (also `reasoning`, `objects`, `points`) |
| History scan | `--history` | `id,prompt,model,cost,costBasis,costRate,billableUnits` |
| Last generation check | `--last` | `id,prompt,output` |

## Costs in results and history

`cost` is in USD, or `null`. Read [the cost basis](costs.md#reading-a-cost) before adding an amount to a budget. A compute-priced dry run includes `costRate`. A completed run may also have `billableUnits` when fal reported the quantity used to calculate its cost.

With `--history --format json`, `--fields` selects fields within each `generations` entry. Pagination leaves the totals unchanged. `costs.session`, `costs.today` and `costs.allTime` give recorded amounts. Any new estimates are listed separately under `costs.projected`. `costs.unknown` counts unpriced requests over the same periods.

For a request with several images, Motif counts the cost once and splits the amount across the file entries. If a download fails, the request still counts in the totals, but the missing file gets no history entry. Text answers from `ask` and runs with `--ephemeral` leave no history. A series run reports `costs.measured` and `costs.projected` in USD, plus the count `costs.unknown`. The series total is `null` if any scene is unpriced.

Older entries may have no `costBasis`, and their totals can include estimates. For the 15 tools once listed at a flat zero, an old zero without a `costBasis` is read as unknown, and the saved row is left unchanged. Motif can only identify these entries while they are among the last 100 records.

## Examples

These pipelines use `jq`. Generating and editing files uses fal credits. Check each paid step with `--dry-run` before running the pipeline.

```bash
# Several images, paths only
motif "sunset over mountains" --tier fast -n 4 --fields images | jq -r '.images[].path'

# Generate, then upscale
IMG=$(motif "a cat" --fields images | jq -r '.images[0].path')
motif upscale "$IMG" --format json --fields path,size

# Remove the car, then extend the frame
ERASED=$(motif erase "the parked car" street.png -o erased.jpg --fields path | jq -r .path)
motif reframe "$ERASED" --story -o story.png --format json --fields path

# Recent spend
motif --history --limit 20 --format json --fields model,cost,costBasis
```

## Choose a file format

For models with a format setting, PNG is the default. To request another format, pass `--output-format` or use a filename ending in `.jpg`, `.jpeg` or `.webp`. Unsupported formats give `INVALID_OPTION`. Single-format outputs use their own extension, such as `.svg`, `.glb` or `.mp4`.

## When a paid run could not be recorded

Before submitting a paid request, Motif checks the history file (and, for `series gen` and `series run`, the series file). An unusable file causes `CORRUPT_FILE` or `FILE_ACCESS_FAILED` (exit `2`) with nothing spent.

If Motif saves the files but can’t update history, don’t repeat the command. You could pay twice. Check stdout for the saved paths, `model`, `cost` and `requestId`, along with `historyRecorded: false` and a `historyFailure` object (`code`, `message`, `details`).

The command also writes an error with the same code to stderr and exits with code `2`. A `series run` stops at that scene, before you pay for any more images.

When fal supplies a request ID, you’ll find `requestId` in the result.

## Collecting a run fal accepted

Once fal accepts a queued request, Motif saves a record in `~/.motif/pending/<requestId>.json`. The record includes the plan, output paths and history details. Each image in the request body is replaced by its size.

You can’t resume synchronous requests, ephemeral requests or individual scenes in a series. Motif skips the pending record for these runs.

If the connection drops after fal accepts the request, check `instance` (`urn:fal:request:<id>`) and `details.requestId` for the ID. Look in `suggestions` for the command to resume.

```json
{
  "code": "INVALID_RESPONSE",
  "message": "fal's job status was not valid JSON (fal accepted request 7f3c...; it may still finish and be billed, so do not submit it again)",
  "instance": "urn:fal:request:7f3c...",
  "suggestions": [
    "Run 'motif resume 7f3c...' to collect the same job; it is not billed twice",
    "Do not run the original command again: that submits, and bills, a new run"
  ]
}
```

`motif resume <requestId>` waits for the original request, saves the files and records the result in history once. You get the same filenames, default PNG format and JSON fields, including `requestId`. Pass `-o` to change the destination.

Once the result is saved and recorded, Motif removes the pending record. A second `resume` for the same ID gives `PENDING_RUN_NOT_FOUND`.

With `--dry-run` you can check `command`, `requestId`, `resumes` (the original command), `task`, `model`, `output` and `submittedAt` offline without a key. Use `--format`, `--fields` and `--open` as usual.

Run `motif resume` without an ID to list pending requests. The JSON includes `total` and a `pending` array with `requestId`, `command`, `task`, `model`, `output` and `submittedAt` for each request.

If saving a file or updating history fails after retrieval, the pending record is already gone. For `FILES_NOT_SAVED`, check `details.failed` for any available download URLs (`remoteUrl`).

## Pagination

```bash
motif --history --limit 10
motif --history --limit 10 --offset 10
motif --history --limit 100 --format ndjson
```

JSON output includes `hasMore: true` when more pages exist.
