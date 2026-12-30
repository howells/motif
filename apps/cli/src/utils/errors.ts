import {
  ACCOUNT_LOCKED,
  CreativeOptionError,
  MotifError,
} from "@howells/motif-sdk";
import type { Command, CommanderError } from "commander";

import { getErrorMetadata } from "./error-catalog";
import type { KnownErrorCode } from "./error-catalog";
import { validateOutputPath } from "./input";
import { emitError, resolveFormat } from "./output";
import type { OutputFormat } from "./output";
import { CorruptFileError, StorageError } from "./stored-json";

/** Build the RFC 7807 `instance` URN from a fal request id, if the error carries one. */
function instanceForError(err: unknown): string | undefined {
  if (err instanceof MotifError && err.requestId !== undefined) {
    return `urn:fal:request:${err.requestId}`;
  }

  return undefined;
}

/** Map a catalog HTTP-style status to a semantic process exit code. */
export function exitCodeForStatus(status: number): number {
  if (status === 401 || status === 403) {
    return 3; // authentication / authorization
  }

  if (status === 404) {
    return 4; // resource not found
  }

  if (status >= 400 && status < 500) {
    return 2; // invalid input / usage
  }

  if (status >= 500) {
    return 5; // upstream (fal) failure
  }

  return 1; // unknown
}

/**
 * Exit the process with the semantic code for a known error code's catalog
 * status. Use after emitting a structured error so exit codes stay aligned
 * with the RFC 7807 `status` field agents already receive.
 */
export function exitForErrorCode(code: KnownErrorCode): never {
  process.exit(exitCodeForStatus(getErrorMetadata(code).status));
}

/** Report that there is no earlier generation to work from, and exit. */
export function exitNoPrevious(message: string, format: OutputFormat): never {
  emitError({ code: "NO_PREVIOUS", message }, format);
  exitForErrorCode("NO_PREVIOUS");
}

export function getErrorMessage(err: unknown): string {
  if (err instanceof Error) {
    return err.message;
  }

  if (typeof err === "string") {
    return err;
  }

  return "Unknown error";
}

/** The details an error carries that the envelope should repeat. */
function getStructuredDetails(err: unknown): unknown {
  if (err instanceof CorruptFileError) {
    return { path: err.path };
  }

  if (err instanceof StorageError) {
    return { cause: err.errno, operation: err.operation, path: err.path };
  }

  if (err instanceof CreativeOptionError) {
    return {
      availableIds: err.availableIds,
      field: err.field,
      ...(err.incompatibleFields !== undefined && {
        incompatibleFields: err.incompatibleFields,
      }),
      value: err.value,
    };
  }

  return undefined;
}

export function validateOption<T>(format: OutputFormat, fn: () => T): T {
  try {
    return fn();
  } catch (error) {
    handleError(error, "INVALID_OPTION", format);
  }
}

export function validateOutput(
  format: OutputFormat,
  outputPath: string
): string {
  try {
    return validateOutputPath(outputPath);
  } catch (error) {
    handleError(error, "INVALID_OUTPUT_PATH", format);
  }
}

/**
 * The code an error names for itself, when that outranks the failure code of
 * the command that caught it: a locked account is not a failed render, and an
 * unusable config file is not a missing series. These are the only errors that
 * arrive carrying a code of their own; every other failure takes the catching
 * command's code, so no code reaches the envelope that the catalog lacks.
 */
function causeErrorCode(err: unknown): KnownErrorCode | undefined {
  if (err instanceof CorruptFileError) {
    return "CORRUPT_FILE";
  }

  if (err instanceof StorageError) {
    return "FILE_ACCESS_FAILED";
  }

  return err instanceof MotifError && err.code === ACCOUNT_LOCKED
    ? ACCOUNT_LOCKED
    : undefined;
}

export function handleError(
  err: unknown,
  fallbackCode: KnownErrorCode,
  format: OutputFormat
): never {
  const code = causeErrorCode(err) ?? fallbackCode;
  emitError(
    {
      code,
      details: getStructuredDetails(err),
      instance: instanceForError(err),
      message: getErrorMessage(err),
    },
    format
  );
  exitForErrorCode(code);
}

/** What a stored-file failure after a paid run reports on stderr. */
export interface RecordingFailure {
  code: KnownErrorCode;
  details: unknown;
  message: string;
}

/**
 * Run a step that records a finished, paid run (history, a series file). A
 * failure of a file Motif keeps is returned, not thrown, so the caller can
 * still report the files already saved; any other failure is a bug and
 * propagates.
 */
export async function recordingFailure(
  record: () => Promise<void>
): Promise<RecordingFailure | undefined> {
  try {
    await record();

    return undefined;
  } catch (error) {
    if (!isStoredFileError(error)) {
      throw error;
    }

    return {
      code:
        error instanceof CorruptFileError
          ? "CORRUPT_FILE"
          : "FILE_ACCESS_FAILED",
      details: getStructuredDetails(error),
      message: `The run finished and its files are saved, but it was not recorded: ${error.message}`,
    };
  }
}

/**
 * Report a recording failure after the result has been printed: its own code
 * and exit code, with the advice that fits a run that is already paid for.
 */
