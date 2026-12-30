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
    expect(formatTotal(0, 2)).toBe("2 metered");
    expect(formatTotal(0, 0)).toBe("$0.00");
    expect(formatTotal(0.00000011, 1, 0.03)).toBe(
      "$0.00000011 + $0.03 estimated + 1 metered"
    );
    expect(formatTotal(1.234, 0)).toBe("$1.234");
    expect(formatTotal(1.234, 4)).toBe("$1.234 + 4 metered");
  });
});

describe("cost provenance in history", () => {
  it("reads old flat zeros as unknown without altering the stored file or a measured zero", async () => {
    const { addGenerations, loadHistory } = await import("../src/utils/config");
    const old = { ...generation(0, "old"), model: "birefnet" };

    const yesterday = {
      ...old,
      id: "previous",
      timestamp: "2020-01-02T12:00:00.000Z",
      model: "sam2-auto",
    };

    await addGenerations([
      old,
      yesterday,
      { ...old, id: "free", costBasis: "measured" },
      { ...old, id: "pose", model: "dwpose" },
      generation(0, "other"),
      { ...old, id: "preserved", cost: 0.004 },
    ]);
    const original = readFileSync(historyPath(), "utf-8");
    const view = await loadHistory();

    expect(view.generations.map((item) => item.cost)).toStrictEqual([
      null,
      null,
      0,
      0,
      0,
      0.004,
    ]);
    expect(view.totalCost.unknown).toStrictEqual({
      allTime: 2,
      session: 1,
      today: 1,
    });
    expect(readFileSync(historyPath(), "utf-8")).toBe(original);

    await addGenerations([generation(0.0000001, "new")]);

    expect(readStoredHistory()).toHaveProperty("generations.0", old);
    expect(readStoredHistory()).toHaveProperty("generations.1", yesterday);
  });

  it("keeps the unknown count when an old zero leaves the last 100 entries", async () => {
    const { addGenerations, loadHistory } = await import("../src/utils/config");
    await addGenerations([
      { ...generation(0, "old"), model: "birefnet" },
      {
        ...generation(0, "previous"),
        model: "sam2-auto",
        timestamp: "2020-01-02T12:00:00.000Z",
      },
      generation(0.004, "preserved"),
      generation(0.0000001, "new"),
    ]);
    const beforeCap = await loadHistory();

    expect(beforeCap.totalCost.unknown.allTime).toBe(2);

    await addGenerations(
      Array.from({ length: 100 }, (_, i) => generation(0, String(i)))
    );
    const afterCap = await loadHistory();

    expect(afterCap.totalCost.unknown).toStrictEqual(
      beforeCap.totalCost.unknown
    );
    expect(afterCap.totalCost.allTime).toBeCloseTo(0.0040001, 12);
  });

  it("counts multi-image requests once and keeps projections out of measured spend", async () => {
    const { addGenerations, loadHistory } = await import("../src/utils/config");
    await addGenerations([generation(null, "one"), generation(null, "two")], {
      basis: "unknown",
      usd: null,
    });
    await addGenerations([
      { ...generation(0.01, "estimate"), costBasis: "projected" },
      { ...generation(0.00000011, "measured"), costBasis: "measured" },
    ]);
    const { totalCost } = await loadHistory();

    expect(totalCost.unknown.allTime).toBe(1);
    expect(totalCost.allTime).toBe(0.00000011);
    expect(totalCost.projected).toStrictEqual({
      allTime: 0.01,
      session: 0.01,
      today: 0.01,
    });
  });
});
