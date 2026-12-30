import { describe, expect, it } from "vitest";

import robots from "@/app/robots";
import sitemap from "@/app/sitemap";
import { HOME } from "@/lib/site/home/content";
import { entryWithId } from "@/lib/site/home/lookup";
import { MAKE } from "@/lib/site/home/make";

describe("Search discovery", () => {
  it("lists the homepage and checker on Motif's domain", () => {
    expect(sitemap()).toStrictEqual([
      { url: "https://motif-sdk.dev" },
      { url: "https://motif-sdk.dev/seamless-texture-checker" },
    ]);
  });

  it("links to the checker from the travertine example and keeps the guide address", () => {
    const texture = entryWithId(MAKE, "seamless-textures");

    expect(texture.command.docs).toBe("/docs/commands/tile");
    expect(texture.link?.href).toBe("/seamless-texture-checker");
    expect(HOME.close.links.some((link) => link.href === "/docs/agents")).toBe(
      true
    );
  });

  it("advertises both the homepage and the separately built docs sitemap", () => {
    expect(robots().sitemap).toStrictEqual([
      "https://motif-sdk.dev/sitemap.xml",
      "https://motif-sdk.dev/docs/sitemap.xml",
    ]);
  });
});
