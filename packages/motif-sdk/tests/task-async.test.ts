import { describe, expect, it, vi } from "vitest";

import { createMotif, INVALID_OPTION, REQUEST_NOT_FOUND } from "../src/index";
import type { FalFetch } from "../src/index";

function fakeFetch(
  reply: (call: {
    body?: string;
    headers: Record<string, string>;
    method: string;
    url: string;
  }) => { data?: unknown; headers?: Record<string, string>; status?: number }
) {
  const calls: {
    body?: string;
    headers: Record<string, string>;
    method: string;
    url: string;
  }[] = [];

  const fetch: FalFetch = async (url, init) => {
    const headers: Record<string, string> = {};

    if (init.headers !== undefined && !Array.isArray(init.headers)) {
      const entries =
        init.headers instanceof Headers
          ? [...init.headers.entries()]
          : Object.entries(init.headers);

      for (const [k, v] of entries) {
        headers[k] = v;
      }
    }

    const call = {
      body: typeof init.body === "string" ? init.body : undefined,
      headers,
      method: init.method ?? "GET",
      url,
    };

    calls.push(call);
    const response = reply(call);

    return await Promise.resolve(
      new Response(
        response.data === undefined ? "" : JSON.stringify(response.data),
        {
          headers: { "content-type": "application/json", ...response.headers },
          status: response.status ?? 200,
        }
      )
    );
  };

  return { calls, fetch };
}

describe("createMotif.submit", () => {
  it("submits to the queue without polling and returns the request id, queue endpoint, and plan", async () => {
    const { calls, fetch } = fakeFetch(() => ({
      data: {
        request_id: "req-submit-1",
        response_url:
          "https://queue.fal.run/google/nano-banana-3/requests/req-submit-1",
      },
    }));

    const motif = createMotif({ falKey: "test-key", fetch });

    const submitted = await motif.submit("generate", {
      ephemeral: true,
      model: "banana3",
      prompt: "a ceramic pitcher",
    });

    const value = submitted._unsafeUnwrap();

    expect(calls).toHaveLength(1);
    expect(calls[0]?.method).toBe("POST");
    expect(calls[0]?.url).toBe("https://queue.fal.run/google/nano-banana-3");
    expect(calls[0]?.headers["X-Fal-Store-IO"]).toBe("0");
    expect(value.requestId).toBe("req-submit-1");
    expect(value.plan.model).toBe("banana3");
  });

  it("attaches fal_webhook when webhookUrl is valid HTTPS and rejects non-HTTPS URLs before any request", async () => {
    const { calls, fetch } = fakeFetch(() => ({
      data: {
        request_id: "req-hook-1",
        response_url:
          "https://queue.fal.run/google/nano-banana-3/requests/req-hook-1",
      },
    }));

    const motif = createMotif({ falKey: "test-key", fetch });

    const bad = await motif.submit(
      "generate",
      { model: "banana3", prompt: "chair" },
      { webhookUrl: "http://insecure.example.com/hook" }
    );

    expect(bad._unsafeUnwrapErr().code).toBe(INVALID_OPTION);
    expect(calls).toHaveLength(0);

    const okResult = await motif.submit(
      "generate",
      { model: "banana3", prompt: "chair" },
      { webhookUrl: "https://app.example.com/api/fal?token=abc" }
    );

    expect(okResult.isOk()).toBe(true);
    expect(calls).toHaveLength(1);
    expect(calls[0]?.url).toBe(
      "https://queue.fal.run/google/nano-banana-3?fal_webhook=https%3A%2F%2Fapp.example.com%2Fapi%2Ffal%3Ftoken%3Dabc"
    );
  });

  it("refuses to submit without FAL_KEY before any request", async () => {
    const previous = process.env.FAL_KEY;
    delete process.env.FAL_KEY;

    try {
      const { calls, fetch } = fakeFetch(() => ({ data: {} }));
      const motif = createMotif({ fetch });
      const result = await motif.submit("generate", { prompt: "a bowl" });

      expect(result._unsafeUnwrapErr().code).toBe("MISSING_API_KEY");
      expect(calls).toHaveLength(0);
    } finally {
      if (previous !== undefined) {
        process.env.FAL_KEY = previous;
      }
    }
  });
});

