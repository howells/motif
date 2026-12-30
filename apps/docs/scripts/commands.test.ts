import { readFileSync } from "node:fs";

import { TASK_IDS, TASKS } from "@howells/motif-sdk";
import { describe, expect, it } from "vitest";

import { GROUPS } from "./commands";
import { dryRun, tokenise } from "./dry-run";
import { modelTable } from "./model-table";

const COMMANDS = GROUPS.flatMap((group) => group.commands);

describe("command headlines", () => {
  it.each(COMMANDS.map((spec) => [spec.id, spec.headline]))(
    "%s leads with a headline",
    (_id, headline) => {
      expect(headline.trim()).not.toBe("");
    }
  );

  it("reads as a phrase, not a sentence or a command", () => {
    for (const spec of COMMANDS) {
      expect(spec.headline, spec.id).not.toMatch(/\.$/u);
      expect(spec.headline, spec.id).not.toBe(spec.id);
      expect(spec.headline.at(0), spec.id).toBe(
        spec.headline.at(0)?.toUpperCase()
      );
    }
  });

  it("uses the homepage's words for erase", () => {
    const erase = COMMANDS.find((spec) => spec.id === "erase");

    expect(erase?.headline).toBe("Remove an object");
  });
});

describe("command examples", () => {
  it("shows the exact JSON options and result for a cutout dry run", () => {
    const cutout = COMMANDS.find((spec) => spec.id === "cutout");

    if (cutout === undefined) {
      throw new Error("Missing cutout example");
    }

    const { command, output } = dryRun(cutout, cutout.example, true);
    const args = tokenise(command);

    expect(args).toStrictEqual(
      expect.arrayContaining(["--dry-run", "--format", "json"])
    );
    expect(args[args.indexOf("--fields") + 1]?.split(",")).toStrictEqual([
      "model",
      "cost",
      "costBasis",
      "costRate",
      "output",
    ]);

    const guide = readFileSync(
      new URL("../docs/(getting-started)/results.mdx", import.meta.url),
      "utf-8"
    );

    expect(guide).toContain(command);

    const json = guide.split("```json\n")[1]?.split("\n```")[0];

    if (json === undefined) {
      throw new Error("Missing JSON in the results guide");
    }

    expect(JSON.parse(json)).toStrictEqual(JSON.parse(output));
    expect(JSON.parse(output)).toStrictEqual({
      model: "birefnet",
      cost: null,
      costBasis: "unknown",
      costRate: { kind: "compute-second", usd: 0.000575 },
      output: "vase-cutout.png",
    });
  });
});

describe("command reference", () => {
  it("uses the downloadable sample filenames in the commands readers copy", () => {
    for (const { example } of COMMANDS) {
      const names = tokenise(example.args).filter(
        (arg) => arg.endsWith(".jpg") && !arg.includes("*")
      );

      expect(example.inputs ?? [], example.args).toStrictEqual(names);
    }
  });

  it("shows every model ID accepted by a task", () => {
    for (const task of TASK_IDS) {
      const table = modelTable(task, new Set()).join("\n");

      for (const entry of TASKS[task].models) {
        expect(table, task).toContain(`\`${entry.model}\``);
      }
    }
  });

  it.each([
    ["sunburst", "up to 10 images, 0.5K, 1K, 2K, 4K"],
    ["banana3", "up to 4 images, 1K, 2K, 4K, 8K"],
    ["mai-image-2.7", "1 image, 1K, 2K"],
    ["muse-image-2", "up to 10 images, no resolution setting"],
  ])("shows the size and count limits for %s", (id, limits) => {
    const row = modelTable("generate", new Set()).find((line) =>
      line.includes(`\`${id}\``)
    );

    expect(row).toContain(limits);
  });

  it.each([
    ["cutout", "$0.000575 per compute second"],
    ["cutout", "for video | $0.05 per second of input video"],
    [
      "upscale",
      "Per second of input video by output resolution, $0.01 up to 720p",
    ],
    ["tile", "$0.0025/MP"],
    ["segment", "$0.001111111 per compute second"],
    ["animate", "$0.14 per second of output video"],
  ] as const)("keeps the rate and billing unit for %s (%s)", (task, rate) => {
    expect(modelTable(task, new Set()).join("\n")).toContain(rate);
  });

  it.each([
    ["upscale", "topaz-transparent", "--transparent"],
    ["mesh", "meshy-v7.5", "--rig"],
    ["relight", "banana3", "--mask"],
    ["layers", "banana3-layers", "--layer"],
  ] as const)(
    "explains which option selects a model for %s",
    (task, id, flag) => {
      const row = modelTable(task, new Set([flag])).find((line) =>
        line.includes(id)
      );

      expect(row).toContain(flag);
    }
  );
});
