import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { here } from "./cli";

const guide = readFileSync(here("../docs/sdk.mdx"), "utf-8");

describe("SDK guide and READMEs", () => {
  it("typechecks each standalone SDK example and plans every documented task offline", () => {
    // Keep the examples under this package so Node and tsc find the built SDK.
    const dir = mkdtempSync(here("../node_modules/.motif-examples-"));

    try {
      const files: string[] = [];

      for (const [name, document] of Object.entries({
        guide,
        readme: readFileSync(
          here("../../../packages/motif-sdk/README.md"),
          "utf-8"
        ),
        intro: readFileSync(here("../../../README.md"), "utf-8"),
      })) {
        const examples = [
          ...document.matchAll(/```(?:ts|js)\n([\s\S]*?)\n```/gu),
        ];

        expect(examples.length, name).toBeGreaterThan(0);

        for (const [index, match] of examples.entries()) {
          const file = `${name}-${index + 1}.mts`;
          writeFileSync(join(dir, file), match[1] ?? "");
          files.push(file);
        }
      }

      const rows = guide.matchAll(
        /\[([\w-]+)\]\(\/commands\/\1\)\s*\|\s*`([^`]+)`/gu
      );

      const inputs = [...rows].map(([, task, input]) => `"${task}": ${input},`);
      writeFileSync(
        join(dir, "plans.mts"),
        `
      import { createMotif, TASK_IDS, type TaskInput, type TaskId } from "@howells/motif-sdk";
      const image = "https://example.com/photo.jpg";
      const sketch = "https://example.com/sketch.jpg";
      const jacket = "https://example.com/jacket.jpg";
      const inputs: Record<TaskId, TaskInput> = {
        ${inputs.join("\n")}
      };
      const motif = createMotif();
      for (const task of TASK_IDS) {
        const plan = motif.plan(task, inputs[task], { dryRun: true });
        if (plan.isErr()) throw plan.error;
      }
    `
      );

      const options = {
        cwd: dir,
        env: { PATH: process.env.PATH },
        stdio: "inherit",
      } as const;

      execFileSync(
        "tsc",
        [
          "--ignoreConfig",
          "--types",
          "node",
          "--strict",
          "--noUncheckedIndexedAccess",
          "--skipLibCheck",
          "--module",
          "nodenext",
          "--target",
          "es2023",
          "plans.mts",
          ...files,
        ],
        options
      );
      // Never execute a paid example. Only run the plan calls above.
      execFileSync(process.execPath, ["plans.mjs"], options);
    } finally {
      rmSync(dir, { force: true, recursive: true });
    }
  });
});
