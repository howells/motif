import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { history, json, motif, project, REMOTE_PNG } from "./pipeline-helpers";

const rate = { kind: "compute-second", usd: 0.000575 };
const noAmount = { cost: null, costBasis: "unknown", costRate: rate };
const image = { image: REMOTE_PNG };
const cutout = ["cutout", "in.png", "-m", "birefnet"];

const fields = [
  "--format",
  "json",
  "--fields",
  "cost,costBasis,costRate,billableUnits",
];

describe("cost reporting in the CLI", () => {
  it("quotes rates without fetching", async () => {
    const dir = project();
    const log = join(dir, "requests.ndjson");

    const dry = await motif(
      dir,
      [...cutout, "--dry-run", ...fields],
      {},
      { FAKE_FAL_LOG: log }
    );

    expect(json(dry.stdout)).toStrictEqual(noAmount);

    const human = await motif(
      dir,
      ["map", "in.png", "--dry-run", "--format", "human"],
      {},
      { FAKE_FAL_LOG: log }
    );

    expect(human.stdout).toContain("metered ($0.00125/compute-second)");

    expect(existsSync(log)).toBe(false);
  });

  it("carries billed compute time through history, --last and NDJSON", async () => {
    const dir = project();
    const log = join(dir, "requests.ndjson");

    const run = await motif(dir, [...cutout, ...fields], image, {
      FAKE_FAL_BILLABLE_UNITS: "0.25",
      FAKE_FAL_LOG: log,
    });

    const measured = {
      billableUnits: 0.25,
      cost: 0.00014375,
      costBasis: "measured",
      costRate: rate,
    };

    expect(json(run.stdout)).toStrictEqual(measured);
    expect(history(dir)).toMatchObject([measured]);

    const last = await motif(dir, ["--last", ...fields], {});

    expect(json(last.stdout)).toStrictEqual(measured);

    const streamed = await motif(
      dir,
      [
        "--history",
        "--format",
        "ndjson",
        "--fields",
        "cost,costBasis,costRate,billableUnits",
      ],
      {}
    );

    expect(json(streamed.stdout)).toStrictEqual(measured);

    const requests = readFileSync(log, "utf-8")
      .trim()
      .split("\n")
      .map((line) => json(line).url);

    expect(requests).toStrictEqual([
      "https://fal.run/fal-ai/birefnet/v2",
      REMOTE_PNG.url,
    ]);
  });

  it("shows mixed totals including a tiny charge, a projection, missing usage and a real zero", async () => {
    const dir = project();

    const billed = await motif(dir, [...cutout, "--format", "human"], image, {
      FAKE_FAL_BILLABLE_UNITS: "0.25",
    });

    expect(billed.stdout).toContain("$0.00014375");

    const unknown = await motif(dir, [...cutout, "-o", "b.png", ...fields], {
      ...image,
      timings: { inference: 12 },
    });

    const zero = await motif(
      dir,
      [...cutout, "-o", "c.png", ...fields],
      {
        ...image,
        usage: { cost: 0 },
        costRate: "untrusted",
        billableUnits: 42,
      },
      { FAKE_FAL_BILLABLE_UNITS: "5" }
    );

    const projected = await motif(
      dir,
      ["cutout", "in.png", "-m", "bria-rmbg", "-o", "d.png", ...fields],
      image
    );

    expect(
      [unknown, zero, projected].map((run) => json(run.stdout))
    ).toStrictEqual([
      noAmount,
      { cost: 0, costBasis: "measured" },
      { cost: 0.018, costBasis: "projected" },
    ]);

    const saved = await motif(dir, ["--history", "--format", "json"], {});

    expect(json(saved.stdout).costs).toMatchObject({
      allTime: 0.00014375,
      projected: { allTime: 0.018 },
      unknown: { allTime: 1 },
    });

    const report = await motif(dir, ["--history", "--format", "human"], {});

    expect(report.stdout).toContain(
      "$0.00014375 + $0.018 estimated + 1 metered"
    );
    expect(report.stdout).toContain("metered ($0.000575/compute-second)");
  });

  it("splits a request amount across saved images and counts it once", async () => {
    const dir = project();

    const run = await motif(
      dir,
      ["a cat", "-o", "cat.png", "-n", "2", ...fields],
      { images: [REMOTE_PNG, REMOTE_PNG], usage: { cost: 0.00000014 } }
    );

    expect(json(run.stdout)).toStrictEqual({
      cost: 0.00000014,
      costBasis: "measured",
    });
    expect(history(dir).map((row) => row.cost)).toStrictEqual([
      0.00000007, 0.00000007,
    ]);
    expect(
      json(readFileSync(join(dir, ".motif/history.json"), "utf-8")).totalCost
    ).toMatchObject({ allTime: 0.00000014 });
  });

  it("retains the charge without a phantom history entry when a download fails", async () => {
    const dir = project();

    const run = await motif(
      dir,
      [...cutout, ...fields],
      {
        image: { url: "https://cdn.fake/broken.png" },
      },
      { FAKE_FAL_BILLABLE_UNITS: "0.25" }
    );

    expect(run.code).toBe(5);
    expect(json(run.stdout)).toMatchObject({
      cost: 0.00014375,
      costBasis: "measured",
    });
    expect(history(dir)).toStrictEqual([]);

    const totals = await motif(dir, ["--history", "--format", "human"], {});

    expect(totals.stdout).toContain("All time: $0.00014375");
  });

  it("totals a series using each completed scene's dollar units", async () => {
    const dir = project();

    const run = await motif(
      dir,
      ["series", "run", "Vases", "-c", "2", "--format", "json"],
      { images: [REMOTE_PNG] },
      { FAKE_FAL_BILLABLE_UNITS: "0.000000125" }
    );

    expect(json(run.stdout)).toMatchObject({
      cost: 0.00000025,
      costBasis: "measured",
      costs: { measured: 0.00000025, projected: 0, unknown: 0 },
    });
    expect(history(dir).map((row) => row.cost)).toStrictEqual([
      0.000000125, 0.000000125,
    ]);
  });

  it("only uses the finished request's units after submission", async () => {
    const dir = project();

    const submitted = await motif(
      dir,
      [...cutout, "--async", ...fields],
      image,
      { FAKE_FAL_BILLABLE_UNITS: "5" }
    );

    expect(json(submitted.stdout)).toStrictEqual(noAmount);

    const collected = await motif(
      dir,
      ["resume", "fake-request", ...fields],
      image,
      { FAKE_FAL_BILLABLE_UNITS: "0.125" }
    );

    expect(json(collected.stdout)).toStrictEqual({
      cost: 0.000071875,
      costBasis: "measured",
      costRate: rate,
      billableUnits: 0.125,
    });
    expect(history(dir)).toHaveLength(1);
  });
});
