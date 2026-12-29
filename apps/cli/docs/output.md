# Field masks, chaining and pagination

Which `--fields` to ask for per workflow, how to chain one command's output path into the next, and how to page through history. Part of the [CLI agent guide](../AGENTS.md).

## Where the path is

Field masks are top-level only, so pick the key for the command family:

| Family                       | Where the path is | jq                        |
| ---------------------------- | ----------------- | ------------------------- |
| `generate`, `vary`           | `images[].path`   | `jq -r '.images[0].path'` |
| Every other Task verb        | `path`            | `jq -r .path`             |
| Any Task verb with `-o dir/` | `files[].path`    | `jq -r '.files[].path'`   |
| `sheet`                      | `path`            | `jq -r .path`             |

A dry run has no `path`. It reports `output`, where the file would go. Each entry in `images` also carries `remoteUrl`, the provider-hosted URL the file came from, which expires.

## Recommended field masks

| Workflow | Command | `--fields` |
| --- | --- | --- |
| Generate and confirm | `generate` | `images,cost` |
| Cost tracking | `generate` or any verb | `model,tier,cost,costBasis,costRate,billableUnits` |
| Price before running | any, with `--dry-run` | `model,cost,costBasis,costRate,output` |
| Verb result | any Task verb | `path,cost` |
| Every file a verb wrote | any Task verb with `-o dir/` | `files` |
| Segment geometry only | `segment` | `boxes,scores` |
| Ask | `ask` | `answer` (also `reasoning`, `objects`, `points`) |
| History scan | `--history` | `id,prompt,model,cost,costBasis,costRate,billableUnits` |
| Last generation check | `--last` | `id,prompt,output` |

## Costs in results and history

`cost` is USD or `null`. Read [the cost basis](costs.md#reading-a-cost) before adding an amount to a budget. A compute-priced dry run includes `costRate`. A completed run may also have `billableUnits` when fal reported the quantity used to calculate its cost.

In `--history --format json`, `costs.session`, `costs.today` and `costs.allTime` retain recorded amounts. New estimates are separate under `costs.projected` when present. `costs.unknown` counts unpriced requests for the same windows.

A multi-image request counts once, with its amount shared across the file entries. A failed download leaves the request in the totals and creates no entry for the missing file. Data-only `ask` and ephemeral runs still leave no history. A series run reports `costs.measured` and `costs.projected` in USD, plus the count `costs.unknown`. Its total is `null` if any scene is unpriced.

Older entries may have no basis. Their totals can include estimates. For the 15 tools once listed at a flat zero, an old zero without a basis reads as unknown. Motif leaves the saved row intact. It can only identify those entries while they remain in the last 100 records.

## Examples

```bash
# Several images, paths only
motif "sunset over mountains" --tier fast -n 4 --fields images | jq -r '.images[].path'

# generate, then upscale
IMG=$(motif "a cat" --fields images | jq -r '.images[0].path')
motif upscale "$IMG" --fields path,size

# verb, then verb
ERASED=$(motif erase "the parked car" street.png -o erased.jpg --fields path | jq -r .path)
motif reframe "$ERASED" --story -o story.png --fields path

# Recent spend
motif --history --limit 20 --fields model,cost
```

## Output format from -o

Images are PNG unless you ask for another format with `--output-format` or an `-o` ending `.jpg`, `.jpeg` or `.webp`; convert afterwards if you need another. An `-o` path ending in `.jpg`, `.jpeg` or `.webp` asks the Model for that format, so the saved file's bytes match its extension; a Model that cannot make it fails with `INVALID_OPTION` instead of saving another format under that name. Files that can only be one type (`.svg`, `.glb`, `.mp4`) take that extension.

## When a paid run could not be recorded

A command that spends checks its history file (and, for `series gen` and `series run`, its series file) before it submits, so an unusable file fails with `CORRUPT_FILE` or `FILE_ACCESS_FAILED` (exit `2`) with nothing spent.

If the history or series file fails after the files were saved (the disk filled, or permissions changed mid-run), the run is not reported as a provider failure and the result is not hidden. stdout carries the normal result (paths, `model`, `cost`, `requestId`) with `historyRecorded: false` and a `historyFailure` object (`code`, `message`, `details`); stderr carries one structured error with the same code, and the exit code is that code's (`2`). The files are saved: do not run the command again, it would bill again. `series run` stops after the scene whose recording failed, so no later scene is paid for unrecorded.

`generate` and the Task verbs report fal's `requestId` in every result.

## Collecting a run fal accepted

When fal's queue accepts a run, Motif writes `~/.motif/pending/<requestId>.json`: the plan the run was made with (its request body with every image replaced by its size) and where the files were going and what history should say. It stores no image. Ephemeral runs write none, because they ask fal to keep nothing; synchronous runs have no request id; `series` scenes finish through their own flow and are not resumable.

If the run then fails after fal accepted it, the error carries `instance` (`urn:fal:request:<id>`), `details.requestId`, and a suggestion with the exact command:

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

`motif resume <requestId>` then waits for that job and finishes it through the same save, history and report code as the original command: same file names, `-o` honoured as originally given (or replaced by `-o` here), PNG default, one history entry and the same JSON, with `requestId`. Once the files are saved and recorded the pending record is removed, so running `resume` again is `PENDING_RUN_NOT_FOUND` and history is not recorded twice. `--dry-run` reports `command`, `requestId`, `resumes` (the original command), `task`, `model`, `output` and `submittedAt` without contacting fal or needing a key; `--format`, `--fields` and `--open` work as on any command. With no id, `motif resume` lists `pending` (`requestId`, `command`, `task`, `model`, `output`, `submittedAt`) and `total`.

If the files were saved but could not all be written or recorded, the pending record is already removed and the existing recovery applies: `FILES_NOT_SAVED` lists each file's `remoteUrl`.

## Pagination

```bash
motif --history --limit 10
motif --history --limit 10 --offset 10
motif --history --limit 100 --format ndjson
```

JSON output includes `hasMore: true` when more pages exist.
