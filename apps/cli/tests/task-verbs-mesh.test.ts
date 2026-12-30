import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { runMotifIn } from "./cli-env";
import {
  asRecord,
  expectNoModelNames,
  parseJson,
  tempHome,
} from "./task-verbs-fixtures";

describe("mesh", () => {
  it("asks for a rig, whatever the tier", async () => {
    const home = tempHome();

    const result = await runMotifIn(home, [
      "mesh",
      join(home, "in.png"),
      "--rig",
      "--tier",
      "fast",
      "--dry-run",
      "--format",
      "json",
    ]);

    expect(result.stderr).toBe("");
    expect(asRecord(parseJson(result.stdout).request)).toMatchObject({
      enable_rigging: true,
    });
  });

  it("writes to a -o path ending in .glb", async () => {
    const home = tempHome();

    const result = await runMotifIn(home, [
      "mesh",
      join(home, "in.png"),
      "-o",
      "chair.glb",
      "--dry-run",
      "--format",
      "json",
    ]);

    expect(result.stderr).toBe("");
    expect(String(parseJson(result.stdout).output)).toMatch(/\/chair\.glb$/);
  });

  it.each([
    [["-m", "trellis-2"], "-m"],
    [["--body"], "mode"],
  ])(
    "refuses --rig with %j, naming the flag and no Model",
    async (extra, named) => {
      const home = tempHome();

      const result = await runMotifIn(home, [
        "mesh",
        join(home, "in.png"),
        "--rig",
        ...extra,
        "--dry-run",
        "--format",
        "human",
      ]);

      expect(result.code).toBe(2);
      expect(result.stderr).toContain("NO_MODEL_AVAILABLE");
      expect(result.stderr).toContain("--rig");
      expect(result.stderr).toContain(named);

      expectNoModelNames(result.stderr, `mesh --rig ${extra.join(" ")}`);
    }
  );
});

describe("mesh --objects", () => {
  it("sends the one named object as the prompt", async () => {
    const home = tempHome();

    const result = await runMotifIn(home, [
      "mesh",
      join(home, "in.png"),
      "--objects",
      "chair",
      "--dry-run",
      "--format",
      "json",
    ]);

    expect(result.stderr).toBe("");
    expect(asRecord(parseJson(result.stdout).request)).toMatchObject({
      prompt: "chair",
    });
  });

  it("asks for the object when none is named", async () => {
    const home = tempHome();

    const result = await runMotifIn(home, [
      "mesh",
      join(home, "in.png"),
      "--objects",
      "--dry-run",
      "--format",
      "json",
    ]);

    expect(result.code).toBe(2);
    expect(String(parseJson(result.stderr).message)).toContain("--objects");
  });
});
