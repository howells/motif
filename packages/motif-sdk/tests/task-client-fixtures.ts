import { createMotif } from "../src/index";
import type { FalFetch, MotifClient, TaskId, TaskInput } from "../src/index";

interface RecordedCall {
  body: unknown;
  headers: Record<string, string>;
  method: string;
  url: string;
}

interface Reply {
  data: unknown;
  requestId?: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function stringHeaders(headers: unknown): Record<string, string> {
  if (!isRecord(headers)) {
    return {};
  }

  return Object.fromEntries(
    Object.entries(headers).filter(
      (entry): entry is [string, string] => typeof entry[1] === "string"
    )
  );
}

/** A fake fetch that records every call and answers from `respond`. */
export function fakeFetch(respond: (call: RecordedCall) => Reply) {
  const calls: RecordedCall[] = [];

  const fetch: FalFetch = async (url, init) => {
    const { body } = init;

    const call: RecordedCall = {
      body: typeof body === "string" ? JSON.parse(body) : undefined,
      headers: stringHeaders(init.headers),
      method: init.method ?? "GET",
      url,
    };

    calls.push(call);
    const reply = respond(call);

    return await Promise.resolve(
      new Response(JSON.stringify(reply.data), {
        headers: {
          "Content-Type": "application/json",
          ...(reply.requestId !== undefined && {
            "x-fal-request-id": reply.requestId,
          }),
        },
        status: 200,
      })
    );
  };

  return { calls, fetch };
}

export function noop(): void {
  // A callback that hears nothing.
}

export const noNetwork = fakeFetch(() => {
  throw new Error("plan must not fetch");
});

export function client(fetch: FalFetch = noNetwork.fetch): MotifClient {
  return createMotif({ falKey: "test", fetch, retries: 0 });
}

export const IMAGE = "https://example.com/source.png";
export const REFERENCE = "https://example.com/reference.png";

function dataUrl(mediaType: string, bytes: number[]): string {
  return `data:${mediaType};base64,${Buffer.from(bytes).toString("base64")}`;
}

function uint32(value: number): number[] {
  const bytes = Buffer.alloc(4);
  bytes.writeUInt32BE(value);

  return [...bytes];
}

function uint16(value: number): number[] {
  const bytes = Buffer.alloc(2);
  bytes.writeUInt16BE(value);

  return [...bytes];
}

/** The PNG signature and IHDR chunk: enough header to carry dimensions. */
export function pngDataUrl(width: number, height: number): string {
  return dataUrl("image/png", [
    0x89,
    0x50,
    0x4e,
    0x47,
    0x0d,
    0x0a,
    0x1a,
    0x0a,
    ...uint32(13),
    ...Buffer.from("IHDR"),
    ...uint32(width),
    ...uint32(height),
    8,
    6,
    0,
    0,
    0,
  ]);
}

/** SOI, an APP0 segment to skip, then SOF0 with the frame size. */
export function jpegDataUrl(width: number, height: number): string {
  return dataUrl("image/jpeg", [
    0xff,
    0xd8,
    0xff,
    0xe0,
    ...uint16(16),
    ...Buffer.from("JFIF\0"),
    1,
    1,
    0,
    0,
    1,
    0,
    1,
    0,
    0,
    0xff,
    0xc0,
    ...uint16(17),
    8,
    ...uint16(height),
    ...uint16(width),
    3,
    1,
    0x22,
    0,
    2,
    0x11,
    1,
    3,
    0x11,
    1,
  ]);
}

export function planned(task: TaskId, input: TaskInput) {
  const result = client().plan(task, input);

  if (result.isErr()) {
    throw result.error;
  }

  return result.value;
}

export function refused(task: TaskId, input: TaskInput) {
  const result = client().plan(task, input);

  if (result.isOk()) {
    throw new Error(`expected ${task} to be refused`);
  }

  return result.error;
}
