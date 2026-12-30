import { writeFileSync } from "node:fs";
import { join } from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import {
  tempHome,
  PNG_BYTES,
  runMotif,
  parseJsonLine,
  asRecord,
  asArray,
  cleanupTempHomes,
} from "./cli-contract-fixtures";

describe("CLI contract", () => {
  afterEach(cleanupTempHomes);

  it("emits prompt warnings from the base prompt only during dry-run", async () => {
    const warned = await runMotif([
      "a shop poster on a wall, no text, no chairs",
      "--look",
      "interior",
      "--dry-run",
      "--format",
      "json",
    ]);

    expect(warned.code).toBe(0);

    const warnings = asArray(parseJsonLine(warned.stdout).warnings).map(
      (warning) => [asRecord(warning).rule, asRecord(warning).match]
    );

    expect(warnings).toStrictEqual([
      ["negated-object", "no chairs"],
      ["text-bearing-object", "poster"],
    ]);

    // The look text says "no logos, no people"; that never raises a warning.
    const clean = await runMotif([
      "a green kitchen",
      "--look",
      "interior",
      "--dry-run",
      "--format",
      "json",
    ]);

    expect(parseJsonLine(clean.stdout).warnings).toStrictEqual([]);
  });

  it("refuses a bare positional prompt that matches a command word", async () => {
    const result = await runMotif(["history", "--format", "json"]);

    expect(result.code).toBe(2);

    const error = parseJsonLine(result.stderr);

    expect(error).toMatchObject({
      code: "RESERVED_PROMPT",
      details: { didYouMean: "motif --history", prompt: "history" },
      error: true,
    });
  });

  it("points a task word with arguments at the command it means", async () => {
    const remove = await runMotif([
      "remove",
      "the car",
      "x.png",
      "--format",
      "json",
    ]);

    expect(remove.code).toBe(2);
    expect(parseJsonLine(remove.stderr)).toMatchObject({
      code: "INVALID_OPTION",
      details: { didYouMean: 'motif erase "the car" x.png', task: "remove" },
      error: true,
    });

    const grid = await runMotif(["grid", "a.png", "b.png", "--format", "json"]);

    expect(grid.code).toBe(2);
    expect(parseJsonLine(grid.stderr)).toMatchObject({
      code: "INVALID_OPTION",
      details: { didYouMean: "motif sheet a.png b.png" },
    });
  });

  it("takes one --edit path per flag, repeated, with the prompt after", async () => {
    const dir = tempHome();
    const first = join(dir, "first.png");
    const second = join(dir, "second.png");
    writeFileSync(first, PNG_BYTES);
    writeFileSync(second, PNG_BYTES);

    const result = await runMotif([
      "-e",
      first,
      "-e",
      second,
      "a cat on a windowsill",
      "--model",
      "banana3",
      "--dry-run",
      "--format",
      "json",
    ]);

    expect(result.code).toBe(0);

    const dryRun = parseJsonLine(result.stdout);

    expect(dryRun.prompt).toBe("a cat on a windowsill");
    expect(dryRun.editImages).toStrictEqual([first, second]);
  });

  it("still reports a missing --edit path as INVALID_EDIT_PATH", async () => {
    const result = await runMotif([
      "a cat on a windowsill",
      "--edit",
      "definitely-missing.png",
      "--dry-run",
      "--format",
      "json",
    ]);

    const error = parseJsonLine(result.stderr);

    expect(error).toMatchObject({ code: "INVALID_EDIT_PATH", error: true });
  });

  it("refuses a resolution the named model cannot do", async () => {
    const result = await runMotif([
      "a lighthouse",
      "-m",
      "mai-image-2.7",
      "-r",
      "4K",
      "--dry-run",
      "--format",
      "json",
    ]);

    expect(result.code).toBe(2);

    const error = parseJsonLine(result.stderr);

    expect(error.code).toBe("NO_MODEL_AVAILABLE");
    expect(error.details).toMatchObject({
      blockedBy: "resolution",
      task: "generate",
    });
  });

  it("keeps Sunburst transparency on fal in the dry run", async () => {
    const result = await runMotif([
      "a sticker of a fox",
      "-m",
      "sunburst",
      "--transparent",
      "--dry-run",
      "--format",
      "json",
    ]);

    expect(result.code).toBe(0);

    const dryRun = parseJsonLine(result.stdout);

    expect(dryRun).toMatchObject({ model: "sunburst", provider: "fal" });
    expect(asRecord(dryRun.request)).toMatchObject({
      background: "transparent",
      quality: "high",
    });
  });

  it("allows reserved-word prompts via the stdin JSON escape hatch", async () => {
    const result = await runMotif(
      ["--dry-run", "--format", "json", "--model", "banana3"],
      JSON.stringify({ prompt: "history" })
    );

    expect(result.code).toBe(0);
    expect(result.stderr).toBe("");

    const dryRun = parseJsonLine(result.stdout);

    expect(dryRun).toMatchObject({
      command: "generate",
      dryRun: true,
      prompt: "history",
    });
  });

  it("marks ephemeral dry-run generations as local-only after download", async () => {
    const result = await runMotif([
      "a cat on a windowsill",
      "--dry-run",
      "--ephemeral",
      "--format",
      "json",
      "--model",
      "banana3",
    ]);

    expect(result.code).toBe(0);
    expect(result.stderr).toBe("");

    const dryRun = parseJsonLine(result.stdout);

    expect(dryRun).toMatchObject({
      command: "generate",
      dryRun: true,
      ephemeral: true,
      historyRecorded: false,
      model: "banana3",
      storeIo: false,
      valid: true,
    });
  });

  it("normalizes current fal generation fields in dry-run output", async () => {
    const result = await runMotif([
      "studio portrait",
      "--dry-run",
      "--format",
      "json",
      "--model",
      "sunburst",
      "--aspect",
      "3:2",
      "--param",
      "background=transparent",
      "--param",
      "quality=medium",
    ]);

    expect(result.code).toBe(0);
    expect(result.stderr).toBe("");

    const dryRun = parseJsonLine(result.stdout);

    expect(dryRun).toMatchObject({
      command: "generate",
      dryRun: true,
      model: "sunburst",
      valid: true,
    });
    expect(dryRun.request).toMatchObject({
      background: "transparent",
      image_size: { height: 1344, width: 2016 },
      quality: "medium",
    });
  });

  it("normalizes Nano Banana 3 current API fields in dry-run output", async () => {
    const result = await runMotif([
      "current launch poster",
      "--dry-run",
      "--format",
      "json",
      "--model",
      "banana3",
      "--aspect",
      "auto",
      "--resolution",
      "1K",
      "--param",
      "enable_web_search=true",
      "--param",
      "limit_generations=true",
      "--param",
      "thinking_level=minimal",
    ]);

    expect(result.code).toBe(0);
    expect(result.stderr).toBe("");

    const dryRun = parseJsonLine(result.stdout);

    expect(dryRun).toMatchObject({
      command: "generate",
      dryRun: true,
      model: "banana3",
      valid: true,
    });
    expect(dryRun.request).toMatchObject({
      aspect_ratio: "auto",
      enable_web_search: true,
      limit_generations: true,
      resolution: "1K",
      thinking_level: "minimal",
    });
  });

  it("allows stdin JSON dry-run without FAL_KEY", async () => {
    const result = await runMotif(
      ["--format", "json"],
      JSON.stringify({
        command: "generate",
        dryRun: true,
        model: "banana3",
        prompt: "stdin cat",
      })
    );

    expect(result.code).toBe(0);

    const dryRun = parseJsonLine(result.stdout);

    expect(dryRun).toMatchObject({
      command: "generate",
      dryRun: true,
      model: "banana3",
      prompt: "stdin cat",
      valid: true,
    });
  });

  it("emits structured errors with stable metadata", async () => {
    const result = await runMotif([
      "test prompt",
      "--dry-run",
      "--format",
      "json",
      "--model",
      "missing-model",
    ]);

    expect(result.code).toBe(2);
    expect(result.stdout).toBe("");

    const error = parseJsonLine(result.stderr);

    expect(error).toMatchObject({
      code: "UNKNOWN_MODEL",
      doc_uri: "motif://describe/errors#unknown-model",
      error: true,
      is_retriable: false,
      status: 400,
      type: "urn:motif:error:unknown-model",
    });
  });

  it("plans a vary with --markup on a Model that takes markup", async () => {
    const home = tempHome();
    const source = join(home, "source.png");
    const markup = join(home, "markup.png");
    writeFileSync(source, PNG_BYTES);
    writeFileSync(markup, PNG_BYTES);

    const result = await runMotif(
      ["vary", source, "--markup", markup, "--dry-run", "--format", "json"],
      "",
      home
    );

    expect(result.code).toBe(0);

    const plan = parseJsonLine(result.stdout);

    expect(plan.model).toBe("sunburst");
    expect(asRecord(plan.request).markup_image_url).toMatch(/^<data url/u);

    const refused = await runMotif(
      ["vary", source, "--markup", markup, "-m", "banana3", "--dry-run"],
      "",
      home
    );

    expect(refused.code).toBe(2);
    expect(refused.stdout + refused.stderr).toContain("--markup");
  });

  it("asks for GIF output and names the file for it", async () => {
    const result = await runMotif([
      "a looping flame",
      "--output-format",
      "gif",
      "--param",
      "frame_count=12",
      "-m",
      "sunburst",
      "--dry-run",
      "--format",
      "json",
    ]);

    expect(result.code).toBe(0);

    const plan = parseJsonLine(result.stdout);

    expect(plan.output).toMatch(/\.gif$/u);
    expect(plan.request).toMatchObject({
      frame_count: 12,
      output_format: "gif",
    });
  });
});