export function exitIfNotRecorded(
  failure: RecordingFailure | undefined,
  format: OutputFormat
): void {
  if (failure === undefined) {
    return;
  }

  emitError(
    {
      ...failure,
      suggestions: [
        "The files are saved and reported on stdout: do not run the command again, it would bill again",
        "details.path names the file Motif could not use; fix it, and the next run records normally",
      ],
    },
    format
  );
  exitForErrorCode(failure.code);
}

/**
 * After a result has been printed: when some returned files could not be
 * written, report each one (path, reason, provider URL) as FILES_NOT_SAVED and
 * exit non-zero. The run is paid for, so the advice is to fetch, not to rerun.
 */
export function exitIfNotSaved(
  failed: readonly {
    key: string;
    message: string;
    path: string;
    remoteUrl?: string;
  }[],
  context: { model?: string; requestId?: string; task: string },
  format: OutputFormat
): void {
  if (failed.length === 0) {
    return;
  }

  emitError(
    {
      code: "FILES_NOT_SAVED",
      details: { failed, model: context.model, task: context.task },
      ...(context.requestId === undefined
        ? {}
        : { instance: `urn:fal:request:${context.requestId}` }),
      message: `The run finished, but ${failed.length} returned ${failed.length === 1 ? "file was" : "files were"} not saved: ${failed.map((file) => `${file.path} (${file.message})`).join("; ")}`,
    },
    format
  );
  exitForErrorCode("FILES_NOT_SAVED");
}

/** Whether `err` is a failure of a file Motif keeps, which has its own code. */
export function isStoredFileError(
  err: unknown
): err is CorruptFileError | StorageError {
  return err instanceof CorruptFileError || err instanceof StorageError;
}

/**
 * Commander raises `--help` and `--version` through the same channel as parse
 * failures. These are the codes that mean "printed and done", not "failed".
 */
const COMMANDER_SUCCESS_CODES = new Set([
  "commander.help",
  "commander.helpDisplayed",
  "commander.version",
]);

/**
 * Resolve `--format` straight from argv, before commander parses it.
 *
 * A parse failure never reaches the parsed options, so the envelope's shape
 * has to be decided from the raw arguments.
 */
export function formatForParseErrors(args: string[]): OutputFormat {
  const inline = args.find((arg) => arg.startsWith("--format="));

  if (inline !== undefined) {
    return resolveFormat(inline.slice("--format=".length));
  }

  const index = args.indexOf("--format");

  return resolveFormat(index === -1 ? undefined : args[index + 1]);
}

/**
 * Swallow commander's own plain-English error line.
 *
 * The RFC 7807 envelope carries the same message, and a second bare line on
 * stderr breaks a caller parsing that stream as JSON. Commander prints nothing
 * when this hook declines to call `write`.
 */
function discardCommanderErrorLine(): void {
  // Commander writes the line only if this hook calls write().
}

/**
 * Refuse an option whose value is another flag. Commander hands the next
 * argument to a value option whatever it is, so `ask --detect --dry-run`
 * would read `--dry-run` as the thing to detect and make a paid call.
 */
export function refuseFlagValues(command: Command, format: OutputFormat): void {
  for (const option of command.options) {
    if (!(option.required || option.optional)) {
      continue;
    }

    const value: unknown = command.getOptionValue(option.attributeName());
    const values = Array.isArray(value) ? value : [value];

    const flag = values.find(
      (entry): entry is string =>
        typeof entry === "string" && entry.startsWith("--")
    );

    if (flag !== undefined) {
      handleError(
        new Error(`${option.long ?? option.flags} needs a value; got ${flag}`),
        "INVALID_OPTION",
        format
      );
    }
  }
}

/**
 * The exit callback that turns commander's own failures into the CLI's error
 * envelope. `refine` sees each failure first and may emit a more specific
 * error and exit; when it returns, the generic envelope goes out.
 */
export function commanderErrorRouter(
  format: OutputFormat,
  refine?: (err: CommanderError) => void
): (err: CommanderError) => never {
  return (err) => {
    if (COMMANDER_SUCCESS_CODES.has(err.code)) {
      process.exit(err.exitCode);
    }

    refine?.(err);
    handleError(
      new Error(err.message.replace(/^error: /, "")),
      "INVALID_OPTION",
      format
    );
  };
}

/**
 * Route commander's own parse failures through the CLI error envelope.
 *
 * Commander defaults to a bare English line on stderr and exit `1`, which
 * breaks both halves of the agent contract: invalid input must exit `2`, and
 * every failure must be an RFC 7807 object. Commander's diagnosis ("missing
 * required argument 'prompt'") is the useful part, so it becomes the
 * envelope's `message`.
 *
 * Call this before registering subcommands — commander copies the exit
 * callback and output configuration into each subcommand as it is created.
 */
export function routeCommanderErrors(
  program: Command,
  format: OutputFormat
): Command {
  return program
    .hook("preAction", (_program, actionCommand) => {
      refuseFlagValues(actionCommand, format);
    })
    .configureOutput({ outputError: discardCommanderErrorLine })
    .exitOverride(commanderErrorRouter(format));
}
