import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import {
  history,
  json,
  motif,
  objects,
  project,
  REMOTE_PNG,
} from "./pipeline-helpers";

const RESULT = { images: [REMOTE_PNG] };

function pendingFiles(dir: string): string[] {
  const path = join(dir, ".motif", "pending");

  return existsSync(path) ? readdirSync(path) : [];
}

function loggedRequests(logPath: string): { method: string; url: string }[] {
  if (!existsSync(logPath)) {
    return [];
  }

  return readFileSync(logPath, "utf-8")
    .trim()
    .split("\n")
    .filter(Boolean)
    .map((line) => {
      const parsed = json(line);

      return {
        method: String(parsed.method),
        url: String(parsed.url),
      };
    });
}

describe("CLI --async submission", () => {
  it("submits generate to the queue without polling, writes a pending record, and collects via motif resume", async () => {
    const dir = project();
    const logPath = join(dir, "requests.ndjson");

    const submitted = await motif(
      dir,
      ["a cat", "-o", "cat.png", "--async", "--format", "json"],
      RESULT,
      { FAKE_FAL_LOG: logPath }
    );

    expect(submitted.code).toBe(0);
    expect(submitted.stderr).toBe("");

    const payload = json(submitted.stdout);

    expect(payload).toMatchObject({
      async: true,
      command: "generate",
      output: join(dir, "cat.png"),
      requestId: "fake-request",
      resume: "motif resume fake-request",
      status: "queued",
    });
    expect(loggedRequests(logPath)).toHaveLength(1);
    expect(loggedRequests(logPath)[0]?.method).toBe("POST");
    expect(loggedRequests(logPath)[0]?.url).toMatch(
      /^https:\/\/queue\.fal\.run\//
    );
    expect(pendingFiles(dir)).toStrictEqual(["fake-request.json"]);
    expect(existsSync(join(dir, "cat.png"))).toBe(false);

    const collected = await motif(
      dir,
      ["resume", "fake-request", "--format", "json"],
      RESULT
    );

    expect(collected.code).toBe(0);
    expect(
      objects(json(collected.stdout).images).map((i) => i.path)
    ).toStrictEqual([join(dir, "cat.png")]);
    expect(existsSync(join(dir, "cat.png"))).toBe(true);
    expect(pendingFiles(dir)).toStrictEqual([]);
    expect(history(dir)).toHaveLength(1);
  });

  it("submits a Task verb to the queue without waiting and collects it via motif resume", async () => {
    const dir = project();
    const logPath = join(dir, "requests.ndjson");

    const submitted = await motif(
      dir,
      [
        "erase",
        "the car",
        "in.png",
        "-o",
        "clean.png",
        "--async",
        "--format",
        "json",
      ],
      RESULT,
      { FAKE_FAL_LOG: logPath }
    );

    expect(submitted.code).toBe(0);
    expect(json(submitted.stdout)).toMatchObject({
      async: true,
      command: "erase",
      output: join(dir, "clean.png"),
      requestId: "fake-request",
      resume: "motif resume fake-request",
      status: "queued",
    });
    expect(loggedRequests(logPath)).toHaveLength(1);
    expect(loggedRequests(logPath)[0]?.url).toMatch(
      /^https:\/\/queue\.fal\.run\//
    );
    expect(pendingFiles(dir)).toStrictEqual(["fake-request.json"]);

    const collected = await motif(
      dir,
      ["resume", "fake-request", "--format", "json"],
      RESULT
    );

    expect(collected.code).toBe(0);
    expect(existsSync(join(dir, "clean.png"))).toBe(true);
    expect(pendingFiles(dir)).toStrictEqual([]);
  });

  it("refuses --async combined with --ephemeral before making any request", async () => {
    const dir = project();
    const logPath = join(dir, "requests.ndjson");

    const run = await motif(
      dir,
      ["a cat", "--async", "--ephemeral", "--format", "json"],
      RESULT,
      { FAKE_FAL_LOG: logPath }
    );

    expect(run.code).toBe(2);
    expect(json(run.stderr).code).toBe("INVALID_OPTION");
    expect(String(json(run.stderr).message)).toContain("ephemeral");
    expect(loggedRequests(logPath)).toHaveLength(0);
  });

  it("checks a pending run's status once via motif resume --status without collecting or deleting the pending record", async () => {
    const dir = project();
    await motif(
      dir,
      ["a cat", "-o", "cat.png", "--async", "--format", "json"],
      RESULT
    );

    const logPath = join(dir, "status.ndjson");

    const checked = await motif(
      dir,
      ["resume", "fake-request", "--status", "--format", "json"],
      RESULT,
      { FAKE_FAL_LOG: logPath, FAKE_FAL_STATUS: "IN_PROGRESS" }
    );

    expect(checked.code).toBe(0);
    expect(checked.stderr).toBe("");
    expect(json(checked.stdout)).toMatchObject({
      command: "resume",
      output: join(dir, "cat.png"),
      requestId: "fake-request",
      resumes: "generate",
      status: "processing",
    });
    expect(loggedRequests(logPath)).toHaveLength(1);
    expect(loggedRequests(logPath)[0]?.url).toContain("/status");
    expect(pendingFiles(dir)).toStrictEqual(["fake-request.json"]);
    expect(existsSync(join(dir, "cat.png"))).toBe(false);
  });

  it("refuses motif resume --status without a request id and clears stale records on 404", async () => {
    const dir = project();

    const bare = await motif(
      dir,
      ["resume", "--status", "--format", "json"],
      RESULT
    );

    expect(bare.code).toBe(2);
    expect(json(bare.stderr).code).toBe("INVALID_OPTION");

    await motif(dir, ["a cat", "--async", "--format", "json"], RESULT);

    const missing = await motif(
      dir,
      ["resume", "fake-request", "--status", "--format", "json"],
      RESULT,
      { FAKE_FAL_STATUS_HTTP: "404" }
    );

    expect(missing.code).toBe(4);
    expect(json(missing.stderr).code).toBe("REQUEST_NOT_FOUND");
    expect(pendingFiles(dir)).toStrictEqual([]);
  });

  it("refuses --status combined with --dry-run, --output, or --open, and clears failed pending records", async () => {
    const dir = project();
    await motif(dir, ["a cat", "--async", "--format", "json"], RESULT);

    for (const extra of [["--dry-run"], ["-o", "x.png"], ["--open"]]) {
      const conflict = await motif(
        dir,
        ["resume", "fake-request", "--status", ...extra, "--format", "json"],
        RESULT
      );

      expect(conflict.code).toBe(2);
      expect(json(conflict.stderr).code).toBe("INVALID_OPTION");
    }

    const failed = await motif(
      dir,
      ["resume", "fake-request", "--status", "--format", "json"],
      RESULT,
      { FAKE_FAL_STATUS: "FAILED", FAKE_FAL_STATUS_ERROR: "out of memory" }
    );

    expect(failed.code).toBe(0);
    expect(json(failed.stdout)).toMatchObject({
      error: "out of memory",
      status: "failed",
    });
    expect(pendingFiles(dir)).toStrictEqual([]);
  });
});
