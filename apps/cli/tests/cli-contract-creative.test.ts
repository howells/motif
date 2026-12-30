import { CREATIVE_TAXONOMY } from "@howells/motif-sdk";
import { afterEach, describe, expect, it } from "vitest";

import {
  cap,
  clause,
  runMotif,
  parseJsonLine,
  asRecord,
  cleanupTempHomes,
} from "./cli-contract-fixtures";

describe("CLI contract", () => {
  afterEach(cleanupTempHomes);

  it("allows dry-run generation without FAL_KEY", async () => {
    const result = await runMotif([
      "a cat on a windowsill",
      "--dry-run",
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
      model: "banana3",
      prompt: "a cat on a windowsill",
      valid: true,
    });
    expect(dryRun).toHaveProperty("cost");
  });

  it("emits creative metadata and a sentence-joined prompt during dry-run generation", async () => {
    const result = await runMotif([
      "a green kitchen",
      "--dry-run",
      "--format",
      "json",
      "--look",
      "interior",
      "--mood",
      "overcast",
    ]);

    expect(result.code).toBe(0);
    expect(result.stderr).toBe("");

    const interior = CREATIVE_TAXONOMY.look.find(
      (option) => option.id === "interior"
    );

    const expectedPrompt = `A green kitchen. ${clause("look", "interior")}. ${cap(interior?.defaultShot ?? "")}. ${cap(interior?.defaultLens ?? "")}. ${cap(clause("mood", "overcast"))}. ${interior?.exclusions}.`;
    const dryRun = parseJsonLine(result.stdout);

    expect(dryRun).toMatchObject({
      aspect: "3:2",
      basePrompt: "a green kitchen",
      command: "generate",
      creative: {
        clauses: [
          clause("look", "interior"),
          interior?.defaultShot,
          interior?.defaultLens,
          clause("mood", "overcast"),
          interior?.exclusions,
        ],
        selected: {
          look: "interior",
          mood: "overcast",
        },
      },
      dryRun: true,
      model: "banana3",
      prompt: expectedPrompt,
      valid: true,
    });
    expect(asRecord(dryRun.request).prompt).toBe(expectedPrompt);
  });

  it("applies --shot and --lens on generate dry runs and via stdin JSON", async () => {
    const cliResult = await runMotif([
      "a potter at the wheel",
      "--shot",
      "wide",
      "--lens",
      "35mm",
      "--dry-run",
      "--format",
      "json",
    ]);

    expect(cliResult.code).toBe(0);

    const cliPayload = parseJsonLine(cliResult.stdout);

    expect(cliPayload).toMatchObject({
      creative: { selected: { lens: "35mm", shot: "wide" } },
      valid: true,
    });
    expect(String(cliPayload.prompt)).toContain("Wide shot");
    expect(String(cliPayload.prompt)).toContain("35mm");

    const stdinResult = await runMotif(
      ["--dry-run", "--format", "json"],
      JSON.stringify({
        command: "generate",
        creative: { lens: "85mm", shot: "overhead" },
        prompt: "a potter at the wheel",
      })
    );

    expect(stdinResult.code).toBe(0);
    expect(parseJsonLine(stdinResult.stdout)).toMatchObject({
      creative: { selected: { lens: "85mm", shot: "overhead" } },
      valid: true,
    });
  });

  it("applies the look's default model and aspect when none is given", async () => {
    const result = await runMotif([
      "a brick chapel on a hillside",
      "--look",
      "architectural",
      "--dry-run",
      "--format",
      "json",
    ]);

    expect(result.code).toBe(0);
    expect(result.stderr).toBe("");
    expect(parseJsonLine(result.stdout)).toMatchObject({
      aspect: "4:5",
      model: "banana3",
    });
  });

  it("lets explicit model and aspect flags beat the look's defaults", async () => {
    const result = await runMotif([
      "a lamp",
      "--look",
      "object",
      "-m",
      "sunburst",
      "-a",
      "16:9",
      "--dry-run",
      "--format",
      "json",
    ]);

    expect(result.code).toBe(0);

    const objectLook = CREATIVE_TAXONOMY.look.find(
      (option) => option.id === "object"
    );

    expect(parseJsonLine(result.stdout)).toMatchObject({
      aspect: "16:9",
      model: "sunburst",
      prompt: `A lamp. ${clause("look", "object")}. ${objectLook?.exclusions}.`,
    });
  });

  it("lets a preset flag beat the look's default aspect", async () => {
    const result = await runMotif([
      "a lamp",
      "--look",
      "architectural",
      "--og",
      "--dry-run",
      "--format",
      "json",
    ]);

    expect(result.code).toBe(0);
    expect(parseJsonLine(result.stdout)).toMatchObject({
      aspect: "16:9",
      model: "banana3",
    });
  });

  it("accepts creative direction through stdin JSON dry-run payloads", async () => {
    const result = await runMotif(
      ["--format", "json"],
      JSON.stringify({
        command: "generate",
        creative: {
          look: "portrait",
          mood: "dawn",
        },
        dryRun: true,
        prompt: "an abstract study",
      })
    );

    expect(result.code).toBe(0);
    expect(result.stderr).toBe("");

    const dryRun = parseJsonLine(result.stdout);

    const portrait = CREATIVE_TAXONOMY.look.find(
      (option) => option.id === "portrait"
    );

    expect(dryRun).toMatchObject({
      aspect: "1:1",
      basePrompt: "an abstract study",
      creative: {
        selected: {
          look: "portrait",
          mood: "dawn",
        },
      },
      model: "muse-image-2",
      prompt: `An abstract study. ${clause("look", "portrait")}. ${cap(portrait?.defaultShot ?? "")}. ${cap(clause("mood", "dawn"))}. ${portrait?.exclusions}.`,
    });
  });

  it("lets stdin model and aspect beat the look's defaults", async () => {
    const result = await runMotif(
      ["--format", "json"],
      JSON.stringify({
        aspect: "1:1",
        command: "generate",
        creative: { look: "abstract" },
        dryRun: true,
        model: "sunburst",
        prompt: "two confident gestures in oatmeal and charcoal",
      })
    );

    expect(result.code).toBe(0);
    expect(parseJsonLine(result.stdout)).toMatchObject({
      aspect: "1:1",
      model: "sunburst",
    });
  });

  it("lets creative CLI flags override matching stdin JSON fields", async () => {
    const result = await runMotif(
      ["--format", "json", "--mood", "lamplit"],
      JSON.stringify({
        command: "generate",
        creative: {
          look: "editorial",
          mood: "missing",
        },
        dryRun: true,
        model: "banana3",
        prompt: "a reading corner",
      })
    );

    expect(result.code).toBe(0);
    expect(result.stderr).toBe("");

    const dryRun = parseJsonLine(result.stdout);

    expect(dryRun).toMatchObject({
      creative: {
        selected: {
          look: "editorial",
          mood: "lamplit",
        },
      },
    });
  });

  it("emits field-specific details for an unknown look id", async () => {
    const result = await runMotif([
      "studio portrait",
      "--dry-run",
      "--format",
      "json",
      "--look",
      "cinematic",
    ]);

    expect(result.code).toBe(2);

    const error = parseJsonLine(result.stderr);

    expect(error).toMatchObject({
      code: "INVALID_OPTION",
      details: {
        availableIds: CREATIVE_TAXONOMY.look.map((option) => option.id),
        field: "look",
        value: "cinematic",
      },
      error: true,
    });
  });

  it("refuses a mood, shot or lens on a flat look with a structured look error", async () => {
    const photographicLooks = CREATIVE_TAXONOMY.look
      .filter((look) => look.photographic)
      .map((look) => look.id);

    const moodResult = await runMotif([
      "oak veneer",
      "--look",
      "surface",
      "--mood",
      "lamplit",
      "--dry-run",
      "--format",
      "json",
    ]);

    expect(moodResult.code).toBe(2);

    const moodError = parseJsonLine(moodResult.stderr);

    expect(moodError).toMatchObject({
      code: "INVALID_OPTION",
      details: {
        availableIds: photographicLooks,
        field: "look",
        incompatibleFields: ["mood"],
        value: "surface",
      },
      error: true,
    });
    expect(String(moodError.message)).toContain("surface");

    const multiResult = await runMotif([
      "oak veneer",
      "--look",
      "surface",
      "--shot",
      "wide",
      "--mood",
      "lamplit",
      "--dry-run",
      "--format",
      "json",
    ]);

    expect(multiResult.code).toBe(2);
    expect(parseJsonLine(multiResult.stderr)).toMatchObject({
      code: "INVALID_OPTION",
      details: {
        availableIds: photographicLooks,
        field: "look",
        incompatibleFields: ["shot", "mood"],
        value: "surface",
      },
      error: true,
    });

    const lensResult = await runMotif([
      "a ceramic jug",
      "--look",
      "illustration",
      "--lens",
      "85mm",
      "--dry-run",
      "--format",
      "json",
    ]);

    expect(lensResult.code).toBe(2);
    expect(parseJsonLine(lensResult.stderr)).toMatchObject({
      code: "INVALID_OPTION",
      details: {
        availableIds: photographicLooks,
        field: "look",
        incompatibleFields: ["lens"],
        value: "illustration",
      },
      error: true,
    });
  });

  it("accepts a mood on a look that takes one", async () => {
    const result = await runMotif([
      "a reading chair",
      "--look",
      "editorial",
      "--mood",
      "lamplit",
      "--dry-run",
      "--format",
      "json",
    ]);

    expect(result.code).toBe(0);
    expect(parseJsonLine(result.stdout)).toMatchObject({
      creative: { selected: { look: "editorial", mood: "lamplit" } },
      model: "banana3",
    });
  });

  it("drops a stdin mood with --no-mood", async () => {
    const result = await runMotif(
      ["--format", "json", "--no-mood"],
      JSON.stringify({
        command: "generate",
        creative: { look: "surface", mood: "dawn" },
        dryRun: true,
        prompt: "an oak plank",
      })
    );

    expect(result.code).toBe(0);
    expect(parseJsonLine(result.stdout)).toMatchObject({
      creative: { selected: { look: "surface" } },
    });
  });
});
