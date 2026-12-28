import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import { CREATIVE_TAXONOMY } from "@howells/motif-sdk";
import type { CreativeField } from "@howells/motif-sdk";
import { afterEach, describe, expect, it } from "vitest";

import { MODELS } from "../../../packages/motif-sdk/src/models";
import { FAL_TOOL_IDS, FAL_TOOLS } from "../../../packages/motif-sdk/src/tools";
import { generationRecord } from "../src/commands/task-run";
import { TASK_VERBS } from "../src/commands/verbs/task-verbs";
import { historyPrompt } from "../src/utils/config";
import { withoutEndpoints } from "../src/utils/task-model";
import { runMotifIn } from "./cli-env";

const PNG_1X1 = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64"
);

const tempHomes: string[] = [];

/** A fresh HOME holding `in.png`, a 1x1 source image. */
function tempHome(): string {
  const dir = mkdtempSync(join(tmpdir(), "motif-verbs-test-"));
  tempHomes.push(dir);
  writeFileSync(join(dir, "in.png"), PNG_1X1);
  return dir;
}

afterEach(() => {
  while (tempHomes.length > 0) {
    const dir = tempHomes.pop();
    if (dir !== undefined) {
      rmSync(dir, { force: true, recursive: true });
    }
  }
});

function asRecord(value: unknown): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error("expected a JSON object");
  }
  return { ...value };
}

/**
 * The prompt sentence the SDK appends for one creative option id, less its
 * first letter, which the sentence join capitalises.
 */
function clause(field: CreativeField, id: string): string {
  const option = CREATIVE_TAXONOMY[field].find((entry) => entry.id === id);
  if (option === undefined) {
    throw new Error(`no ${field} option ${id}`);
  }
  return option.clause.slice(1);
}

function parseJson(text: string): Record<string, unknown> {
  const value: unknown = JSON.parse(text.trim());
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error(`expected a JSON object: ${text}`);
  }
  return { ...value };
}

const SOURCE = "{source}";

/** A last generation at `in.png`, as history records it. */
function seedHistory(home: string): void {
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

function withSource(args: string[], home: string): string[] {
  return args.map((arg) => (arg === SOURCE ? join(home, "in.png") : arg));
}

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

describe("history references", () => {
  it("records a --like path beside the source", () => {
    const record = generationRecord(
      {
        command: "restyle",
        input: {},
        outputSuffix: "-restyle",
        referencePaths: ["gouache.png", "https://example.com/coat.png"],
        sourceKind: "image",
        task: "restyle",
        verb: "Restyling",
        writesFiles: true,
      },
      { cost: { basis: "projected", usd: 0.04 }, model: "banana3" },
      { aspect: "1:1", path: "room.png", prompt: "", resolution: "1K" },
      { path: "/out/room-restyle.png" }
    );

    expect(record).toMatchObject({
      editedFrom: resolve("room.png"),
      references: [resolve("gouache.png"), "https://example.com/coat.png"],
    });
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

describe("history prompts", () => {
  it("tags a Task run once, replacing an earlier Task's tag", () => {
    expect(historyPrompt("layers", "[layers]")).toBe("[layers]");
    expect(historyPrompt("layers", "[layers] a poster")).toBe(
      "[layers] a poster"
    );
    expect(historyPrompt("upscale", "[cutout] a cat")).toBe("[upscale] a cat");
    expect(historyPrompt("erase", "")).toBe("[erase]");
  });
});

describe("TASK_FAILED messages", () => {
  it("names the Task instead of a fal endpoint", () => {
    expect(
      withoutEndpoints(
        "Cannot access application fal-ai/flux-2-pro",
        "generate"
      )
    ).toBe("Cannot access application generate");
    expect(withoutEndpoints("Rate limited", "upscale")).toBe("Rate limited");
  });

  it("replaces every endpoint a Model or tool routes to", () => {
    const endpoints = [
      ...Object.values(MODELS).map((model) => model.endpoint),
      ...Object.values(FAL_TOOLS).map((tool) => tool.endpoint),
    ];
    for (const endpoint of endpoints) {
      expect(withoutEndpoints(`Cannot access ${endpoint}.`, "task")).toBe(
        "Cannot access task."
      );
    }
  });

  it("keeps MIME types, URLs, paths and and/or", () => {
    const message =
      "Expected image/png and/or video/mp4 at https://fal.ai/models/fal-ai/x or /tmp/a-1/b";
    expect(withoutEndpoints(message, "task")).toBe(message);
  });

  it("keeps relative paths and body keys", () => {
    const message =
      "Could not write out-1/a.png from packages/motif-sdk/src at body/image_urls/0";
    expect(withoutEndpoints(message, "task")).toBe(message);
  });
});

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

function expectNoModelNames(text: string, label: string): void {
  const match = MODEL_PATTERN.exec(text);
  expect(
    match?.[0],
    `${label}: ${match?.input.slice(Math.max(0, match.index - 40), match.index + 40)}`
  ).toBeUndefined();
}

describe("no model names in human output", () => {
  it("keeps them out of --help", async () => {
    const result = await runMotifIn(tempHome(), ["--help"]);
    expect(result.code).toBe(0);
    expectNoModelNames(result.stdout, "--help");
  });

  it.each([...TASK_VERBS.map((definition) => definition.command), "vary"])(
    "keeps them out of %s --help",
    async (command) => {
      const result = await runMotifIn(tempHome(), [command, "--help"]);
      expect(result.code).toBe(0);
      expectNoModelNames(result.stdout, `${command} --help`);
    }
  );

  it.each([
    ["a cat", "-m", "muse-image-2"],
    ["erase", "the car", SOURCE],
    ["upscale", SOURCE],
    ["segment", "the chair", SOURCE],
    ["relight", SOURCE, "--mood", "dawn"],
    ["restyle", SOURCE, "--like", SOURCE],
    ["try-on", SOURCE, "--garment", SOURCE],
    ["mesh", SOURCE, "--objects", "chair"],
  ])("keeps them out of the human dry run of %j", async (...args) => {
    const home = tempHome();
    const result = await runMotifIn(home, [
      ...withSource(args, home),
      "--dry-run",
      "--format",
      "human",
    ]);
    expect(result.code).toBe(0);
    expectNoModelNames(result.stdout, args.join(" "));
  });
});

describe("history field masks", () => {
  it("masks each generation, not the envelope", async () => {
    const home = tempHome();
    seedHistory(home);

    const result = await runMotifIn(home, [
      "--history",
      "--fields",
      "id,prompt",
      "--format",
      "json",
    ]);

    expect(result.stderr).toBe("");
    const payload = parseJson(result.stdout);
    expect(payload.generations).toStrictEqual([
      { id: "gen-one", prompt: "a cat" },
    ]);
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