describe("createMotif.status and collect", () => {
  it("checks a submitted run's status once at the app's queue path without polling", async () => {
    const { calls, fetch } = fakeFetch(() => ({
      data: {
        logs: [{ message: "rendering", timestamp: "2026-12-10T12:00:00Z" }],
        queue_position: 3,
        status: "IN_QUEUE",
      },
    }));

    const motif = createMotif({ falKey: "test-key", fetch });

    const plan = motif
      .plan(
        "generate",
        {
          model: "banana3",
          prompt: "restyle",
          references: ["https://example.com/in.png"],
        },
        { dryRun: true }
      )
      ._unsafeUnwrap();

    const checked = await motif.status(plan, "req-status-1");

    expect(calls).toHaveLength(1);
    expect(calls[0]?.url).toBe(
      "https://queue.fal.run/google/nano-banana-3/requests/req-status-1/status?logs=1"
    );
    expect(checked._unsafeUnwrap()).toMatchObject({
      logs: [{ message: "rendering", timestamp: "2026-12-10T12:00:00Z" }],
      queuePosition: 3,
      status: "queued",
    });
  });

  it("maps 404/410 on status and collect to REQUEST_NOT_FOUND", async () => {
    const { fetch } = fakeFetch(() => ({
      data: { detail: "missing" },
      status: 404,
    }));

    const motif = createMotif({ falKey: "test-key", fetch });

    const plan = motif
      .plan("generate", { model: "banana3", prompt: "chair" }, { dryRun: true })
      ._unsafeUnwrap();

    const s = await motif.status(plan, "req-gone");

    expect(s._unsafeUnwrapErr().code).toBe(REQUEST_NOT_FOUND);

    const c = await motif.collect(plan, "req-gone");

    expect(c._unsafeUnwrapErr().code).toBe(REQUEST_NOT_FOUND);
  });

  it("collects a completed run's output in one request without polling status", async () => {
    const { calls, fetch } = fakeFetch(() => ({
      data: {
        images: [
          { height: 1024, url: "https://fal.media/out.png", width: 1024 },
        ],
      },
    }));

    const motif = createMotif({ falKey: "test-key", fetch });

    const plan = motif
      .plan(
        "generate",
        { model: "banana3", prompt: "a teapot" },
        { dryRun: true }
      )
      ._unsafeUnwrap();

    const collected = await motif.collect(plan, "req-done-1");
    const output = collected._unsafeUnwrap();

    expect(calls).toHaveLength(1);
    expect(calls[0]?.url).toBe(
      "https://queue.fal.run/google/nano-banana-3/requests/req-done-1"
    );
    expect(output.requestId).toBe("req-done-1");
    expect(output.files).toStrictEqual([
      { key: "images", url: "https://fal.media/out.png" },
    ]);
    expect(output.model).toBe("banana3");
  });

  it("records what fal billed as the cost, for a Model billed in dollars", async () => {
    const { fetch } = fakeFetch(() => ({
      data: { images: [{ url: "https://fal.media/out.png" }] },
      headers: { "x-fal-billable-units": "0.1165" },
    }));

    const motif = createMotif({ falKey: "test-key", fetch });

    const costOf = async (model: string) => {
      const plan = motif
        .plan("generate", { model, prompt: "a teapot" }, { dryRun: true })
        ._unsafeUnwrap();

      const collected = await motif.collect(plan, "req-done-2");

      return collected._unsafeUnwrap().cost;
    };

    await expect(costOf("sunburst")).resolves.toStrictEqual({
      basis: "measured",
      usd: 0.1165,
    });
    // Billed per image, so its units are images.
    await expect(costOf("muse-image-2")).resolves.toStrictEqual({
      basis: "projected",
      usd: 0.01,
    });
  });

  it("ramps poll intervals from 500ms up to 3000ms on queued runs", async () => {
    vi.useFakeTimers();

    try {
      const timestamps: number[] = [];

      const statuses = [
        { status: "IN_QUEUE" },
        { status: "IN_PROGRESS" },
        { status: "IN_PROGRESS" },
        { status: "IN_PROGRESS" },
        { status: "COMPLETED" },
      ];

      const { fetch } = fakeFetch((call) => {
        if (call.url.includes("/status")) {
          timestamps.push(Date.now());

          return { data: statuses.shift() };
        }

        return {
          data: { images: [{ url: "https://fal.media/out.png" }] },
        };
      });

      const motif = createMotif({ falKey: "test-key", fetch });

      const plan = motif
        .plan(
          "generate",
          { model: "banana3", prompt: "chair" },
          { dryRun: true }
        )
        ._unsafeUnwrap();

      const pending = motif.resumePlan(plan, "req-backoff-1");
      await vi.runAllTimersAsync();
      const result = await pending;

      expect(result.isOk()).toBe(true);

      const deltas = timestamps
        .slice(1)
        .map((time, index) => time - (timestamps[index] ?? time));

      expect(deltas).toStrictEqual([500, 1000, 2000, 3000]);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("fal billing on completed responses", () => {
  const image = "https://example.com/source.png";
  const rate = { kind: "compute-second", usd: 0.000575 };

  const output = {
    image: { url: "https://fal.media/out.png" },
    timings: { inference: 40 },
    metrics: { inference_time: 50 },
    duration: 60,
  };

  it.each(["0", "0.25", "1e-5"])(
    "uses %s billed compute seconds on a direct run",
    async (value) => {
      const { calls, fetch } = fakeFetch(() => ({
        data: output,
        headers: { "X-Fal-Billable-Units": value },
      }));

      const result = await createMotif({ falKey: "test", fetch }).cutout({
        image,
        model: "birefnet",
      });

      expect(result._unsafeUnwrap().cost).toStrictEqual({
        basis: "measured",
        billableUnits: Number(value),
        rate,
        usd: rate.usd * Number(value),
      });
      expect(calls).toHaveLength(1);
    }
  );

  it.each([undefined, " ", "-1", "NaN", "0x10", "1e999", "0.25s"])(
    "ignores timings and invalid units %s even on an old saved plan",
    async (units) => {
      const { calls, fetch } = fakeFetch(() => ({
        data: output,
        headers: units === undefined ? {} : { "x-fal-billable-units": units },
      }));

      const motif = createMotif({ falKey: "test", fetch });

      const plan = motif
        .plan("cutout", { image, model: "birefnet" }, { dryRun: true })
        ._unsafeUnwrap();

      const result = await motif.collect(
        { ...plan, cost: { basis: "projected", usd: 0 } },
        "old"
      );

      expect(result._unsafeUnwrap().cost).toStrictEqual({
        basis: "unknown",
        rate,
        usd: null,
      });
      expect(calls).toHaveLength(1);
    }
  );

  it.each([0, 0.000000032])(
    "keeps fal's explicit USD %s ahead of any unit calculation",
    async (cost) => {
      const { fetch } = fakeFetch(() => ({
        data: { ...output, usage: { cost } },
        headers: { "x-fal-billable-units": "3.4" },
      }));

      const motif = createMotif({ falKey: "test", fetch });
      const result = await motif.cutout({ image, model: "birefnet" });

      expect(result._unsafeUnwrap().cost).toStrictEqual({
        basis: "measured",
        usd: cost,
      });
    }
  );

  it("prices a collected DWPose run by compute and a token unit by dollars", async () => {
    const { fetch } = fakeFetch(() => ({
      data: output,
      headers: { "x-fal-billable-units": "0.125" },
    }));

    const motif = createMotif({ falKey: "test", fetch });

    const plan = motif
      .plan("map", { image, model: "dwpose", mode: "pose" }, { dryRun: true })
      ._unsafeUnwrap();

    const result = await motif.collect(plan, "req-pose");

    expect(result._unsafeUnwrap().cost).toStrictEqual({
      basis: "measured",
      rate: { kind: "compute-second", usd: 0.0006 },
      billableUnits: 0.125,
      usd: 0.000075,
    });

    const answer = await motif.ask({ image, prompt: "Where is the chair?" });

    expect(answer._unsafeUnwrap().cost).toStrictEqual({
      basis: "measured",
      usd: 0.125,
    });
  });
});
