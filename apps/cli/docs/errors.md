# Error catalogue

Run `motif --describe errors --format json` to look up a code, the likely cause and recovery steps. The [CLI agent guide](../AGENTS.md#exit-codes) lists exit codes.

If a request may have reached fal, check `motif resume` and the fal dashboard before submitting again. For a download or history error, check stdout for any files already saved.

## Read a JSON error

In JSON mode, Motif writes one error object to stderr. Here’s the response for an unknown option.

```json
{
  "type": "urn:motif:error:invalid-option",
  "title": "Invalid Option",
  "status": 400,
  "doc_uri": "motif://describe/errors#invalid-option",
  "error": true,
  "code": "INVALID_OPTION",
  "message": "unknown option '--bogus'",
  "is_retriable": false,
  "suggestions": [
    "Run 'motif --describe --format json' to inspect valid commands"
  ]
}
```

## Codes

- General: `MISSING_API_KEY`, `ACCOUNT_LOCKED`, `UNKNOWN_MODEL`, `INVALID_OPTION`, `INVALID_OUTPUT_PATH`, `INVALID_EDIT_PATH`, `INVALID_IMAGE_PATH`, `INVALID_STDIN`, `EMPTY_PROMPT`, `RESERVED_PROMPT`, `NO_PREVIOUS`, `TRANSPARENCY_MISSING`, `DESCRIBE_FAILED`, `CORRUPT_FILE`, `FILE_ACCESS_FAILED`.
- Tasks: `NO_MODEL_AVAILABLE`, `TASK_FAILED`, `SUBMISSION_UNCERTAIN`, `INVALID_RESPONSE`, `FILES_NOT_SAVED`, `REQUEST_NOT_FOUND`, `PENDING_RUN_NOT_FOUND`.
- Series: `SERIES_CREATE_FAILED`, `SERIES_NOT_FOUND`, `SERIES_REF_ADD_FAILED`, `SERIES_REF_REMOVE_FAILED`, `SERIES_GENERATE_FAILED`, `SERIES_DELETE_FAILED`.

## Task errors

### `NO_MODEL_AVAILABLE`

No model supports the combination of inputs and options you requested (exit `2`). Check two fields in `details`.

- `blockedBy` identifies the missing capability (such as `seed`, `mask`, `transparency`, `references`, `video` or `rig`), a missing API key (`key`) or the selected `mode`.
- `unblockedBy` lists possible fixes. Choose a `model` with `-m`, set the `key` named by `missingKey`, remove an `option` or supply an `input` such as a mask.

```json
{
  "code": "NO_MODEL_AVAILABLE",
  "message": "sunburst (model) cannot do seed.",
  "details": {
    "blockedBy": "seed",
    "task": "generate",
    "unblockedBy": ["option"]
  }
}
```

### `UNKNOWN_MODEL`

The model you specified with `-m` isn’t available for this task (exit `2`). The error lists the available models. In `details`, `blockedBy` is `unknown-model` and `unblockedBy` is `["model"]`.

### `TASK_FAILED`

The provider reported a failure or returned no usable output (exit `5`). Check `details.task` and `details.model`. If fal supplied a request ID, `instance` has the form `urn:fal:request:<id>`.

If status checks time out after fal accepts a queued request, the run may still finish and incur a charge. Look for `motif resume <id>` in `suggestions`. [Resume the original request](output.md#collecting-a-run-fal-accepted) to avoid paying for another one.

If fal confirms the request failed, the error includes fal’s message, `details.model` and `details.task`. There’s no result to retrieve.

### `SUBMISSION_UNCERTAIN`

Check fal’s dashboard before trying again. A timeout, connection error or HTTP 5xx interrupted the submission. The request may already be running and you may be charged (exit `5`, `is_retriable: false`).

There’s no confirmed request ID for `motif resume`. Motif won’t resubmit an uncertain request. Status checks and result downloads are safe to retry automatically.

### `INVALID_RESPONSE`

The JSON from fal was invalid or had an unexpected shape (exit `5`, `is_retriable: false`). The request may still finish and incur a charge.

For a queued request that fal accepted, check `instance` (`urn:fal:request:<id>`), `details.requestId` and `details.endpoint`. Run `motif resume <id>` as shown in `suggestions`. For a synchronous request, check fal’s dashboard before trying again.

### `REQUEST_NOT_FOUND`

When you run `motif resume`, fal can’t find the request (exit `4`, status `404`). Check `details.requestId` and `details.endpoint`. The ID may be incorrect, belong to another endpoint or refer to a result that has expired.

Motif removes the pending record. Repeating the original command starts a new paid request.

### `PENDING_RUN_NOT_FOUND`

Motif can’t find a local record for `motif resume <id>` (exit `4`, status `404`). No request went to fal. Run `motif resume` without an ID to list pending requests.

Check whether you submitted the request on another machine or already retrieved the result. Synchronous requests, ephemeral requests and individual scenes in a series have no pending record.

### `FILES_NOT_SAVED`

Download the missing files before the URLs expire. The request finished and may have been billed, but a download or file write failed (exit `5`). Don’t rerun the command.

- On stdout, the result lists saved files and a `failed` entry for each missing file. Each entry has `path`, `message` and, when available, a `remoteUrl` for the download. Motif records saved files in history.
- On stderr, `details.failed` lists the same failures. If fal supplied a request ID, `instance` contains that ID.

Motif creates the output directory if necessary and checks write access before submitting a request. An invalid `-o` fails with `INVALID_OUTPUT_PATH` before you spend credits.

### `CORRUPT_FILE`

Check `details.path` for a file with invalid JSON or an unexpected structure (exit `2`, status `422`). Possible files include `~/.motif/config.json`, `.motifrc`, `~/.motif/history.json` and a series’ `series.json`.

Motif leaves the file untouched. Repair or move the file before trying again. A missing config or history file is fine. Motif uses the defaults or starts with an empty history.

Motif checks these files before a paid request. The checks can also stop `series list` if any series file is unreadable. If the error occurred while recording a completed request, [check the saved result](output.md#when-a-paid-run-could-not-be-recorded) before you retry.

### `FILE_ACCESS_FAILED`

Motif couldn’t read or write a config, history or series file (exit `2`, status `422`). Check `details.path` for the file, `details.operation` for `read` or `write` and `details.cause` for the system error, such as `EACCES` or `EISDIR`.

Check permissions and make sure the path points to a file. If the command already saved an image, [check the result](output.md#when-a-paid-run-could-not-be-recorded) before you retry.

### `TRANSPARENCY_MISSING`

See [how Motif checks a transparent background](generate.md#transparency).
