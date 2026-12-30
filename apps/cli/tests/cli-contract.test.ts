import { CREATIVE_TAXONOMY, TASKS } from "@howells/motif-sdk";
import { afterEach, describe, expect, it } from "vitest";

import {
  clause,
  runMotif,
  parseJsonLine,
  asRecord,
  asArray,
  cleanupTempHomes,
} from "./cli-contract-fixtures";

const limits = async (task: string) =>
  new Map<unknown, Record<string, unknown>>(
    asArray(
      parseJsonLine(
        (await runMotif(["--describe", task, "--format", "json"])).stdout
      ).ranking
    )
      .map(asRecord)
      .map((entry) => [entry.model, entry])
  );

describe("CLI contract", () => {
  afterEach(cleanupTempHomes);

  it("shows help when run with no arguments", async () => {
    const result = await runMotif([]);

    expect(result.code).toBe(0);
    expect(result.stdout).toContain("Usage:");
  });

  it("emits the full schema as structured JSON", async () => {
    const result = await runMotif(["--describe", "--format", "json"]);

    expect(result.code).toBe(0);
    expect(result.stderr).toBe("");

    const schema = parseJsonLine(result.stdout);

    expect(schema.name).toBe("motif");
    expect(schema).toHaveProperty("commands");
    expect(schema).toHaveProperty("errors");
  });

  it("gives every described command whenToUse, notFor and tasks", async () => {
    const result = await runMotif(["--describe", "--format", "json"]);
    const commands = asRecord(parseJsonLine(result.stdout).commands);

    for (const [name, value] of Object.entries(commands)) {
      const command = asRecord(value);

      expect(command.whenToUse, name).toBeTypeOf("string");
      expect(command.notFor, name).toBeTypeOf("string");
      expect(asArray(command.tasks).length, name).toBeGreaterThan(0);
    }

    expect(asRecord(commands.ask).mutating).toBe(false);
    expect(asRecord(commands.erase).mutating).toBe(true);
    expect(
      asRecord(asRecord(asRecord(commands.series).subcommandTasks).run)
        .whenToUse
    ).toBeTypeOf("string");
  });

  it("describes the task table alone with --describe tasks", async () => {
    const result = await runMotif(["--describe", "tasks", "--format", "json"]);

    expect(result.code).toBe(0);

    const table = parseJsonLine(result.stdout);
    const commands = asRecord(table.commands);

    for (const name of ["generate", "vary", "erase", "series run"]) {
      expect(commands, name).toHaveProperty([name]);
    }

    expect(asRecord(table.tasks).outpaint).toBe("reframe");
  });

  it("prints the task table in human format rather than nothing", async () => {
    const result = await runMotif(["--describe", "tasks", "--format", "human"]);

    expect(result.code).toBe(0);

    const table = asRecord(JSON.parse(result.stdout));

    expect(asRecord(table.tasks).outpaint).toBe("reframe");
  });

  it("exposes task-specific model rankings without changing the model ID arrays", async () => {
    for (const args of [
      ["--describe", "tasks", "--format", "json"],
      ["--describe", "generate", "--format", "json"],
    ]) {
      const result = await runMotif(args);

      expect(result.code).toBe(0);

      const schema = parseJsonLine(result.stdout);

      const generate = args.includes("tasks")
        ? asRecord(asRecord(schema.commands).generate)
        : schema;

      expect(generate.models).toStrictEqual([
        ...new Set(TASKS.generate.models.map(({ model }) => model)),
      ]);

      const ranking = asArray(generate.ranking).map(asRecord);

      expect(ranking.length).toBeGreaterThan(0);

      for (const entry of ranking) {
        expect(entry.model).toBeTypeOf("string");
        expect(entry).toHaveProperty("benchmark");
        expect(asRecord(entry.sizing).kind).toBeTypeOf("string");
      }
    }
  });

  it("uses the largest supported count in every image-count schema", async () => {
    const { stdout } = await runMotif(["--describe", "--format", "json"]);
    const commands = asRecord(parseJsonLine(stdout).commands);

    const maxCount = Math.max(
      ...asArray(asRecord(commands.generate).ranking).map((entry) =>
        Number(asRecord(entry).maxCount)
      )
    );

    expect(maxCount).toBe(10);

    for (const name of ["generate", "vary", "series"]) {
      expect(commands[name]).toMatchObject({
        input: { properties: { numImages: { maximum: maxCount, minimum: 1 } } },
      });
    }
  });

  it("says how many images each generation Model makes and which factors each upscaler takes", async () => {
    const generate = await limits("generate");

    expect(generate.get("sunburst")).toMatchObject({ maxCount: 10 });
    expect(generate.get("banana3")).toMatchObject({ maxCount: 4 });
    expect(generate.get("mai-image-2.7")).toMatchObject({ maxCount: 1 });

    const upscale = await limits("upscale");

    expect(upscale.get("topaz-precision")).toMatchObject({
      scaleRange: { max: 4, min: 1 },
    });
    expect(upscale.get("crystal")).toMatchObject({
      scaleRange: { max: 200, min: 1 },
    });
    expect(upscale.get("topaz-transparent")).not.toHaveProperty("scaleRange");
    expect(upscale.get("crystal")).not.toHaveProperty("maxCount");
  });

  it("says what a resolution tier means for each Model, and what a dry run asks for", async () => {
    const described = await runMotif([
      "--describe",
      "generate",
      "--format",
      "json",
    ]);

    const sizing = new Map<unknown, Record<string, unknown>>(
      asArray(parseJsonLine(described.stdout).ranking)
        .map(asRecord)
        .map((entry) => [entry.model, asRecord(entry.sizing)])
    );

    expect(sizing.get("sunburst")).toMatchObject({
      defaultResolution: "2K",
      kind: "exact",
      tierSizes: {
        "1K": { height: 1536, width: 1536 },
        "4K": { height: 2880, width: 2880 },
      },
    });
    expect(sizing.get("banana3")).toMatchObject({ kind: "model" });
    expect(sizing.get("banana3")).not.toHaveProperty("tierSizes");

    const exact = await runMotif([
      "a cat",
      "-m",
      "sunburst",
      "-a",
      "3:2",
      "-r",
      "4K",
      "--dry-run",
      "--format",
      "json",
    ]);

    expect(parseJsonLine(exact.stdout).size).toStrictEqual({
      height: 2336,
      width: 3504,
    });

    const own = await runMotif([
      "a cat",
      "-m",
      "banana3",
      "-r",
      "1K",
      "--dry-run",
      "--format",
      "json",
    ]);

    expect(parseJsonLine(own.stdout).size).toBeNull();
  });

  it("advertises the edit-capable model enum for the vary command", async () => {
    const result = await runMotif(["--describe", "--format", "json"]);

    expect(result.code).toBe(0);

    const schema = parseJsonLine(result.stdout);
    const commands = asRecord(schema.commands);

    const varyModel = asRecord(
      asRecord(asRecord(asRecord(commands.vary).input).properties).model
    );

    expect(varyModel.enum).toStrictEqual([
      ...new Set(TASKS.vary.models.map((entry) => entry.model)),
    ]);
  });

  it("advertises series commands in the primary schema", async () => {
    const result = await runMotif(["--describe", "--format", "json"]);

    expect(result.code).toBe(0);

    const schema = parseJsonLine(result.stdout);
    const commands = asRecord(schema.commands);

    const describeCommand = asRecord(
      asRecord(asRecord(asRecord(commands.describe).input).properties).command
    );

    const series = asRecord(commands.series);

    expect(describeCommand.enum).toContain("series");
    expect(series).toMatchObject({
      command: "series",
      supports_dry_run: true,
    });
    expect(series.subcommands).toContain("run");
  });

  it("describes creative direction options as generate enums", async () => {
    const result = await runMotif([
      "--describe",
      "generate",
      "--format",
      "json",
    ]);

    expect(result.code).toBe(0);
    expect(result.stderr).toBe("");

    const generate = parseJsonLine(result.stdout);
    const properties = asRecord(asRecord(generate.input).properties);

    expect(properties.look).toMatchObject({
      enum: CREATIVE_TAXONOMY.look.map((option) => option.id),
      type: "string",
    });
    expect(
      asRecord(asRecord(properties.look).enumDescriptions).architectural
    ).toMatchObject({ clause: clause("look", "architectural") });
    expect(properties.mood).toMatchObject({
      enum: CREATIVE_TAXONOMY.mood.map((option) => option.id),
      type: ["string", "null"],
    });
    expect(
      asRecord(asRecord(properties.mood).enumDescriptions).overcast
    ).not.toHaveProperty("defaultModel");
  });

  it("describes local error metadata without a web dependency", async () => {
    const result = await runMotif(["--describe", "errors", "--format", "json"]);

    expect(result.code).toBe(0);

    const schema = parseJsonLine(result.stdout);
    const errors = asRecord(schema.errors);

    expect(errors.UNKNOWN_MODEL).toMatchObject({
      docUri: "motif://describe/errors#unknown-model",
      status: 400,
      type: "urn:motif:error:unknown-model",
    });
    expect(errors.SERIES_NOT_FOUND).toMatchObject({
      status: 404,
      type: "urn:motif:error:series-not-found",
    });
  });

  it("describes shot and lens on generate and series, not vary, and lists them in --help", async () => {
    const described = await runMotif(["--describe", "--format", "json"]);

    expect(described.code).toBe(0);

    const commands = asRecord(parseJsonLine(described.stdout).commands);

    const genProps = asRecord(
      asRecord(asRecord(commands.generate).input).properties
    );

    const seriesProps = asRecord(
      asRecord(asRecord(commands.series).input).properties
    );

    const varyProps = asRecord(
      asRecord(asRecord(commands.vary).input).properties
    );

    expect(asRecord(genProps.shot).enum).toStrictEqual(
      CREATIVE_TAXONOMY.shot.map((s) => s.id)
    );
    expect(asRecord(genProps.lens).enum).toStrictEqual(
      CREATIVE_TAXONOMY.lens.map((l) => l.id)
    );
    expect(
      asRecord(asRecord(asRecord(genProps.look).enumDescriptions).surface)
        .photographic
    ).toBe(false);
    expect(seriesProps).toHaveProperty("shot");
    expect(seriesProps).toHaveProperty("lens");
    expect(varyProps).not.toHaveProperty("shot");
    expect(varyProps).not.toHaveProperty("lens");
    expect(String(asRecord(varyProps.mood).description)).not.toContain("shot");

    const help = await runMotif(["--help"]);

    expect(help.code).toBe(0);
    expect(help.stdout).toContain("Framing and camera angle (--shot <id>)");
    expect(help.stdout).toContain("Lenses (--lens <id>)");
  });
});
