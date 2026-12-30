import type { JobStatus } from "./types";

/**
 * Boundary parsing for fal.ai HTTP responses.
 *
 * `Response.json()` yields `any`; these helpers narrow that untyped payload into
 * the SDK's response types with runtime guards instead of unchecked assertions.
 */

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

/** A record that is not an array. */
export function isPlainRecord(
  value: unknown
): value is Record<string, unknown> {
  return isRecord(value) && !Array.isArray(value);
}

export function asString(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined;
}

export function asNumber(value: unknown): number | undefined {
  return typeof value === "number" ? value : undefined;
}

/** Only a non-negative decimal quantity from the finished response is usage. */
export function billableUnitsOf(
  header: string | null | undefined
): number | undefined {
  const value = header?.trim();

  if (
    value === undefined ||
    !/^(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/iu.test(value)
  ) {
    return undefined;
  }

  const units = Number(value);

  return Number.isFinite(units) ? units : undefined;
}

export function parseLogs(value: unknown): JobStatus["logs"] {
  if (!Array.isArray(value)) {
    return undefined;
  }

  const entries: { message: string; timestamp: string }[] = [];

  for (const entry of value) {
    if (isRecord(entry)) {
      entries.push({
        message: asString(entry.message) ?? "",
        timestamp: asString(entry.timestamp) ?? "",
      });
    }
  }

  return entries;
}

export interface QueueSubmission {
  requestId: string;
  responseUrl?: string;
}

/**
 * Extract the endpoint path from a fal queue `response_url`, falling back to
 * the submitted endpoint when the URL is absent or unparseable.
 */
export function endpointFromQueueUrl(
  url: string | undefined,
  fallback: string
): string {
  const safeFallback = queueAppPath(fallback);

  if (url === undefined || url === "") {
    return safeFallback;
  }

  try {
    const parsed = new URL(url);

    if (parsed.protocol !== "https:") {
      return safeFallback;
    }

    const match = /^\/(.+)\/requests\//.exec(parsed.pathname);

    return match?.[1] ?? safeFallback;
  } catch {
    return safeFallback;
  }
}

/**
 * The queue path a submitted run is read back from: fal's app id, its owner and
 * app, without any route below it. `fal-ai/nano-banana-pro/edit` is submitted
 * there but read at `fal-ai/nano-banana-pro/requests/<id>`; the full path
 * answers 405. A live submit learns this from `response_url`; a resume has
 * only the id, so it derives it.
 */
export function queueAppPath(endpoint: string): string {
  return endpoint.split("/").slice(0, 2).join("/");
}

export function parseQueueSubmission(data: unknown): QueueSubmission {
  if (!isRecord(data)) {
    return { requestId: "" };
  }

  return {
    requestId: asString(data.request_id) ?? "",
    responseUrl: asString(data.response_url),
  };
}

/**
 * Normalize `HeadersInit` (which may be a `Headers`, an array of pairs, or a
 * record) into a plain `Record<string, string>` so callers can spread it into
 * an object literal without the array-spread hazard. The record branch narrows
 * cleanly, so no assertion is needed.
 */
export function toHeaderRecord(
  headers: HeadersInit | undefined
): Record<string, string> {
  if (headers === undefined) {
    return {};
  }

  if (headers instanceof Headers) {
    const record: Record<string, string> = {};

    for (const [key, value] of headers.entries()) {
      record[key] = value;
    }

    return record;
  }

  if (Array.isArray(headers)) {
    const record: Record<string, string> = {};

    for (const [key, value] of headers) {
      record[key] = value;
    }

    return record;
  }

  return headers;
}

/**
 * Extract fal's request-correlation id from a non-OK error body.
 *
 * fal error payloads sometimes carry the id under `request_id`, `requestId`,
 * or `trace_id`. Used as a fallback when the `x-fal-request-id` response header
 * is absent; returns `undefined` if the body is not cleanly parseable.
 */
export function requestIdFromBody(text: string): string | undefined {
  let parsed: unknown;

  try {
    parsed = JSON.parse(text);
  } catch {
    return undefined;
  }

  if (!isRecord(parsed)) {
    return undefined;
  }

  return (
    asString(parsed.request_id) ??
    asString(parsed.requestId) ??
    asString(parsed.trace_id)
  );
}
