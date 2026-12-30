import { describe, expect, it } from "vitest";

import robots from "@/app/robots";
import sitemap from "@/app/sitemap";

describe("Search discovery", () => {
  it("lists the homepage on Motif's domain", () => {
    expect(sitemap()).toStrictEqual([{ url: "https://motif-sdk.dev" }]);
  });

  it("advertises both the homepage and the separately built docs sitemap", () => {
    expect(robots().sitemap).toStrictEqual([
      "https://motif-sdk.dev/sitemap.xml",
      "https://motif-sdk.dev/docs/sitemap.xml",
    ]);
  });
});
