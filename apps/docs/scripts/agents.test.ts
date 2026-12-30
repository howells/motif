import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { here, motif } from "./cli";
import { tokenise } from "./dry-run";

const guide = readFileSync(here("../docs/agents.mdx"), "utf-8");

describe("Claude Code guide", () => {
  // Check the commands readers can copy, including their quoted prompts.
  it.each([
    { cost: null, costBasis: "unknown", file: "hero.webp" },
    { cost: 0.04, costBasis: "projected", file: "blank-card.png" },
  ])(
    "plans $file without a key or a paid call",
    ({ cost, costBasis, file }) => {
      const output = `public/${file}`;

      const command = guide
        .split("\n")
        .find(
          (line) => line.startsWith("motif ") && line.includes(`-o ${output} `)
        );

      if (command === undefined) {
        throw new Error(`Missing example for ${output}`);
      }

      const args = tokenise(command).slice(1);

      expect(args).toContain("--dry-run");

      const root = realpathSync(mkdtempSync(join(tmpdir(), "motif-agents-")));

      try {
        const home = join(root, "home");
        mkdirSync(home);
        mkdirSync(join(root, "public"));
        copyFileSync(
          here("../public/images/commands/label.jpg"),
          join(root, "label.jpg")
        );
        const result = motif(args, root, home);

        expect(result.code, result.err).toBe(0);
        expect(JSON.parse(result.out)).toMatchObject({
          cost,
          costBasis,
          output: join(root, output),
        });
        expect(readdirSync(join(root, "public"))).toStrictEqual([]);
      } finally {
        rmSync(root, { force: true, recursive: true });
      }
    }
  );
});
