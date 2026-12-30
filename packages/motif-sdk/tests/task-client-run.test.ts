import { describe, expect, it } from "vitest";

import { queueAppPath } from "../src/fal-parse";
import { REQUEST_NOT_FOUND, runsQueued } from "../src/index";
import { MODELS } from "../src/models";
import { FAL_TOOLS } from "../src/tools";
import { client, fakeFetch, IMAGE, noop } from "./task-client-fixtures";

describe("createMotif run", () => {
  it("runs a sync tool and splits files from data", async () => {
    const preview = "https://fal.media/files/preview.png";
    const objects = [{ x_max: 0.9, x_min: 0.1, y_max: 0.8, y_min: 0.2 }];

    const { calls, fetch } = fakeFetch(() => ({
      data: { image: { url: preview }, objects },
      requestId: "req-sync",
    }));

    const result = await client(fetch).ask({
      image: IMAGE,
      mode: "detect",
      prompt: "car",
    });

    const output = result._unsafeUnwrap();

    expect(calls[0]?.url).toBe(
      `https://fal.run/${FAL_TOOLS["moondream-detect"].endpoint}`
    );
    expect(calls[0]?.body).toStrictEqual({ image_url: IMAGE, prompt: "car" });
    expect(output.model).toBe("moondream-detect");
    expect(output.chosenBy).toBe("ranking");
    expect(output.files).toStrictEqual([{ key: "image", url: preview }]);
    expect(output.data).toStrictEqual({ objects });
    expect(output.requestId).toBe("req-sync");
  });

  it("hands back the request id as soon as the queue accepts the run", async () => {
    const endpoint = FAL_TOOLS["topaz-restore"].endpoint;
    const events: string[] = [];

    const { fetch } = fakeFetch((call) => {
      if (call.method === "POST") {
        events.push("submit");

        return {
          data: {
            request_id: "req-early",
            response_url: `https://queue.fal.run/${endpoint}/requests/req-early`,
          },
        };
      }

      if (call.url.includes("/status")) {
        events.push("status");

        return { data: { status: "COMPLETED" } };
      }

      return {
        data: {
          image: { height: 10, url: "https://fal.media/r.png", width: 10 },
        },
      };
    });

    const result = await client(fetch).restore({
      image: IMAGE,
      onSubmitted: (requestId) => {
        events.push(`submitted ${requestId}`);
      },
    });

    expect(result._unsafeUnwrap().requestId).toBe("req-early");
    expect(events.slice(0, 3)).toStrictEqual([
      "submit",
      "submitted req-early",
      "status",
    ]);
  }, 10_000);

  it("queues a Model planned as synchronous when the caller asks for the request id", async () => {
    // object-removal runs synchronously by default; onSubmitted needs an id
    // before the result, which only the queue gives.
    const endpoint = FAL_TOOLS["object-removal"].endpoint;
    const events: string[] = [];

    const { calls, fetch } = fakeFetch((call) => {
      if (call.method === "POST") {
        return {
          data: {
            request_id: "req-erase",
            response_url: `https://queue.fal.run/${endpoint}/requests/req-erase`,
          },
        };
      }

      if (call.url.includes("/status")) {
        return { data: { status: "COMPLETED" } };
      }

      return {
        data: {
          image: { height: 10, url: "https://fal.media/e.png", width: 10 },
        },
      };
    });

    const result = await client(fetch).erase({
      image: IMAGE,
      model: "object-removal",
      onSubmitted: (requestId) => {
        events.push(requestId);
      },
      prompt: "the car",
    });

    expect(result._unsafeUnwrap().requestId).toBe("req-erase");
    expect(events).toStrictEqual(["req-erase"]);
    expect(calls[0]?.url).toContain("queue.fal.run");
  }, 10_000);

  it("keeps a synchronous Model synchronous without onSubmitted", async () => {
    const { calls, fetch } = fakeFetch(() => ({
      data: {
        image: { height: 10, url: "https://fal.media/e.png", width: 10 },
      },
    }));

    const result = await client(fetch).erase({
      image: IMAGE,
      model: "object-removal",
      prompt: "the car",
    });

    expect(result.isOk()).toBe(true);
    expect(calls[0]?.url).not.toContain("queue.fal.run");
  });

  it("queues a generation Model when the caller asks for progress", async () => {
    const statuses: string[] = [];

    const { calls, fetch } = fakeFetch((call) => {
      if (call.method === "POST") {
        return {
          data: {
            request_id: "req-gen",
            response_url:
              "https://queue.fal.run/meta/muse-image-2/requests/req-gen",
          },
        };
      }

      if (call.url.includes("/status")) {
        return { data: { status: "COMPLETED" } };
      }

      return { data: { images: [{ url: "https://fal.media/g.png" }] } };
    });

    const result = await client(fetch).generate({
      model: "muse-image-2",
      onProgress: (status) => {
        statuses.push(status);
      },
      prompt: "a room",
    });

    expect(result.isOk()).toBe(true);
    expect(calls[0]?.url).toContain("queue.fal.run");
    expect(statuses).toStrictEqual(["completed"]);
  }, 10_000);

  it("runs a synchronous tool synchronously when the caller asks for progress", async () => {
    const statuses: string[] = [];

    const { calls, fetch } = fakeFetch(() => ({
      data: {
        image: { height: 10, url: "https://fal.media/e.png", width: 10 },
      },
    }));

    const result = await client(fetch).erase({
      image: IMAGE,
      model: "object-removal",
      onProgress: (status) => {
        statuses.push(status);
      },
      prompt: "the car",
    });

    expect(result.isOk()).toBe(true);
    expect(calls[0]?.url).not.toContain("queue.fal.run");
    expect(statuses).toStrictEqual([]);
  });

  it("resumes a submitted run by its id without submitting again", async () => {
    const endpoint = FAL_TOOLS["topaz-restore"].endpoint;
    const restored = "https://fal.media/files/resumed.png";

    const { calls, fetch } = fakeFetch((call) => {
      if (call.url.includes("/status")) {
        return { data: { status: "COMPLETED" } };
      }

      return { data: { image: { height: 10, url: restored, width: 10 } } };
    });

    const result = await client(fetch).resume(
      "restore",
      { image: IMAGE },
      "req-held"
    );

    const output = result._unsafeUnwrap();

    expect(calls.some((call) => call.method === "POST")).toBe(false);
    expect(calls[0]?.url).toContain(
      `${queueAppPath(endpoint)}/requests/req-held/status`
    );
    expect(output.files).toStrictEqual([{ key: "image", url: restored }]);
    expect(output.requestId).toBe("req-held");
  }, 10_000);

  it("resumes from a stored plan, naming the files as the original run would", async () => {
    const motif = client(
      fakeFetch((call) =>
        call.url.includes("/status")
          ? { data: { status: "COMPLETED" } }
          : { data: { image: { height: 10, url: "https://fal.media/r.png" } } }
      ).fetch
    );

    const original = motif
      .plan("restore", { image: IMAGE }, { dryRun: true })
      ._unsafeUnwrap();

    // A plan is JSON: stored when the run was accepted, read back after a restart.
    const stored = structuredClone(original);
    const resumed = await motif.resumePlan(stored, "req-stored");
    const output = resumed._unsafeUnwrap();

    expect(output.files).toStrictEqual([
      { key: "image", url: "https://fal.media/r.png" },
    ]);
    expect(output).toMatchObject({
      model: original.model,
      requestId: "req-stored",
      task: "restore",
    });
  }, 10_000);

  it("says fal has no record of a resumed request that answers 404", async () => {
    const motif = client(
      async () =>
        new Response('{"detail":"Request not found"}', {
          headers: { "content-type": "application/json" },
          status: 404,
        })
    );

    const original = motif
      .plan("restore", { image: IMAGE }, { dryRun: true })
      ._unsafeUnwrap();

    const resumed = await motif.resumePlan(original, "req-gone");
    const error = resumed._unsafeUnwrapErr();

    expect(error.code).toBe(REQUEST_NOT_FOUND);
    expect(error.status).toBe(404);
    expect(error.details).toMatchObject({ requestId: "req-gone" });
  });

  it("says a job fal reports failed is failed, not still running", async () => {
    const motif = client(
      fakeFetch(() => ({ data: { error: "out of memory", status: "FAILED" } }))
        .fetch
    );

    const original = motif
      .plan("restore", { image: IMAGE }, { dryRun: true })
      ._unsafeUnwrap();

    const resumed = await motif.resumePlan(original, "req-bad");
    const error = resumed._unsafeUnwrapErr();

    expect(error.message).toBe("out of memory");
    expect(error.details).toMatchObject({ jobFailed: true });
  });

  it("knows which runs go through the queue", () => {
    const motif = client(fakeFetch(() => ({ data: {} })).fetch);

    const sync = motif
      .plan(
        "erase",
        { image: IMAGE, model: "object-removal", prompt: "the car" },
        { dryRun: true }
      )
      ._unsafeUnwrap();

    const queued = motif
      .plan("restore", { image: IMAGE }, { dryRun: true })
      ._unsafeUnwrap();

    expect(runsQueued(sync, { onProgress: noop })).toBe(false);
    expect(runsQueued(sync, { onSubmitted: noop })).toBe(true);
    expect(runsQueued(queued, {})).toBe(true);
  });

  it("resumes an edit run at its app's queue path, not the edit route", async () => {
    // fal reads `google/nano-banana-3/edit` back at `google/nano-banana-3`;
    // the full route answers 405 (measured against fal, 2026-10-05).
    const { calls, fetch } = fakeFetch((call) => {
      if (call.url.includes("/status")) {
        return { data: { status: "COMPLETED" } };
      }

      return { data: { images: [{ url: "https://fal.media/files/b.png" }] } };
    });

    const result = await client(fetch).resume(
      "generate",
      { model: "banana3", prompt: "a flat lay", references: [IMAGE] },
      "req-edit"
    );

    expect(result.isOk()).toBe(true);
    expect(calls.map((call) => call.url)).toStrictEqual([
      "https://queue.fal.run/google/nano-banana-3/requests/req-edit/status?logs=1",
      "https://queue.fal.run/google/nano-banana-3/requests/req-edit",
    ]);
  }, 10_000);

  it("runs a queued tool through submit, status and result", async () => {
    const endpoint = FAL_TOOLS["topaz-restore"].endpoint;
    const restored = "https://fal.media/files/restored.png";

    const statuses = [
      { queue_position: 2, status: "IN_QUEUE" },
      { status: "COMPLETED" },
    ];

    const { calls, fetch } = fakeFetch((call) => {
      if (call.method === "POST") {
        return {
          data: {
            request_id: "req-q",
            response_url: `https://queue.fal.run/${endpoint}/requests/req-q`,
          },
        };
      }

      if (call.url.includes("/status")) {
        return { data: statuses.shift() };
      }

      return { data: { image: { height: 1000, url: restored, width: 1000 } } };
    });

    const progress: [string, number | undefined][] = [];

    const result = await client(fetch).restore({
      ephemeral: true,
      image: IMAGE,
      onProgress: (status, position) => {
        progress.push([status, position]);
      },
    });

    const output = result._unsafeUnwrap();

    expect(calls[0]?.url).toBe(`https://queue.fal.run/${endpoint}`);
    expect(calls[0]?.headers["X-Fal-Store-IO"]).toBe("0");
    expect(progress).toStrictEqual([
      ["queued", 2],
      ["completed", undefined],
    ]);
    expect(output.files).toStrictEqual([{ key: "image", url: restored }]);
    expect(output.requestId).toBe("req-q");
    expect(output.cost.basis).toBe("measured");
  }, 10_000);

  it("hands onProgress only the log lines fal wrote since the last poll", async () => {
    const endpoint = FAL_TOOLS["topaz-restore"].endpoint;

    const statuses = [
      {
        logs: [{ message: "loading", timestamp: "2026-11-01T10:00:00Z" }],
        status: "IN_PROGRESS",
      },
      {
        logs: [
          { message: "loading", timestamp: "2026-11-01T10:00:00Z" },
          { message: "denoising", timestamp: "2026-11-01T10:00:03Z" },
        ],
        status: "IN_PROGRESS",
      },
      {
        logs: [
          { message: "loading", timestamp: "2026-11-01T10:00:00Z" },
          { message: "denoising", timestamp: "2026-11-01T10:00:03Z" },
        ],
        status: "COMPLETED",
      },
    ];

    const { fetch } = fakeFetch((call) => {
      if (call.method === "POST") {
        return {
          data: {
            request_id: "req-l",
            response_url: `https://queue.fal.run/${endpoint}/requests/req-l`,
          },
        };
      }

      if (call.url.includes("/status")) {
        return { data: statuses.shift() };
      }

      return {
        data: {
          image: { height: 1000, url: "https://fal.media/f.png", width: 1000 },
        },
      };
    });

    const heard: (readonly string[] | undefined)[] = [];

    const result = await client(fetch).restore({
      image: IMAGE,
      onProgress: (_status, _position, logs) => {
        heard.push(logs?.map((line) => line.message));
      },
    });

    expect(result.isOk()).toBe(true);
    expect(heard).toStrictEqual([["loading"], ["denoising"], undefined]);
  }, 15_000);

  it("puts the rigged mesh first when a mesh run rigs", async () => {
    const endpoint = FAL_TOOLS["meshy-v7.5"].endpoint;
    const mesh = "https://fal.media/files/mesh.glb";
    const rigged = "https://fal.media/files/rigged.glb";

    const { fetch } = fakeFetch((call) => {
      if (call.method === "POST") {
        return {
          data: {
            request_id: "req-rig",
            response_url: `https://queue.fal.run/${endpoint}/requests/req-rig`,
          },
        };
      }

      if (call.url.includes("/status")) {
        return { data: { status: "COMPLETED" } };
      }

      return {
        data: {
          model_glb: { url: mesh },
          rigged_character_glb: { url: rigged },
        },
      };
    });

    const result = await client(fetch).mesh({ image: IMAGE, rig: true });

    const output = result._unsafeUnwrap();

    expect(output.files[0]).toStrictEqual({
      key: "rigged_character_glb",
      url: rigged,
    });
    expect(output.files[1]).toStrictEqual({ key: "model_glb", url: mesh });
  }, 10_000);

  it("merges params into a generation's sent body", async () => {
    const image = "https://fal.media/files/chair.png";

    const { calls, fetch } = fakeFetch(() => ({
      data: { images: [{ url: image }], seed: 7 },
    }));

    const result = await client(fetch).generate({
      model: "muse-image-2",
      params: { output_format: "webp" },
      prompt: "a red chair",
    });

    const output = result._unsafeUnwrap();

    expect(calls[0]?.url).toBe(
      `https://fal.run/${MODELS["muse-image-2"]?.endpoint}`
    );
    expect(calls[0]?.body).toMatchObject({
      prompt: "a red chair",
      output_format: "webp",
    });
    expect(output.files).toStrictEqual([{ key: "images", url: image }]);
    expect(output.data).toStrictEqual({ seed: 7 });
    expect(output.chosenBy).toBe("model");
  });
});
