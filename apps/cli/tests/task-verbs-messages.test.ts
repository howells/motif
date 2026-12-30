import { describe, expect, it } from "vitest";

import { MODELS } from "../../../packages/motif-sdk/src/models";
import { FAL_TOOLS } from "../../../packages/motif-sdk/src/tools";
import { TASK_VERBS } from "../src/commands/verbs/task-verbs";
import { withoutEndpoints } from "../src/utils/task-model";
import { runMotifIn } from "./cli-env";
import {
  expectNoModelNames,
  SOURCE,
  tempHome,
  withSource,
} from "./task-verbs-fixtures";

describe("TASK_FAILED messages", () => {
  it("names the Task instead of a fal endpoint", () => {
    expect(
      withoutEndpoints(
        "Cannot access application fal-ai/flux-2-pro",
        "generate"
      )
    ).toBe("Cannot access application generate");
    expect(withoutEndpoints("Rate limited", "upscale")).toBe("Rate limited");
  });

  it("replaces every endpoint a Model or tool routes to", () => {
    const endpoints = [
      ...Object.values(MODELS).map((model) => model.endpoint),
      ...Object.values(FAL_TOOLS).map((tool) => tool.endpoint),
    ];

    for (const endpoint of endpoints) {
      expect(withoutEndpoints(`Cannot access ${endpoint}.`, "task")).toBe(
        "Cannot access task."
      );
    }
  });

  it("keeps MIME types, URLs, paths and and/or", () => {
    const message =
      "Expected image/png and/or video/mp4 at https://fal.ai/models/fal-ai/x or /tmp/a-1/b";

    expect(withoutEndpoints(message, "task")).toBe(message);
  });

  it("keeps relative paths and body keys", () => {
    const message =
      "Could not write out-1/a.png from packages/motif-sdk/src at body/image_urls/0";

    expect(withoutEndpoints(message, "task")).toBe(message);
  });
});

describe("no model names in human output", () => {
  it("keeps them out of --help", async () => {
    const result = await runMotifIn(tempHome(), ["--help"]);

    expect(result.code).toBe(0);

    expectNoModelNames(result.stdout, "--help");
  });

  it.each([...TASK_VERBS.map((definition) => definition.command), "vary"])(
    "keeps them out of %s --help",
    async (command) => {
      const result = await runMotifIn(tempHome(), [command, "--help"]);

      expect(result.code).toBe(0);

      expectNoModelNames(result.stdout, `${command} --help`);
    }
  );

  it.each([
    ["a cat", "-m", "muse-image-2"],
    ["erase", "the car", SOURCE],
    ["upscale", SOURCE],
    ["segment", "the chair", SOURCE],
    ["relight", SOURCE, "--mood", "dawn"],
    ["restyle", SOURCE, "--like", SOURCE],
    ["try-on", SOURCE, "--garment", SOURCE],
    ["mesh", SOURCE, "--objects", "chair"],
  ])("keeps them out of the human dry run of %j", async (...args) => {
    const home = tempHome();

    const result = await runMotifIn(home, [
      ...withSource(args, home),
      "--dry-run",
      "--format",
      "human",
    ]);

    expect(result.code).toBe(0);

    expectNoModelNames(result.stdout, args.join(" "));
  });
});
