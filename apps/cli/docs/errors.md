# Error catalogue

Every error code the CLI can emit, grouped by where it comes from. Part of the [CLI agent guide](../AGENTS.md), which carries the exit codes and the common recoveries. For what each code means, whether a retry can help and how to recover, run `motif --describe errors --format json`.

## Envelope

In JSON mode, errors are written to stderr as one object:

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

`NO_MODEL_AVAILABLE` exits `2`: no Model can do what the request asks. Its `details` say why and what would fix it.

- `blockedBy` is what ruled the Models out: a capability the request needs (`seed`, `mask`, `transparency`, `references`, `video`, `rig` and the rest), `key` for a missing API key, or `mode`.
- `unblockedBy` lists the fixes that would work: `model` (name one with `-m`), `key` (set it; `missingKey` names the variable), `option` (drop the option) or `input` (supply the input, such as a mask).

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

`UNKNOWN_MODEL` exits `2`: `-m` names something that isn't a Model for this Task. `details.blockedBy` is `unknown-model`, `unblockedBy` is `["model"]`, and the message lists the Models the Task accepts.

`TASK_FAILED` exits `5`: the Model ran and the provider failed, or returned nothing to save. `details.task` and `details.model` name what ran, and `instance` (`urn:fal:request:<id>`) names the run at fal whenever fal had accepted it. A failure after fal accepted a queued run (a poll that kept failing, a timeout) says the run may still finish and be billed, and its `suggestions` give the exact command that collects it, `motif resume <id>`; run that instead of the original command, which would bill a second run (see [collecting a run](output.md#collecting-a-run-fal-accepted)). A job fal itself reports failed carries fal's own message, `details.model` and `details.task`, and offers nothing to resume.

`SUBMISSION_UNCERTAIN` exits `5` and `is_retriable` is `false`: fal did not confirm a request that can bill (a connection error, a timeout or a 5xx before any answer). fal may have accepted it and may bill for it, so Motif sends a billable request once and never resends it, and neither should you: check fal's dashboard first. There is no request id to resume: a synchronous run never has one, and a queue submission that went unanswered gave none, so `motif resume` cannot collect it. Status polls and result fetches, which cannot bill, are retried.

`INVALID_RESPONSE` exits `5` and `is_retriable` is `false`: fal's answer was not the JSON it should be. When fal had already accepted the run, `instance` is `urn:fal:request:<id>` and `details.requestId` and `details.endpoint` name it; it may still finish and be billed. When the run was queued its `suggestions` name `motif resume <id>`; a synchronous run has no id to resume, so look the request up in fal's dashboard instead of running the command again.

`REQUEST_NOT_FOUND` exits `4` (status `404`): `motif resume` asked fal for a request and fal has no record of it. The id is wrong, it belongs to another endpoint, or fal no longer keeps the result of a finished run. `details.requestId` and `details.endpoint` name it. The pending record is removed, because the run can no longer be collected; running the original command again makes, and bills, a new run.

`PENDING_RUN_NOT_FOUND` exits `4` (status `404`): `motif resume <id>` names a run Motif has no pending record of, because it was not submitted by this Motif, it was already collected, or it was never resumable (a synchronous run, an ephemeral run, a `series` scene). `motif resume` with no id lists the runs it can collect. Nothing was sent to fal.

`FILES_NOT_SAVED` exits `5`: the run finished and may have been billed, but some returned files could not be written (a failed download, a full disk). stdout carries the result for the files that were saved, which are also recorded in history, plus `failed`: one entry per file that was not (`path`, `message`, and `remoteUrl`, the provider URL to fetch it from before it expires). `instance` and `details.failed` carry the same, and the request id. Do not run the command again; fetch the URL. The output directory is checked (created if needed, and writable) before anything is submitted, so a bad `-o` fails with `INVALID_OUTPUT_PATH` and nothing spent.

`CORRUPT_FILE` exits `2` (status `422`): `~/.motif/config.json`, `.motifrc`, `~/.motif/history.json` or a series' `series.json` exists but is not valid JSON or has the wrong shape. `details.path` names the file. Motif never overwrites such a file, so nothing is lost; repair it or move it away, then run the command again. A missing file is not an error: it means default config or empty history. Motif checks these files before a command that spends submits anything, so a corrupt file fails with nothing billed; see [what happens when a paid run cannot be recorded](output.md#when-a-paid-run-could-not-be-recorded). `series list` fails the same way when any one series file is unusable.

`FILE_ACCESS_FAILED` exits `2` (status `422`): the operating system would not let Motif read or write a file it keeps (`~/.motif/config.json`, `.motifrc`, history or a series file), for instance a directory where the file should be or no permission. `details.path` names it, `details.operation` is `read` or `write`, and `details.cause` is the system's error name (`EACCES`, `EISDIR`...). Nothing was changed; fix the permissions or what stands at that path, then run the command again.

`TRANSPARENCY_MISSING` is explained with transparency in [generate and vary](generate.md#transparency).
