// `resolveTask` is the only place a Model is chosen, so these cases pin the observable answer -
// the Model, which rule chose it, and how a caller would unblock a refusal - and never the
// internals that produce it.

import { describe, expect, it } from "vitest";

import { getLook, LOOKS } from "../src/creative";
import { MODELS } from "../src/models";
import type { TaskEnvironment } from "../src/resolve";
import {
  NO_MODEL_AVAILABLE,
  resolveTask,
  tierChangesChoice,
} from "../src/resolve";
import { TASK_IDS, TASKS, TIERS } from "../src/tasks";

const fal: TaskEnvironment = { keys: ["FAL_KEY"] };

describe("resolveTask ranking", () => {
  it.each(TIERS)("takes the first Model of the %s Tier", (tier) => {
    expect(resolveTask("generate", { tier }, fal)).toMatchObject({
      chosenBy: "ranking",
      model: TASKS.generate.models.find((entry) => entry.tier === tier)?.model,
      ok: true,
      tier,
    });
  });

  it("keeps quality transparency on fal", () => {
    expect(
      resolveTask("generate", { tier: "quality", transparent: true }, fal)
    ).toMatchObject({ ok: true });
  });

  it("honours the reference count a Model accepts", () => {
    expect(
      resolveTask("generate", { references: 14, tier: "balanced" }, fal)
    ).toMatchObject({ ok: true });
    expect(
      resolveTask("generate", { references: 20, tier: "balanced" }, fal)
    ).toMatchObject({
      blockedBy: "references",
      error: NO_MODEL_AVAILABLE,
      ok: false,
      unblockedBy: ["option"],
    });
  });

  it("chooses a mask-capable Model for a mask request", () => {
    const result = resolveTask(
      "generate",
      { mask: true, tier: "balanced" },
      fal
    );
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(MODELS[result.model]?.supportsMaskImage).toBe(true);
    }
  });
});

describe("curated generation and editing", () => {
  it("uses the editing order for a generation with References", () => {
    const edited = resolveTask("vary", { source: "image", tier: "fast" }, fal);
    expect(edited.ok).toBe(true);
    expect(
      resolveTask("generate", { references: 1, tier: "fast" }, fal)
    ).toMatchObject({ model: edited.ok ? edited.model : undefined, ok: true });
  });
});

describe("resolveTask precedence", () => {
  it("lets a Look fix the Model and ignore the Tier", () => {
    expect(
      resolveTask("generate", { look: "editorial", tier: "fast" }, fal)
    ).toMatchObject({
      chosenBy: "look",
      model: getLook("editorial")?.model,
      ok: true,
      tier: "fast",
    });
  });

  it("lets an explicit Model beat a Look and a pin", () => {
    expect(
      resolveTask(
        "generate",
        { look: "editorial", model: "seedream5-lite" },
        { keys: ["FAL_KEY"], pins: { generate: "ideogram4" } }
      )
    ).toMatchObject({ chosenBy: "model", model: "seedream5-lite", ok: true });
  });

  it("takes a pin when nothing more explicit is given", () => {
    expect(
      resolveTask(
        "generate",
        {},
        { keys: ["FAL_KEY"], pins: { generate: "seedream5-lite" } }
      )
    ).toMatchObject({ chosenBy: "pin", model: "seedream5-lite", ok: true });
  });
});

describe("resolveTask refusals", () => {
  it("fails an explicit Model that needs a key the environment lacks", () => {
    expect(
      resolveTask("generate", { model: "sunburst" }, { keys: [] })
    ).toMatchObject({
      blockedBy: "key",
      missingKey: "FAL_KEY",
      ok: false,
      unblockedBy: ["key"],
    });
  });

  it("fails an explicit Model the Task does not rank", () => {
    const result = resolveTask("generate", { model: "topaz-image" }, fal);
    expect(result).toMatchObject({
      blockedBy: "unknown-model",
      ok: false,
      unblockedBy: ["model"],
    });
  });

  it("fails a pin that cannot do what the request asks", () => {
    expect(
      resolveTask(
        "generate",
        { mask: true },
        { keys: ["FAL_KEY"], pins: { generate: "recraft41" } }
      )
    ).toMatchObject({
      blockedBy: "mask",
      ok: false,
      unblockedBy: ["model", "option"],
    });
  });

  it("fails every Task without FAL_KEY", () => {
    expect(resolveTask("generate", {}, { keys: [] })).toMatchObject({
      blockedBy: "key",
      missingKey: "FAL_KEY",
      ok: false,
      unblockedBy: ["key"],
    });
  });

  it("refuses a video Source on an image-only Task", () => {
    expect(resolveTask("generate", { source: "video" }, fal)).toMatchObject({
      blockedBy: "video",
      ok: false,
    });
  });
});

