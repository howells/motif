import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { runMotifIn } from "./cli-env";
import { parseJson, SOURCE, tempHome, withSource } from "./task-verbs-fixtures";

/** One dry run per verb, plain, and one per verb that has modes. */
const DRY_RUNS: { args: string[]; mode?: string }[] = [
  { args: ["generate", "a cat"] },
  { args: ["vary", SOURCE] },
  { args: ["animate", "slow pan", SOURCE] },
  { args: ["ask", "what is it?", SOURCE] },
  { args: ["ask", "--caption", SOURCE], mode: "caption" },
  { args: ["cutout", SOURCE] },
  { args: ["erase", "the car", SOURCE] },
  { args: ["erase", "--text", SOURCE], mode: "text" },
  { args: ["layers", SOURCE] },
  { args: ["layers", "--text", SOURCE], mode: "text" },
  { args: ["map", SOURCE] },
  { args: ["map", "--normals", SOURCE], mode: "normals" },
  { args: ["material", SOURCE] },
  { args: ["material", "--extract", "the rug", SOURCE], mode: "extract" },
  { args: ["mesh", SOURCE] },
  { args: ["mesh", SOURCE, "--objects", "chair"], mode: "objects" },
  { args: ["mesh", "--body", SOURCE], mode: "body" },
  { args: ["mesh", SOURCE, "--rig"] },
  { args: ["reframe", "--og", SOURCE] },
  { args: ["reframe", "--margin", "64", SOURCE], mode: "margin" },
  { args: ["relight", "warm dusk light", SOURCE] },
  { args: ["relight", "--even", SOURCE], mode: "even" },
  { args: ["restore", SOURCE] },
  { args: ["restyle", SOURCE, "--like", SOURCE] },
  { args: ["restore", "--noise", SOURCE], mode: "noise" },
  { args: ["restore", "--dark", SOURCE], mode: "dark" },
  { args: ["segment", "the chair", SOURCE] },
  { args: ["segment", "--auto", SOURCE], mode: "auto" },
  { args: ["tile", "oak planks", SOURCE] },
  { args: ["tile", "--upscale", SOURCE], mode: "upscale" },
  { args: ["try-on", SOURCE, "--garment", SOURCE] },
  { args: ["upscale", SOURCE] },
  { args: ["upscale", "--creative", SOURCE], mode: "creative" },
  { args: ["vectorize", SOURCE] },
];

describe("Task verbs: dry runs", () => {
  it.each(DRY_RUNS)("prices $args", async ({ args, mode }) => {
    const home = tempHome();

    const result = await runMotifIn(home, [
      ...withSource(args, home),
      "--dry-run",
      "--format",
      "json",
    ]);

    expect(result.stderr).toBe("");
    expect(result.code).toBe(0);

    const payload = parseJson(result.stdout);

    expect(payload).toMatchObject({ dryRun: true, task: args[0] });
    expect(payload.model).toBeTypeOf("string");
    expect(payload.tier).toBeTypeOf("string");
    expect(payload).toHaveProperty("cost");
    expect(payload.request).toBeTypeOf("object");

    if (mode !== undefined) {
      expect(payload.mode).toBe(mode);
    }
  });

  it("refuses two modes at once", async () => {
    const home = tempHome();

    const result = await runMotifIn(home, [
      "restore",
      "--noise",
      "--tone",
      join(home, "in.png"),
      "--dry-run",
      "--format",
      "json",
    ]);

    expect(result.code).toBe(2);
    expect(parseJson(result.stderr).code).toBe("INVALID_OPTION");
  });

  it("refuses --param without -m", async () => {
    const home = tempHome();

    const result = await runMotifIn(home, [
      "upscale",
      join(home, "in.png"),
      "--param",
      "upscale_factor=4",
      "--dry-run",
      "--format",
      "json",
    ]);

    expect(result.code).toBe(2);
    expect(parseJson(result.stderr).code).toBe("INVALID_OPTION");
  });

  it("sends --param with -m in the request", async () => {
    const home = tempHome();

    const result = await runMotifIn(home, [
      "upscale",
      join(home, "in.png"),
      "-m",
      "clarity",
      "--param",
      "creativity=0.5",
      "--dry-run",
      "--format",
      "json",
    ]);

    expect(result.stderr).toBe("");

    const payload = parseJson(result.stdout);

    expect(payload).toMatchObject({ chosenBy: "model", model: "clarity" });
    expect(payload.request).toMatchObject({ creativity: 0.5 });
  });
});
