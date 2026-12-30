import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { CREATIVE_TAXONOMY } from "@howells/motif-sdk";
import type { CreativeField } from "@howells/motif-sdk";
import { expect, onTestFinished } from "vitest";

import { MODELS } from "../../../packages/motif-sdk/src/models";
import { FAL_TOOL_IDS } from "../../../packages/motif-sdk/src/tools";

export const PNG_1X1 = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64"
);

/** A fresh HOME holding `in.png`, a 1x1 source image. */
export function tempHome(): string {
  const dir = mkdtempSync(join(tmpdir(), "motif-verbs-test-"));
  onTestFinished(() => {
    rmSync(dir, { force: true, recursive: true });
  });
  writeFileSync(join(dir, "in.png"), PNG_1X1);

  return dir;
}

export function asRecord(value: unknown): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error("expected a JSON object");
  }

  return { ...value };
}

/**
 * The prompt sentence the SDK appends for one creative option id, less its
 * first letter, which the sentence join capitalises.
 */
export function clause(field: CreativeField, id: string): string {
  const option = CREATIVE_TAXONOMY[field].find((entry) => entry.id === id);

  if (option === undefined) {
    throw new Error(`no ${field} option ${id}`);
  }

  return option.clause.slice(1);
}

export function parseJson(text: string): Record<string, unknown> {
  const value: unknown = JSON.parse(text.trim());

  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error(`expected a JSON object: ${text}`);
  }

  return { ...value };
}

export const SOURCE = "{source}";

/** A last generation at `in.png`, as history records it. */
export function seedHistory(home: string): void {
  mkdirSync(join(home, ".motif"), { recursive: true });
  writeFileSync(
    join(home, ".motif", "history.json"),
    JSON.stringify({
      generations: [
        {
          aspect: "1:1",
          cost: 0.04,
          id: "gen-one",
          model: "muse-image-2",
          output: join(home, "in.png"),
          prompt: "a cat",
          resolution: "1K",
          timestamp: "2026-07-01T00:00:00.000Z",
        },
      ],
      lastSessionDate: "2026-07-01",
      totalCost: {
        allTime: 0.04,
        session: 0,
        today: 0,
        unknown: { allTime: 0, session: 0, today: 0 },
      },
    })
  );
}

export function withSource(args: string[], home: string): string[] {
  return args.map((arg) => (arg === SOURCE ? join(home, "in.png") : arg));
}

/**
 * Ids that are also a verb, mode flag or task word, so they legitimately
 * appear in human output without naming a Model.
 */
const NAME_EXCLUSIONS = new Set(["lineart", "rmbg", "scribble"]);

function escapeRegExp(text: string): string {
  return text.replaceAll(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`);
}

const MODEL_WORDS = [
  ...Object.keys(MODELS),
  ...FAL_TOOL_IDS,
  ...Object.values(MODELS).map((model) => model.name),
].filter((word) => !NAME_EXCLUSIONS.has(word));

const MODEL_PATTERN = new RegExp(
  `(?<![\\w-])(${[...new Set(MODEL_WORDS)].map(escapeRegExp).join("|")})(?![\\w-])`
);

export function expectNoModelNames(text: string, label: string): void {
  const match = MODEL_PATTERN.exec(text);
  expect(
    match?.[0],
    `${label}: ${match?.input.slice(Math.max(0, match.index - 40), match.index + 40)}`
  ).toBeUndefined();
}
