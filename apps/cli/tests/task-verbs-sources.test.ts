import { join } from "node:path";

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

describe("Task verbs: sources and output names", () => {
  it("runs plain tile from its prompt, never the last generation", async () => {
    const home = tempHome();
    seedHistory(home);

    const result = await runMotifIn(home, [
      "tile",
      "brick wall",
      "--dry-run",
      "--format",
      "json",
    ]);

    expect(result.stderr).toBe("");

    const payload = parseJson(result.stdout);

    expect(payload.source).toBeNull();
    expect(payload.request).toMatchObject({ prompt: "brick wall" });
    expect(payload.request).not.toHaveProperty("image_url");
  });

  it("reads a lone existing image argument to tile as the source", async () => {
    const home = tempHome();

    const result = await runMotifIn(home, [
      "tile",
      join(home, "in.png"),
      "--dry-run",
      "--format",
      "json",
    ]);

    // Whether the Model also needs a prompt is the SDK's call; the path
    // must never arrive as the prompt.
    const text = result.stdout === "" ? result.stderr : result.stdout;
    const payload = parseJson(text);

    if (result.code === 0) {
      expect(payload.source).toBe(join(home, "in.png"));
    }

    expect(JSON.stringify(payload.request ?? {})).not.toContain("in.png");
  });

  it.each([
    [["layers", "--text", SOURCE], "in-layers-text.png"],
    [["erase", "--text", SOURCE], "in-erase-text.png"],
    [["animate", "slow pan", SOURCE], "in-animate.mp4"],
    [["mesh", SOURCE], "in-mesh.glb"],
    [["animate", "slow pan", SOURCE, "-o", "clip.png"], "clip.mp4"],
  ])("names the dry-run output of %j", async (args, name) => {
    const home = tempHome();

    const result = await runMotifIn(home, [
      ...withSource(args, home),
      "--dry-run",
      "--format",
      "json",
    ]);

    expect(result.stderr).toBe("");
    expect(String(parseJson(result.stdout).output).endsWith(`/${name}`)).toBe(
      true
    );
  });

  it("asks for PNG by default, and names the dry-run output .png", async () => {
    const home = tempHome();

    const result = await runMotifIn(home, [
      "restyle",
      join(home, "in.png"),
      "--like",
      join(home, "in.png"),
      "--dry-run",
      "--format",
      "json",
    ]);

    const payload = parseJson(result.stdout);

    expect(asRecord(payload.request).output_format).toBe("png");
    expect(String(payload.output).endsWith("-restyle.png")).toBe(true);
  });

  it("takes the format an -o extension names, and refuses one the Model cannot make", async () => {
    const home = tempHome();

    const asked = await runMotifIn(home, [
      "tile",
      "oak",
      "-o",
      "oak.jpg",
      "--dry-run",
      "--format",
      "json",
    ]);

    expect(asRecord(parseJson(asked.stdout).request).output_format).toBe(
      "jpeg"
    );

    const refused = await runMotifIn(home, [
      "erase",
      "the car",
      join(home, "in.png"),
      "-m",
      "object-removal",
      "-o",
      "out.jpg",
      "--dry-run",
      "--format",
      "json",
    ]);

    expect(refused.code).toBe(2);
    expect(parseJson(refused.stderr).code).toBe("INVALID_OPTION");
  });

  it("reports no output for a Task that writes no file", async () => {
    const home = tempHome();

    const result = await runMotifIn(home, [
      "ask",
      "what is it?",
      join(home, "in.png"),
      "--dry-run",
      "--format",
      "json",
    ]);

    expect(parseJson(result.stdout).output).toBeNull();
  });

  it("takes --tier on series run", async () => {
    const home = tempHome();

    const result = await runMotifIn(home, [
      "series",
      "run",
      "brick houses",
      "--count",
      "2",
      "--tier",
      "quality",
      "--dry-run",
      "--format",
      "json",
    ]);

    expect(result.stderr).toBe("");
    expect(parseJson(result.stdout).tier).toBe("quality");
  });
});

describe("URL positionals and per-model count limits", () => {
  it("accepts an HTTPS URL as the first positional source on prompt-first verbs", async () => {
    const home = tempHome();

    const result = await runMotifIn(home, [
      "relight",
      "https://example.com/photo.jpg",
      "low sun",
      "--dry-run",
      "--format",
      "json",
    ]);

    expect(result.code).toBe(0);
    expect(result.stderr).toBe("");

    const payload = parseJson(result.stdout);

    expect(payload).toMatchObject({
      source: "https://example.com/photo.jpg",
      task: "relight",
    });
  });

  it("lets models with maxCount > 4 accept -n above 4 via SDK validation", async () => {
    const home = tempHome();

    const result = await runMotifIn(home, [
      "a ceramic vase",
      "--model",
      "sunburst",
      "-n",
      "6",
      "--dry-run",
      "--format",
      "json",
    ]);

    expect(result.code).toBe(0);
    expect(result.stderr).toBe("");
    expect(asRecord(parseJson(result.stdout).request).num_images).toBe(6);
  });
});
