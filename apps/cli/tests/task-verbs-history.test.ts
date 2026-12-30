import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { generationRecord } from "../src/commands/task-run";
import { historyPrompt } from "../src/utils/config";
import { runMotifIn } from "./cli-env";
import { parseJson, seedHistory, tempHome } from "./task-verbs-fixtures";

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