describe("Tier and Source", () => {
  it.each(TIERS)("cuts out video at the %s Tier", (tier) => {
    expect(resolveTask("cutout", { source: "video", tier }, fal)).toMatchObject(
      {
        ok: true,
        tier,
      }
    );
  });

  it("reports whether the Tier changes the choice", () => {
    expect(tierChangesChoice("cutout", { source: "video" }, fal)).toBe(false);
    expect(tierChangesChoice("generate", {}, fal)).toBe(true);
  });

  it.each(
    TASK_IDS.flatMap((task) => TIERS.map((tier) => [task, tier] as const))
  )("resolves %s at the %s Tier with an empty request", (task, tier) => {
    const source = task === "generate" || task === "vary" ? undefined : "image";
    expect(resolveTask(task, { source, tier }, fal).ok).toBe(true);
  });
});

describe("modes and required inputs", () => {
  it("resolves a plain erase and an erase with a mask to different Models", () => {
    const plain = resolveTask("erase", { source: "image" }, fal);
    const masked = resolveTask("erase", { mask: true }, fal);
    expect(plain.ok && masked.ok).toBe(true);
    expect(plain.ok && masked.ok && plain.model !== masked.model).toBe(true);
  });

  it("resolves erase mode text to text-removal", () => {
    expect(resolveTask("erase", { mode: "text" }, fal)).toMatchObject({
      model: "text-removal",
      ok: true,
    });
  });

  it("refuses erase mode with unless a mask is given, then resolves to bria-genfill", () => {
    expect(resolveTask("erase", { mode: "with" }, fal)).toMatchObject({
      blockedBy: "mask",
      ok: false,
      unblockedBy: ["input"],
    });
    expect(
      resolveTask("erase", { mask: true, mode: "with" }, fal)
    ).toMatchObject({ model: "bria-genfill", ok: true });
  });

  it("refuses an unknown erase mode", () => {
    expect(resolveTask("erase", { mode: "sky" }, fal)).toMatchObject({
      blockedBy: "mode",
      ok: false,
      unblockedBy: ["option"],
    });
  });

  it("refuses an explicit Model that requires a mask the request lacks", () => {
    expect(resolveTask("erase", { model: "bria-eraser" }, fal)).toMatchObject({
      blockedBy: "mask",
      ok: false,
      unblockedBy: ["input"],
    });
  });

  it("refuses an explicit Model given a mode it does not serve", () => {
    expect(
      resolveTask(
        "map",
        { model: "marigold-depth", mode: "pose", source: "image" },
        fal
      )
    ).toMatchObject({
      blockedBy: "unknown-model",
      ok: false,
      unblockedBy: ["model", "option"],
    });
  });

  it("refuses an explicit Model paired with an unknown mode", () => {
    expect(
      resolveTask("erase", { model: "object-removal", mode: "bogus" }, fal)
    ).toMatchObject({ blockedBy: "mode", ok: false });
  });

  it("resolves upscale transparency to topaz-transparent, and video to topaz-video", () => {
    expect(resolveTask("upscale", { transparent: true }, fal)).toMatchObject({
      model: "topaz-transparent",
      ok: true,
    });
    expect(resolveTask("upscale", { source: "video" }, fal)).toMatchObject({
      model: "topaz-video",
      ok: true,
    });
  });

  it("resolves a mode at its own Tier ranking", () => {
    const fast = resolveTask("map", { mode: "edges", tier: "fast" }, fal);
    const quality = resolveTask("map", { mode: "edges", tier: "quality" }, fal);
    expect(fast).toMatchObject({ ok: true, tier: "fast" });
    expect(quality).toMatchObject({ ok: true, tier: "quality" });
  });

  it("resolves segment mode rle on video to sam3-video-rle", () => {
    expect(
      resolveTask("segment", { mode: "rle", source: "video" }, fal)
    ).toMatchObject({ model: "sam3-video-rle", ok: true });
  });

  it("says when the Tier never changes a Task's single Model", () => {
    expect(tierChangesChoice("try-on", { source: "image" }, fal)).toBe(false);
    expect(tierChangesChoice("restyle", { source: "image" }, fal)).toBe(true);
  });

  it("resolves reframe mode margin to flux-outpaint", () => {
    expect(resolveTask("reframe", { mode: "margin" }, fal)).toMatchObject({
      model: "flux-outpaint",
      ok: true,
    });
  });

  it("lets a mode-specific pin fall through to the ranking when it doesn't serve that mode", () => {
    expect(
      resolveTask(
        "map",
        { mode: "pose" },
        { keys: ["FAL_KEY"], pins: { map: "marigold-depth" } }
      )
    ).toMatchObject({ chosenBy: "ranking", model: "dwpose", ok: true });
  });

  it("lets a mode-specific pin fall through to the ranking for the plain job, and win for its own mode", () => {
    const pinned: TaskEnvironment = {
      keys: ["FAL_KEY"],
      pins: { erase: "text-removal" },
    };
    expect(resolveTask("erase", {}, pinned)).toMatchObject({
      chosenBy: "ranking",
      model: "object-removal",
      ok: true,
    });
    expect(resolveTask("erase", { mode: "text" }, pinned)).toMatchObject({
      chosenBy: "pin",
      model: "text-removal",
      ok: true,
    });
  });

  it("ignores a Look on a Task a Look cannot fix", () => {
    expect(resolveTask("erase", { look: "editorial" }, fal)).toMatchObject({
      chosenBy: "ranking",
      model: "object-removal",
      ok: true,
    });
  });
});

