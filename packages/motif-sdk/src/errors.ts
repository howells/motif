/** `MotifError` and the fal HTTP error mapping. */

export class MotifError extends Error {
  readonly status: number;
  readonly code?: string;
  /** fal's request-correlation id (from the `x-fal-request-id` header or the
   * error body). Ties a failure back to fal's dashboard/support. */
  readonly requestId?: string;
  /** Structured context for the failure, e.g. the refused field. */
  readonly details?: Record<string, unknown>;

  constructor(
    message: string,
    status: number,
    code?: string,
    requestId?: string,
    details?: Record<string, unknown>
  ) {
    super(message);
    this.name = "MotifError";
    this.status = status;
    this.code = code;
    this.requestId = requestId;
    this.details = details;
  }
}

/** Error code for a fal account that is locked, usually for lack of credit. */
export const ACCOUNT_LOCKED = "ACCOUNT_LOCKED";

/**
 * Error code for a request that can bill a job and got no clear answer (a
 * connection error, a timeout, a 5xx, or an unreadable acceptance). fal may
 * have accepted it, so the caller must not blindly submit it again.
 */
export const SUBMISSION_UNCERTAIN = "SUBMISSION_UNCERTAIN";

/**
 * Error code for a resumed request fal has no record of: the id is wrong, it
 * belongs to another endpoint, or fal no longer keeps its result.
 */
export const REQUEST_NOT_FOUND = "REQUEST_NOT_FOUND";

/** Error code for a fal response whose body was not the JSON it should be. */
export const INVALID_RESPONSE = "INVALID_RESPONSE";

const ACCOUNT_LOCKED_DETAIL = "User is locked";

/**
 * Whether a fal HTTP failure means the account is locked.
 *
 * fal answers `403 {"detail":"User is locked. Reason: TOP_UP."}` when the
 * account has run out of credit. Retrying cannot help, and the key is valid.
 */
export function isFalAccountLocked(status: number, body: string): boolean {
  return status === 403 && body.includes(ACCOUNT_LOCKED_DETAIL);
}

/**
 * Build the `MotifError` for a non-OK fal response, recognising a locked
 * account as `ACCOUNT_LOCKED`.
 */
export function falHttpError(
  status: number,
  body: string,
  requestId?: string
): MotifError {
  if (isFalAccountLocked(status, body)) {
    return new MotifError(
      `fal account is locked because it is out of credit (fal said: ${body})`,
      status,
      ACCOUNT_LOCKED,
      requestId
    );
  }

  return new MotifError(
    `Request failed: ${status} ${body}`,
    status,
    undefined,
    requestId
  );
}

/**
 * Coerce an unknown thrown value into a `MotifError`.
 *
 * Preserves an existing `MotifError`, and lifts a string `code` field (e.g.
 * `CreativeOptionError`'s `"INVALID_OPTION"`) onto the returned error so callers
 * keep structured error metadata. Status `0` marks a non-HTTP local error.
 */
export function toMotifError(error: unknown): MotifError {
  if (error instanceof MotifError) {
    return error;
  }

  const message = error instanceof Error ? error.message : String(error);

  const code =
    error instanceof Error && "code" in error && typeof error.code === "string"
      ? error.code
      : undefined;

  return new MotifError(message, 0, code);
}

/**
 * The option a refused request was stopped on, from either refusal shape: an
 * `INVALID_OPTION` names it as `details.field`, a `NO_MODEL_AVAILABLE` as
 * `details.blockedBy`. Undefined when the error names no option.
 */
export function refusedOption(error: MotifError): string | undefined {
  const key =
    error.code === "INVALID_OPTION"
      ? error.details?.field
      : error.code === "NO_MODEL_AVAILABLE"
        ? error.details?.blockedBy
        : undefined;

  return typeof key === "string" ? key : undefined;
}
