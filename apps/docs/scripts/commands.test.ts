import { describe, expect, it } from "vitest";

import { GROUPS } from "./commands";
import { dryRun, tokenise } from "./dry-run";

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
    expect(args).toContain("--dry-run");
    expect(args[args.indexOf("--format") + 1]).toBe("json");
    expect(args[args.indexOf("--fields") + 1]?.split(",")).toStrictEqual([
      "cost",
      "costBasis",
      "costRate",
      "output",
    ]);
    expect(JSON.parse(output)).toStrictEqual({
      cost: null,
      costBasis: "unknown",
      costRate: { kind: "compute-second", usd: 0.000575 },
      output: "vase-cutout.png",
    });
  });
});