describe("fixed Models that do not fit the request", () => {
  it("fails a pin the Task does not know", () => {
    const result = resolveTask(
      "erase",
      { source: "image" },
      { keys: ["FAL_KEY"], pins: { erase: "banana" } }
    );
    expect(result).toMatchObject({ blockedBy: "unknown-model", ok: false });
  });

  it("reports a missing key before a missing input", () => {
    const result = resolveTask("erase", { source: "image" }, { keys: [] });
    expect(result).toMatchObject({
      blockedBy: "key",
      missingKey: "FAL_KEY",
      ok: false,
      unblockedBy: ["key"],
    });
  });

  /** Every house look's Model can edit, so vary honours all nine. The
   * fall-through for a Look whose Model a Task does not offer still exists in
   * resolveTask; no look reaches it now. */
  it("honours every Look on vary", () => {
    for (const look of LOOKS) {
      expect(
        resolveTask("vary", { look: look.id, references: 1 }, fal),
        look.id
      ).toMatchObject({ chosenBy: "look", model: look.model, ok: true });
    }
  });
});

describe("a refusal says what the Model takes", () => {
  const refusal = (
    request: Parameters<typeof resolveTask>[1],
    model: string
  ) => {
    const result = resolveTask("generate", request, {
      ...fal,
      pins: { generate: model },
    });
    return result.ok ? undefined : result;
  };

  it("says a Model with no resolution setting has a fixed size", () => {
    expect(refusal({ resolution: "2K" }, "flux2-pro")?.message).toBe(
      "flux2-pro (pin) takes no resolution setting, so its size is fixed; drop the resolution."
    );
    expect(refusal({ resolution: "2K" }, "muse-image-2")?.message).toContain(
      "takes no resolution setting"
    );
  });

  it("lists the resolutions a Model takes", () => {
    const refused = refusal({ resolution: "8K" }, "banana");

    expect(refused?.message).toMatch(/cannot do resolution 8K; it takes .*2K/);
    expect(refused?.accepts).toContain("2K");
  });

  it("lists the output formats a Model returns, and says when it takes none", () => {
    expect(refusal({ outputFormat: "gif" }, "banana")?.message).toBe(
      "banana (pin) cannot return gif; it returns jpeg, png, webp."
    );
    expect(refusal({ outputFormat: "webp" }, "seedream5")?.message).toBe(
      "seedream5 (pin) takes no output format setting; drop the output format."
    );
  });

  it("says a one-image Model makes at most one", () => {
    const refused = refusal({ count: 2 }, "flux2-pro");

    expect(refused?.message).toBe(
      "flux2-pro (pin) cannot make 2 images; it makes at most 1."
    );
    expect(refused?.limit).toBe(1);
  });
});
