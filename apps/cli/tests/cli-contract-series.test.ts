import { CREATIVE_TAXONOMY } from "@howells/motif-sdk";
import { afterEach, describe, expect, it } from "vitest";

import {
  cap,
  clause,
  tempHome,
  runMotif,
  parseJsonLine,
  asRecord,
  asArray,
  cleanupTempHomes,
} from "./cli-contract-fixtures";

describe("CLI contract", () => {
  afterEach(cleanupTempHomes);

  it("dry-runs a themed series run without FAL_KEY", async () => {
    const result = await runMotif([
      "series",
      "run",
      "brutalist architecture",
      "--count",
      "6",
      "--dry-run",
      "--format",
      "json",
      "--model",
      "banana3",
    ]);

    expect(result.code).toBe(0);
    expect(result.stderr).toBe("");

    const payload = parseJsonLine(result.stdout);

    expect(payload).toMatchObject({
      command: "series-run",
      count: 6,
      dryRun: true,
      model: "banana3",
      theme: "brutalist architecture",
      valid: true,
    });
    expect(payload).toHaveProperty("estimatedCost");
    expect(payload.scenes).toHaveLength(6);
    expect(result.stdout).not.toContain("[FILTERED]");
  });

  it("applies creative direction to series run dry-run scene prompts", async () => {
    const result = await runMotif([
      "series",
      "run",
      "luxury watch campaign",
      "--count",
      "2",
      "--dry-run",
      "--format",
      "json",
      "--model",
      "banana3",
      "--style",
      "quiet brand language",
      "--look",
      "still-life",
      "--mood",
      "raking",
    ]);

    expect(result.code).toBe(0);
    expect(result.stderr).toBe("");

    const stillLife = CREATIVE_TAXONOMY.look.find(
      (option) => option.id === "still-life"
    );

    const enrichment = `${clause("look", "still-life")}. ${cap(clause("mood", "raking"))}. ${stillLife?.exclusions}.`;
    const payload = parseJsonLine(result.stdout);

    expect(payload).toMatchObject({
      command: "series-run",
      creative: {
        clauses: [
          clause("look", "still-life"),
          clause("mood", "raking"),
          stillLife?.exclusions,
        ],
        selected: {
          look: "still-life",
          mood: "raking",
        },
      },
      // Series never applies look defaults: the explicit model stands.
      model: "banana3",
    });

    const firstScene = asRecord(asArray(payload.scenes)[0]);

    expect(firstScene.enrichedScenePrompt).toBe(
      `${String(firstScene.baseScenePrompt)}. ${enrichment}`
    );
    expect(String(firstScene.prompt)).toContain(enrichment);
  });

  it("applies creative direction to series gen dry-run prompts", async () => {
    const home = tempHome();

    const created = await runMotif(
      [
        "series",
        "create",
        "Studio Campaign",
        "--style",
        "editorial product language",
        "--format",
        "json",
      ],
      "",
      home
    );

    expect(created.code).toBe(0);

    const series = parseJsonLine(created.stdout);

    const result = await runMotif(
      [
        "series",
        "gen",
        String(series.slug),
        "hero watch on steel table",
        "--dry-run",
        "--format",
        "json",
        "--look",
        "interior",
        "--mood",
        "window",
      ],
      "",
      home
    );

    expect(result.code).toBe(0);
    expect(result.stderr).toBe("");

    const payload = parseJsonLine(result.stdout);

    const interior = CREATIVE_TAXONOMY.look.find(
      (option) => option.id === "interior"
    );

    expect(payload).toMatchObject({
      command: "series-generate",
      creative: {
        clauses: [
          clause("look", "interior"),
          interior?.defaultShot,
          interior?.defaultLens,
          clause("mood", "window"),
          interior?.exclusions,
        ],
        selected: {
          look: "interior",
          mood: "window",
        },
      },
      // A Series has no model of its own, so the look's banana3 runs.
      model: "banana3",
      scenePrompt: "hero watch on steel table",
    });
    expect(payload.prompt).toBe(
      `Editorial product language. Hero watch on steel table. ${clause("look", "interior")}. ${cap(interior?.defaultShot ?? "")}. ${cap(interior?.defaultLens ?? "")}. ${cap(clause("mood", "window"))}. ${interior?.exclusions}.`
    );

    const withCamera = await runMotif(
      [
        "series",
        "gen",
        String(series.slug),
        "hero watch on steel table",
        "--dry-run",
        "--format",
        "json",
        "--look",
        "interior",
        "--shot",
        "overhead",
        "--lens",
        "85mm",
      ],
      "",
      home
    );

    expect(withCamera.code).toBe(0);

    const cameraPayload = parseJsonLine(withCamera.stdout);

    expect(cameraPayload).toMatchObject({
      creative: {
        selected: { lens: "85mm", look: "interior", shot: "overhead" },
      },
    });
    expect(String(cameraPayload.prompt)).not.toContain("eye level");
    expect(String(cameraPayload.prompt)).not.toContain("35mm");
    expect(String(cameraPayload.prompt)).toContain("Overhead");
    expect(String(cameraPayload.prompt)).toContain("85mm");
  });

  it("pins a look and mood on a series and applies them to series gen", async () => {
    const home = tempHome();

    const created = await runMotif(
      [
        "series",
        "create",
        "Kitchen Stories",
        "--style",
        "warm family kitchens",
        "--look",
        "interior",
        "--mood",
        "overcast",
        "--format",
        "json",
      ],
      "",
      home
    );

    expect(created.code).toBe(0);

    const series = parseJsonLine(created.stdout);
    // No -a, so the look's 3:2 becomes the series default.

    expect(series).toMatchObject({
      command: "series-create",
      defaultAspect: "3:2",
      look: "interior",
      mood: "overcast",
    });
    expect(series).not.toHaveProperty("model");

    const slug = String(series.slug);

    const shown = await runMotif(
      ["series", "show", slug, "--format", "json"],
      "",
      home
    );

    expect(parseJsonLine(shown.stdout)).toMatchObject({
      look: "interior",
      mood: "overcast",
    });

    const listed = await runMotif(
      ["series", "list", "--format", "json"],
      "",
      home
    );

    expect(asArray(parseJsonLine(listed.stdout).series)[0]).toMatchObject({
      look: "interior",
      mood: "overcast",
    });

    const pinned = await runMotif(
      [
        "series",
        "gen",
        slug,
        "a green kitchen",
        "--dry-run",
        "--format",
        "json",
      ],
      "",
      home
    );

    expect(pinned.code).toBe(0);
    expect(pinned.stderr).toBe("");

    const payload = parseJsonLine(pinned.stdout);

    expect(payload).toMatchObject({
      aspect: "3:2",
      command: "series-generate",
      creative: { selected: { look: "interior", mood: "overcast" } },
      model: "banana3",
      stylePrompt: "warm family kitchens",
    });

    const interior = CREATIVE_TAXONOMY.look.find(
      (option) => option.id === "interior"
    );

    expect(payload.prompt).toBe(
      `Warm family kitchens. A green kitchen. ${clause("look", "interior")}. ${cap(interior?.defaultShot ?? "")}. ${cap(interior?.defaultLens ?? "")}. ${cap(clause("mood", "overcast"))}. ${interior?.exclusions}.`
    );

    const overridden = await runMotif(
      [
        "series",
        "gen",
        slug,
        "a green kitchen",
        "--mood",
        "lamplit",
        "--dry-run",
        "--format",
        "json",
      ],
      "",
      home
    );

    expect(overridden.code).toBe(0);
    expect(parseJsonLine(overridden.stdout)).toMatchObject({
      creative: { selected: { look: "interior", mood: "lamplit" } },
    });

    const flatNoMood = await runMotif(
      [
        "series",
        "gen",
        slug,
        "an oak plank",
        "--look",
        "surface",
        "--no-mood",
        "--dry-run",
        "--format",
        "json",
      ],
      "",
      home
    );

    expect(flatNoMood.code).toBe(0);
    expect(parseJsonLine(flatNoMood.stdout)).toMatchObject({
      creative: { selected: { look: "surface" } },
    });

    const run = await runMotif(
      [
        "series",
        "run",
        "family kitchens",
        "--series",
        slug,
        "--count",
        "1",
        "--dry-run",
        "--format",
        "json",
      ],
      "",
      home
    );

    expect(run.code).toBe(0);
    expect(parseJsonLine(run.stdout)).toMatchObject({
      creative: { selected: { look: "interior", mood: "overcast" } },
      model: "banana3",
    });
  });

  it("keeps an explicit aspect when a series pins a look", async () => {
    const result = await runMotif([
      "series",
      "create",
      "Site Visits",
      "--look",
      "architectural",
      "-a",
      "1:1",
      "--format",
      "json",
    ]);

    expect(result.code).toBe(0);
    expect(parseJsonLine(result.stdout)).toMatchObject({
      defaultAspect: "1:1",
      look: "architectural",
      mood: null,
    });
  });

  it("refuses to create a series that pins a mood on a flat look", async () => {
    const result = await runMotif([
      "series",
      "create",
      "Veneers",
      "--look",
      "surface",
      "--mood",
      "lamplit",
      "--format",
      "json",
    ]);

    expect(result.code).toBe(2);
    expect(parseJsonLine(result.stderr)).toMatchObject({
      code: "INVALID_OPTION",
      details: {
        field: "look",
        incompatibleFields: ["mood"],
        value: "surface",
      },
    });
  });

  it("does not read a series command from stdin", async () => {
    const result = await runMotif(
      ["series", "list", "--format", "json"],
      JSON.stringify({ command: "series-run", dryRun: true, theme: "towers" })
    );

    expect(result.code).toBe(0);
    expect(parseJsonLine(result.stdout)).toMatchObject({
      command: "series-list",
    });
  });

  it("plans a themed series run from arguments", async () => {
    const result = await runMotif([
      "series",
      "run",
      "modular exhibition booths",
      "--count",
      "3",
      "--dry-run",
      "--format",
      "json",
    ]);

    expect(result.code).toBe(0);
    expect(result.stderr).toBe("");

    const payload = parseJsonLine(result.stdout);

    expect(payload).toMatchObject({
      command: "series-run",
      count: 3,
      dryRun: true,
      theme: "modular exhibition booths",
      valid: true,
    });
    expect(payload.scenes).toHaveLength(3);
  });

  it("applies --shot and --lens in series run dry runs", async () => {
    const result = await runMotif([
      "series",
      "run",
      "pottery studio",
      "--count",
      "2",
      "--shot",
      "wide",
      "--lens",
      "35mm",
      "--dry-run",
      "--format",
      "json",
    ]);

    expect(result.code).toBe(0);
    expect(parseJsonLine(result.stdout)).toMatchObject({
      creative: { selected: { lens: "35mm", shot: "wide" } },
      valid: true,
    });
  });
});
