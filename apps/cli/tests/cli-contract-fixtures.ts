import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { CREATIVE_TAXONOMY } from "@howells/motif-sdk";
import type { CreativeField } from "@howells/motif-sdk";

import { spawnEnv } from "./cli-env";

/** Upper-case the first letter, as the SDK sentence join does. */
export function cap(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** The prompt sentence the SDK appends for one creative option id. */
export function clause(field: CreativeField, id: string): string {
  const option = CREATIVE_TAXONOMY[field].find(
    (candidate) => candidate.id === id
  );

  if (!option) {
    throw new Error(`no ${field} option ${id}`);
  }

  return option.clause;
}

export interface CliResult {
  code: number;
  stderr: string;
  stdout: string;
}

const tempHomes: string[] = [];

export function tempHome(): string {
  const dir = mkdtempSync(join(tmpdir(), "motif-cli-test-"));
  tempHomes.push(dir);

  return dir;
}

/** A 1x1 PNG; edit paths only need to exist and carry an image extension. */
export const PNG_BYTES = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64"
);

export async function runMotif(
  args: string[],
  stdin = "",
  home = tempHome(),
  env: Record<string, string> = {}
): Promise<CliResult> {
  const child = spawn(
    process.execPath,
    ["--import", "tsx", "src/index.ts", ...args],
    {
      cwd: process.cwd(),
      env: spawnEnv({
        CI: "1",
        FAL_KEY: "",
        HOME: home,
        ...env,
      }),
      stdio: ["pipe", "pipe", "pipe"],
    }
  );

  let stdout = "";
  let stderr = "";
  child.stdout.setEncoding("utf-8");
  child.stderr.setEncoding("utf-8");
  child.stdout.on("data", (chunk) => {
    stdout += chunk;
  });
  child.stderr.on("data", (chunk) => {
    stderr += chunk;
  });

  child.stdin.end(stdin);

  return await new Promise((resolve, reject) => {
    child.on("error", reject);
    child.on("close", (code) => {
      resolve({ code: code ?? 0, stderr, stdout });
    });
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export function parseJsonLine(text: string): Record<string, unknown> {
  const value: unknown = JSON.parse(text.trim());

  if (!isRecord(value)) {
    throw new Error("expected a JSON object");
  }

  return value;
}

/** Narrow a nested JSON value to a keyed object for assertions. */
export function asRecord(value: unknown): Record<string, unknown> {
  if (!isRecord(value)) {
    throw new Error("expected a JSON object");
  }

  return value;
}

/** Narrow a nested JSON value to an array for assertions. */
export function asArray(value: unknown): unknown[] {
  if (!Array.isArray(value)) {
    throw new TypeError("expected a JSON array");
  }

  return value;
}

/** Remove every temp home this suite created. */
export function cleanupTempHomes(): void {
  while (tempHomes.length > 0) {
    const dir = tempHomes.pop();

    if (dir !== undefined && dir !== "") {
      rmSync(dir, { force: true, recursive: true });
    }
  }
}
