import { writeFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { runMotifIn } from "./cli-env";
import {
  asRecord,
  clause,
  parseJson,
  PNG_1X1,
  tempHome,
} from "./task-verbs-fixtures";

describe("relight", () => {
  it("lights to a mood, with the image first and no prompt", async () => {
    const home = tempHome();

    const result = await runMotifIn(home, [
      "relight",
      join(home, "in.png"),
      "--mood",
      "dawn",
      "--dry-run",
      "--format",
      "json",
    ]);

    expect(result.stderr).toBe("");

    const payload = parseJson(result.stdout);

    expect(payload).toMatchObject({
      source: join(home, "in.png"),
      task: "relight",
    });
    expect(String(asRecord(payload.request).prompt)).toContain(
      clause("mood", "dawn")
    );
  });

  it("takes a described light after the image, with a mood alongside", async () => {
    const home = tempHome();

    const result = await runMotifIn(home, [
      "relight",
      join(home, "in.png"),
      "low sun from the left",
      "--mood",
      "dawn",
      "--dry-run",
      "--format",
      "json",
    ]);

    expect(result.stderr).toBe("");

    const prompt = String(asRecord(parseJson(result.stdout).request).prompt);

    expect(prompt).toContain("ow sun from the left");
    expect(prompt).toContain(clause("mood", "dawn"));
  });

  it("refuses an unknown mood and a missing light", async () => {
    const home = tempHome();

    const unknown = await runMotifIn(home, [
      "relight",
      join(home, "in.png"),
      "--mood",
      "noon",
      "--dry-run",
      "--format",
      "json",
    ]);

    expect(unknown.code).toBe(2);
    expect(parseJson(unknown.stderr).code).toBe("INVALID_OPTION");

    const bare = await runMotifIn(home, [
      "relight",
      join(home, "in.png"),
      "--dry-run",
      "--format",
      "json",
    ]);

    expect(bare.code).toBe(2);
    expect(String(parseJson(bare.stderr).message)).toContain("--mood");
  });
});

describe("restyle", () => {
  it("sends the source first and one --like reference second", async () => {
    const home = tempHome();
    writeFileSync(join(home, "gouache.png"), PNG_1X1);

    const result = await runMotifIn(home, [
      "restyle",
      join(home, "in.png"),
      "--like",
      join(home, "gouache.png"),
      "--dry-run",
      "--format",
      "json",
    ]);

    expect(result.stderr).toBe("");

    const payload = parseJson(result.stdout);

    expect(payload).toMatchObject({
      source: join(home, "in.png"),
      task: "restyle",
    });

    const request = asRecord(payload.request);

    expect(request.image_urls).toHaveLength(2);
    expect(request.prompt).toContain("in the style of the second image");
  });

  it("refuses a restyle without --like", async () => {
    const home = tempHome();

    const result = await runMotifIn(home, [
      "restyle",
      join(home, "in.png"),
      "--dry-run",
      "--format",
      "json",
    ]);

    expect(result.code).toBe(2);
    expect(String(parseJson(result.stderr).message)).toContain("--like");
  });
});

describe("layers", () => {
  it("keeps every layer in a directory beside the source without -o", async () => {
    const home = tempHome();

    const result = await runMotifIn(home, [
      "layers",
      join(home, "in.png"),
      "--dry-run",
      "--format",
      "json",
    ]);

    expect(result.code, result.stderr).toBe(0);
    expect(String(parseJson(result.stdout).output)).toMatch(/\/in-layers$/);
  });

  it("sends each --layer in order to a Model that takes them", async () => {
    const home = tempHome();

    const result = await runMotifIn(home, [
      "layers",
      join(home, "in.png"),
      "--layer",
      "the wall",
      "--layer",
      "the plinth",
      "--layer",
      "the pot",
      "--dry-run",
      "--format",
      "json",
    ]);

    expect(result.code, result.stderr).toBe(0);

    const payload = parseJson(result.stdout);

    expect(payload.model).toBe("banana3-layers");
    expect(asRecord(payload.request).layers).toStrictEqual([
      "the wall",
      "the plinth",
      "the pot",
    ]);
  });

  it("refuses too few --layer flags before any call", async () => {
    const home = tempHome();

    const result = await runMotifIn(home, [
      "layers",
      join(home, "in.png"),
      "--layer",
      "the wall",
      "--dry-run",
      "--format",
      "json",
    ]);

    expect(result.code).not.toBe(0);
    expect(`${result.stdout}${result.stderr}`).toContain(
      "3 to 6 descriptions, the background first"
    );
  });
});

describe("try-on", () => {
  it("sends the person and one --garment reference", async () => {
    const home = tempHome();
    writeFileSync(join(home, "coat.png"), PNG_1X1);

    const result = await runMotifIn(home, [
      "try-on",
      join(home, "in.png"),
      "--garment",
      join(home, "coat.png"),
      "--dry-run",
      "--format",
      "json",
    ]);

    expect(result.stderr).toBe("");

    const payload = parseJson(result.stdout);

    expect(payload).toMatchObject({
      source: join(home, "in.png"),
      task: "try-on",
    });

    const request = asRecord(payload.request);

    expect(request.person_image_url).toBeTypeOf("string");
    expect(request.product_image_url).toBeTypeOf("string");
  });

  it("refuses a try-on without --garment", async () => {
    const home = tempHome();

    const result = await runMotifIn(home, [
      "try-on",
      join(home, "in.png"),
      "--dry-run",
      "--format",
      "json",
    ]);

    expect(result.code).toBe(2);
    expect(String(parseJson(result.stderr).message)).toContain("--garment");
  });
});
