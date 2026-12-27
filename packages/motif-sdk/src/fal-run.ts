/**
 * Running a prepared request on fal: synchronously, or through the queue with
 * polling until the result is in.
 */

import { err, ok } from "neverthrow";
import type { Result } from "neverthrow";

import { INVALID_RESPONSE, MotifError, SUBMISSION_UNCERTAIN } from "./errors";
import {
  FAL_BASE_URL,
  FAL_QUEUE_URL,
  getJobStatus,
  readJson,
  request,
} from "./fal-http";
import type { FalConnection, FalRequestInit } from "./fal-http";
import {
  asString,
  endpointFromQueueUrl,
  isRecord,
  parseQueueSubmission,
} from "./fal-parse";
import type { JobStatus, QueuedJob } from "./types";

/** Poll cadence for queued runs: ramp quickly, then settle at 3s. */
const POLL_INTERVALS_MS = [500, 1000, 2000, 3000] as const;
const MAX_POLL_ATTEMPTS = 160;

type OnProgress = (
  status: JobStatus["status"],
  queuePosition?: number,
  logs?: readonly { message: string; timestamp: string }[]
) => void;

/** A request ready to send: endpoint, body and any extra headers. */
export interface PreparedFalRequest {
  body: Record<string, unknown>;
  endpoint: string;
  headers?: Record<string, string>;
}

/** A finished fal response, the request id it carried and what fal billed. */
export interface FalRequestResult {
  /** fal's `x-fal-billable-units` header, in the endpoint's own unit. */
  billableUnits?: number;
  data: Record<string, unknown>;
  requestId?: string;
}

function billableUnitsOf(headers: Headers): number | undefined {
  const header = headers.get("x-fal-billable-units");
  const units = header === null || header === "" ? Number.NaN : Number(header);
  return Number.isFinite(units) ? units : undefined;
}

/** A billable POST: attempted once, because a repeat could bill twice. */
function requestInit(prepared: PreparedFalRequest): FalRequestInit {
  return {
    body: JSON.stringify(prepared.body),
    headers: prepared.headers ?? {},
    method: "POST",
    safeToRetry: false,
  };
}

/**
 * An error from a job fal accepted, with the id and queue path a caller needs
 * to resume it (`MotifClient.resume`). Its message says the job may still be billed.
 */
function acceptedJobError(error: MotifError, job: QueuedJob): MotifError {
  return new MotifError(
    `${error.message} (fal accepted request ${job.requestId}; it may still finish and be billed, so do not submit it again)`,
    error.status,
    error.code,
    job.requestId,
    { ...error.details, endpoint: job.endpoint, requestId: job.requestId }
  );
}

/** POST a prepared request to fal's synchronous endpoint. */
export async function runRequest(
  connection: FalConnection,
  prepared: PreparedFalRequest
): Promise<Result<FalRequestResult, MotifError>> {
  const response = await request(
    connection,
    `${FAL_BASE_URL}/${prepared.endpoint}`,
    requestInit(prepared)
  );
  if (response.isErr()) {
    return err(response.error);
  }

  const parsed = await readJson(response.value, "run response");
  if (parsed.isErr()) {
    // fal answered 200, so the run finished and was billed.
    return err(
      new MotifError(
        `${parsed.error.message}; the run finished at fal and may have been billed`,
        parsed.error.status,
        INVALID_RESPONSE,
        parsed.error.requestId,
        { endpoint: prepared.endpoint }
      )
    );
  }
  const record = isRecord(parsed.value) ? parsed.value : {};
  const requestId =
    response.value.headers.get("x-fal-request-id") ??
    asString(record.request_id);
  return ok({
    billableUnits: billableUnitsOf(response.value.headers),
    data: record,
    requestId: requestId ?? undefined,
  });
}

