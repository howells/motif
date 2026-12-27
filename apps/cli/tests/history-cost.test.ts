import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { Generation } from "../src/utils/config";
import { formatTotal } from "../src/utils/cost";

/**
 * A cost of zero has to mean free.
 *
 * Every metered, per-second and per-megapixel tool used to record as costing
 * $0.000, so a Topaz upscale that billed real money was indistinguishable in
 * history from one that cost nothing, and the session total silently
 * under-reported spend. These cover the two halves of the fix: null survives
 * to storage and to the screen as "metered".
 */

const originalHome = process.env.HOME;
const originalUserProfile = process.env.USERPROFILE;

let home: string;

const historyPath = (): string => join(home, ".motif", "history.json");

function readStoredHistory(): unknown {
  return JSON.parse(readFileSync(historyPath(), "utf-8"));
}

const generation = (cost: number | null, id: string): Generation => ({
  aspect: "1:1",
  cost,
  id,
  model: "banana3",
  output: `/tmp/${id}.png`,
  prompt: "a cat",
  resolution: "1K",
  timestamp: new Date().toISOString(),
});

beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), "motif-history-cost-"));
  process.env.HOME = home;
  process.env.USERPROFILE = home;
  vi.resetModules();
});

afterEach(() => {
  rmSync(home, { force: true, recursive: true });
  process.env.HOME = originalHome;
  process.env.USERPROFILE = originalUserProfile;
  vi.restoreAllMocks();
});

describe("unknown cost in history", () => {
  it("round-trips a null cost through save and load", async () => {
    const { addGeneration, loadHistory } = await import("../src/utils/config");

    await addGeneration(generation(null, "metered-run"));

    // Null has to reach the file itself: a cost coerced to 0 on the way to
    // disk is indistinguishable from a run that really was free.
    expect(readStoredHistory()).toMatchObject({
      generations: [{ cost: null }],
    });

    const loaded = await loadHistory();
    expect(loaded.generations[0]?.cost).toBeNull();
  });

  it("excludes unknown costs from the totals and counts them instead", async () => {
    const { addGenerations, loadHistory } = await import("../src/utils/config");

    await addGenerations([
      generation(0.08, "priced-a"),
      generation(null, "metered"),
      generation(0.02, "priced-b"),
    ]);

    const { totalCost } = await loadHistory();
    expect(totalCost.session).toBeCloseTo(0.1, 10);
    expect(totalCost.today).toBeCloseTo(0.1, 10);
    expect(totalCost.allTime).toBeCloseTo(0.1, 10);
    expect(totalCost.unknown).toStrictEqual({
      allTime: 1,
      session: 1,
      today: 1,
    });
  });
});

describe("rendering an unknown cost", () => {
  it("shows a total and the runs it could not price as two figures", () => {
    expect(formatTotal(1.234, 0)).toBe("$1.23");
    expect(formatTotal(1.234, 4)).toBe("$1.23 + 4 metered");
  });
});
