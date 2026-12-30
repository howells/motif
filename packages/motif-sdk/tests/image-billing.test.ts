import { describe, expect, it } from "vitest";

import { createMotifImage } from "../src/image/index";
import { fakeImageModel, fakeResult } from "./image-fixtures";
import type { FakeCall } from "./image-fixtures";

function fixture(calls: FakeCall[]) {
  return createMotifImage(
    {},
    {
      resolveModel: () => fakeImageModel(),
      generateImage: async () => {
        await Promise.resolve();

        return fakeResult({
          calls: calls.flatMap((call) => fakeResult({}, call).calls),
        });
      },
    }
  );
}

describe("image client billing", () => {
  const request = { model: "fal-ai/birefnet/v2", prompt: "x", provider: "fal" };
  const measured = { headers: { "X-Fal-Billable-Units": "0.0005" } };

  it("passes usage through the real fal adapter without using its inference timer", async () => {
    const calls: string[] = [];

    const client = createMotifImage({
      fal: { apiKey: "test" },
      fetch: async (url, init) => {
        calls.push(url);
        await Promise.resolve();

        if (init.method === "POST") {
          return Response.json(
            {
              image: {
                url: "https://fal.run/fixture.png",
                content_type: "image/png",
              },
              timings: { inference: 42 },
            },
            { headers: { "x-fal-billable-units": "0.25" } }
          );
        }

        return new Response(
          new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
          {
            headers: { "content-type": "image/png" },
          }
        );
      },
    });

    const result = await client.generate(request);

    expect(result._unsafeUnwrap().cost).toMatchObject({
      billableUnits: 0.25,
      source: "billable-units",
      usd: 0.00014375,
    });
    expect(calls).toStrictEqual([
      "https://fal.run/fal-ai/birefnet/v2",
      "https://fal.run/fixture.png",
    ]);
  });

  it("keeps the tiny cost of actual compute units on the image subpath", async () => {
    const result = await fixture([measured]).generate(request);

    expect(result._unsafeUnwrap().cost).toStrictEqual({
      billableUnits: 0.0005,
      rate: { kind: "compute-second", usd: 0.000575 },
      source: "billable-units",
      usd: 0.000575 * 0.0005,
    });
  });

  it("keeps an explicit zero and does not count missing calls as free", async () => {
    const reported = {
      ...measured,
      providerMetadata: { fal: { images: [], usage: { cost: 0 } } },
    };

    const result = await fixture([reported]).generate(request);

    expect(result._unsafeUnwrap().cost).toStrictEqual({
      source: "provider-metadata",
      usd: 0,
    });

    const batch = await fixture([reported, measured, {}]).generate(request);

    expect(batch._unsafeUnwrap().cost).toStrictEqual({
      source: "unknown",
      usd: null,
      totals: { measured: 0.000575 * 0.0005, projected: 0, unknown: 1 },
    });

    const best = await fixture([measured, {}]).bestOfN({ ...request, n: 2 });

    expect(best._unsafeUnwrap().totalCostUsd).toBeNull();
    expect(best._unsafeUnwrap().costs).toStrictEqual({
      measured: 0.000575 * 0.001,
      projected: 0,
      unknown: 2,
    });
  });

  it("uses a dollar-denominated endpoint's header and estimates missing calls separately", async () => {
    const result = await fixture([measured]).generate({
      ...request,
      model: "google/nano-banana-3/edit",
    });

    expect(result._unsafeUnwrap().cost).toStrictEqual({
      source: "billable-units",
      usd: 0.0005,
    });

    const layers = await fixture([measured]).generate({
      ...request,
      model: "google/nano-banana-3/layer-decomposition",
    });

    expect(layers._unsafeUnwrap().cost).toStrictEqual({
      source: "billable-units",
      usd: 0.0005,
    });

    const split = await fixture([
      {
        providerMetadata: { fal: { images: [], cost: 0.04 } },
      },
      measured,
    ]).generate({ ...request, model: "meta/muse-image-2" });

    expect(split._unsafeUnwrap().cost).toStrictEqual({
      source: "table",
      usd: 0.05,
      totals: { measured: 0.04, projected: 0.01, unknown: 0 },
    });
  });
});
