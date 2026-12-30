// The Task registry is data, so the only thing a test can hold is its shape: every ranked Model
// is a Model the SDK knows, no Task ranks the same Model twice, and generation and editing
// curate the same eligible Models.

import { describe, expect, it } from "vitest";

import { createMotif } from "../src/index";
import { modelProfile } from "../src/model-profile";
import { MODELS } from "../src/models";
import type {
  RankedModel,
  TaskDefinition,
  TaskId,
  TaskMode,
} from "../src/tasks";
import { TASK_IDS, TASKS } from "../src/tasks";
import { isFalToolId } from "../src/tools";

const entries: readonly (readonly [TaskId, TaskDefinition])[] = TASK_IDS.map(
  (task) => [task, TASKS[task]] as const
);

describe(TASKS, () => {
  it("matches TASK_IDS", () => {
    expect([...TASK_IDS]).toStrictEqual(Object.keys(TASKS));
  });

  it.each(entries)("%s ranks only known Models", (_task, definition) => {
    for (const { model } of definition.models) {
      expect(
        Object.hasOwn(MODELS, model) || isFalToolId(model),
        `${model} is neither a MODELS key nor a fal tool id`
      ).toBe(true);
    }
  });

  it.each(entries)("%s ranks each Model once per mode", (_task, definition) => {
    const ids = definition.models.map(
      ({ model, mode }) => `${model}|${mode ?? ""}`
    );

    expect(new Set(ids).size).toBe(ids.length);
  });

  it.each(entries)("%s has at least one Model", (_task, definition) => {
    expect(definition.models.length).toBeGreaterThan(0);
  });

  it.each(entries)(
    "%s lists every entry's mode in its modes",
    (_task, definition) => {
      const modes: readonly TaskMode[] = definition.modes ?? [];
      const modeIds = new Set(modes.map((mode: TaskMode): string => mode.id));

      for (const entry of definition.models) {
        if (entry.mode !== undefined) {
          expect(
            modeIds.has(entry.mode),
            `${entry.model} names mode ${entry.mode}, missing from modes`
          ).toBe(true);
        }
      }
    }
  );

  it.each(entries)(
    "%s has a ranked entry for every listed mode",
    (_task, definition) => {
      const models: readonly RankedModel[] = definition.models;
      const modes: readonly TaskMode[] = definition.modes ?? [];

      for (const mode of modes) {
        expect(
          models.some((entry: RankedModel): boolean => entry.mode === mode.id),
          `mode ${mode.id} has no ranked entry`
        ).toBe(true);
      }
    }
  );

  it.each(entries)(
    "%s requires only capabilities an entry also supports",
    (_task, definition) => {
      for (const entry of definition.models) {
        const capabilities = new Set<string>([
          ...(modelProfile(entry.model)?.capabilities ?? []),
          ...(entry.supports ?? []),
        ]);

        const requires: readonly string[] = entry.requires ?? [];

        for (const capability of requires) {
          expect(
            capabilities,
            `${entry.model} requires ${capability} but neither its profile nor supports lists it`
          ).toContain(capability);
        }
      }
    }
  );

  it("offers vary the same edit-capable choices as generate", () => {
    expect(
      TASKS.vary.models
        .map(({ model, tier }) => ({ model, tier }))
        .sort((a, b) => a.model.localeCompare(b.model))
    ).toStrictEqual(
      TASKS.generate.models
        .filter(({ model }) => MODELS[model]?.supportsEdit === true)
        .map(({ model, tier }) => ({ model, tier }))
        .sort((a, b) => a.model.localeCompare(b.model))
    );
  });

  it("refuses transparent: true with params.output_format jpeg and empty tool image_size objects", () => {
    const motif = createMotif();

    const opaqueGen = motif.plan(
      "generate",
      {
        model: "sunburst",
        params: { output_format: "jpeg" },
        prompt: "a pear",
        transparent: true,
      },
      { dryRun: true }
    );

    expect(opaqueGen.isErr() && opaqueGen.error.code).toBe("INVALID_OPTION");

    const opaqueTool = motif.plan(
      "upscale",
      {
        image: "https://example.com/a.png",
        model: "topaz-transparent",
        params: { output_format: "jpeg" },
        transparent: true,
      },
      { dryRun: true }
    );

    expect(opaqueTool.isErr() && opaqueTool.error.code).toBe("INVALID_OPTION");

    const badSize = motif.plan(
      "tile",
      {
        model: "ideogram-tiling",
        params: { image_size: {} },
        prompt: "oak",
      },
      { dryRun: true }
    );

    expect(badSize.isErr() && badSize.error.code).toBe("INVALID_OPTION");
  });
});