/** Submit a prepared request to the fal queue. */
export async function submitRequest(
  connection: FalConnection,
  prepared: PreparedFalRequest,
  webhookUrl?: string
): Promise<Result<QueuedJob, MotifError>> {
  const baseUrl = `${FAL_QUEUE_URL}/${prepared.endpoint}`;
  const url =
    webhookUrl === undefined
      ? baseUrl
      : `${baseUrl}?fal_webhook=${encodeURIComponent(webhookUrl)}`;
  const response = await request(connection, url, requestInit(prepared));
  if (response.isErr()) {
    return err(response.error);
  }

  const parsed = await readJson(response.value, "queue submission response");
  const submission = parseQueueSubmission(parsed.isOk() ? parsed.value : null);
  if (submission.requestId === "") {
    return err(
      new MotifError(
        "fal's queue submission response carried no request id. fal may have accepted the request and may bill for it; check fal's dashboard before submitting again.",
        response.value.status,
        SUBMISSION_UNCERTAIN,
        undefined,
        { endpoint: prepared.endpoint }
      )
    );
  }

  return ok({
    endpoint: endpointFromQueueUrl(submission.responseUrl, prepared.endpoint),
    requestId: submission.requestId,
  });
}

/** Fetch the finished payload for a queued run. */
export async function getJobResult(
  connection: FalConnection,
  job: QueuedJob
): Promise<Result<FalRequestResult, MotifError>> {
  const url = `${FAL_QUEUE_URL}/${job.endpoint}/requests/${encodeURIComponent(job.requestId)}`;
  const response = await request(connection, url, { safeToRetry: true });
  if (response.isErr()) {
    return err(response.error);
  }

  const parsed = await readJson(response.value, "job result");
  if (parsed.isErr()) {
    return err(parsed.error);
  }
  return ok({
    billableUnits: billableUnitsOf(response.value.headers),
    data: isRecord(parsed.value) ? parsed.value : {},
    requestId: job.requestId,
  });
}

/** Poll a submitted job to completion and fetch its result. Submits nothing. */
export async function awaitQueuedRequest(
  connection: FalConnection,
  job: QueuedJob,
  onProgress?: OnProgress
): Promise<Result<FalRequestResult, MotifError>> {
  // fal sends the whole log on every poll; the caller is told only what is new.
  let logsSeen = 0;
  for (let attempt = 0; attempt < MAX_POLL_ATTEMPTS; attempt++) {
    const status = await getJobStatus(connection, job.endpoint, job.requestId);
    if (status.isErr()) {
      return err(acceptedJobError(status.error, job));
    }

    const logs = status.value.logs ?? [];
    const fresh = logs.slice(logs.length < logsSeen ? 0 : logsSeen);
    logsSeen = logs.length;
    if (fresh.length > 0) {
      onProgress?.(status.value.status, status.value.queuePosition, fresh);
    } else {
      onProgress?.(status.value.status, status.value.queuePosition);
    }

    if (status.value.status === "completed") {
      const result = await getJobResult(connection, job);
      if (result.isErr()) {
        return err(acceptedJobError(result.error, job));
      }
      return result;
    }

    if (status.value.status === "failed") {
      const message = status.value.error ?? "Queued run failed";
      return err(
        new MotifError(message, 0, undefined, job.requestId, {
          endpoint: job.endpoint,
          jobFailed: true,
          requestId: job.requestId,
        })
      );
    }

    const delayMs =
      POLL_INTERVALS_MS[Math.min(attempt, POLL_INTERVALS_MS.length - 1)] ??
      3000;
    await new Promise((resolve) => {
      setTimeout(resolve, delayMs);
    });
  }

  return err(acceptedJobError(new MotifError("Queued run timed out", 0), job));
}

/**
 * Submit a prepared request, poll it to completion and fetch the result.
 * `onSubmitted` hears the request id as soon as fal accepts the job, before
 * any wait, so a caller can keep it and resume the same job later.
 */
export async function runRequestQueued(
  connection: FalConnection,
  prepared: PreparedFalRequest,
  onProgress?: OnProgress,
  onSubmitted?: (requestId: string) => void
): Promise<Result<FalRequestResult, MotifError>> {
  const job = await submitRequest(connection, prepared);
  if (job.isErr()) {
    return err(job.error);
  }
  onSubmitted?.(job.value.requestId);
  return await awaitQueuedRequest(connection, job.value, onProgress);
}
