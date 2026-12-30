import { join } from "node:path";

import { CREATIVE_TAXONOMY } from "@howells/motif-sdk";
import { describe, expect, it } from "vitest";

import { runMotifIn } from "./cli-env";
import {
  asRecord,
  parseJson,
  seedHistory,
  SOURCE,
  tempHome,
  withSource,
} from "./task-verbs-fixtures";

describe("value flags never swallow --dry-run", () => {
  // Without a key, a run that got past parsing would exit 3 or 5; exit 2
  // with INVALID_OPTION means it stopped before any request.
  it.each([
    [["ask", SOURCE, "--detect"], "--detect"],
    [["ask", SOURCE, "--point"], "--point"],
    [["material", SOURCE, "--extract"], "--extract"],
    [["erase", SOURCE, "--with"], "--with"],
    [["upscale", SOURCE, "--tier"], "--tier"],
    [["vary", SOURCE, "--prompt"], "--prompt"],
    [["a cat", "-m"], "--model"],
  ])("refuses %j followed by --dry-run", async (args, flag) => {
    const home = tempHome();

    const result = await runMotifIn(home, [
      ...withSource(args, home),
      "--dry-run",
      "--format",
      "json",
    ]);

    expect(result.code).toBe(2);

    const error = parseJson(result.stderr);

    expect(error.code).toBe("INVALID_OPTION");
    expect(String(error.message)).toContain(flag);
  });
});

describe("argument validation: relight, restyle, mesh", () => {
  it.each([
    [["relight", "{missing}", "--mood", "dawn"]],
    [["relight", "{missing}", "low sun"]],
    [["erase", "{missing}"]],
  ])(
    "refuses a missing image path instead of reading it as the prompt: %j",
    async (args) => {
      const home = tempHome();
      seedHistory(home);
      const missing = join(home, "kitchne.jpg");

      const result = await runMotifIn(home, [
        ...args.map((arg) => (arg === "{missing}" ? missing : arg)),
        "--dry-run",
        "--format",
        "json",
      ]);

      expect(result.code).toBe(2);

      const error = parseJson(result.stderr);

      expect(error.code).toBe("INVALID_IMAGE_PATH");
      expect(String(error.message)).toContain(missing);
    }
  );

  it("refuses --mood alongside --even", async () => {
    const home = tempHome();

    const result = await runMotifIn(home, [
      "relight",
      "--even",
      join(home, "in.png"),
      "--mood",
      "dawn",
      "--dry-run",
      "--format",
      "json",
    ]);

    expect(result.code).toBe(2);
    expect(parseJson(result.stderr).code).toBe("INVALID_OPTION");
    expect(String(parseJson(result.stderr).message)).toContain("--mood");
  });

  it("names a missing --like file as the style reference", async () => {
    const home = tempHome();
    const missing = join(home, "gouache.png");

    const result = await runMotifIn(home, [
      "restyle",
      join(home, "in.png"),
      "--like",
      missing,
      "--dry-run",
      "--format",
      "json",
    ]);

    expect(result.code).toBe(2);
    expect(String(parseJson(result.stderr).message)).toContain(missing);
  });

  it("refuses --like given twice", async () => {
    const home = tempHome();

    const result = await runMotifIn(home, [
      "restyle",
      join(home, "in.png"),
      "--like",
      join(home, "in.png"),
      "--like",
      join(home, "in.png"),
      "--dry-run",
      "--format",
      "json",
    ]);

    expect(result.code).toBe(2);
    expect(String(parseJson(result.stderr).message)).toContain(
      "--like takes one image"
    );
  });

  it.each([
    ["relight", ["prompt", "mood", "mask", "mode"]],
    ["erase", ["prompt", "mask", "mode"]],
    ["restyle", ["like"]],
    ["mesh", ["rig", "mode", "prompt"]],
    ["reframe", ["aspect", "mode"]],
    ["try-on", ["garment"]],
  ])("describes %s from its own flags", async (command, properties) => {
    const result = await runMotifIn(tempHome(), [
      "--describe",
      command,
      "--format",
      "json",
    ]);

    const schema = parseJson(result.stdout);
    const input = asRecord(asRecord(schema.input).properties);

    for (const property of properties) {
      expect(input, property).toHaveProperty([property]);
    }
  });

  it("lists the mood ids as relight's mood enum", async () => {
    const result = await runMotifIn(tempHome(), [
      "--describe",
      "relight",
      "--format",
      "json",
    ]);

    const input = asRecord(asRecord(parseJson(result.stdout).input).properties);

    expect(asRecord(input.mood).enum).toStrictEqual(
      CREATIVE_TAXONOMY.mood.map((option) => option.id)
    );
  });
});
