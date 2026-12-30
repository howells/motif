import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { cleanup, render } from "ink-testing-library";
import { createElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/** Drive the real Studio app with an in-memory terminal and a temporary HOME. */
const DOWN = "\u001B[B";
const UP = "\u001B[A";
const LEFT = "\u001B[D";
const RIGHT = "\u001B[C";
const ENTER = "\r";

const originalHome = process.env.HOME;
const originalUserProfile = process.env.USERPROFILE;

let home: string;
let motifDir: string;

beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), "motif-studio-"));
  motifDir = join(home, ".motif");
  mkdirSync(motifDir, { recursive: true });
  process.env.HOME = home;
  process.env.USERPROFILE = home;
  vi.resetModules();
});

afterEach(() => {
  cleanup();
  rmSync(home, { force: true, recursive: true });
  process.env.HOME = originalHome;
  process.env.USERPROFILE = originalUserProfile;
});

const DEADLINE_MS = 15_000;

// Ink wraps the error message after the path, which varies with the temporary HOME.
function showsInvalidJson(frame: string): boolean {
  return /not\s+valid\s+JSON/.test(frame);
}

/** Lets ink attach the effects (its input handlers) of what it just rendered. */
async function flushEffects(): Promise<void> {
  for (let round = 0; round < 3; round++) {
    await new Promise((resolve) => {
      setImmediate(resolve);
    });
  }
}

/**
 * Polls until the condition is met, then lets the render's effects run so the
 * next key reaches the new screen's handlers. A loaded machine only makes this
 * slower, never wrong.
 */
async function waitFor(
  what: string,
  condition: () => boolean,
  deadlineMs = DEADLINE_MS
): Promise<void> {
  const end = Date.now() + deadlineMs;

  while (!condition()) {
    if (Date.now() > end) {
      throw new Error(`timed out waiting for ${what}`);
    }

    await new Promise((resolve) => {
      setTimeout(resolve, 10);
    });
  }

  await flushEffects();
}

async function startStudio(configOverride: Record<string, unknown> = {}) {
  const { loadConfig, loadHistory } = await import("../src/utils/config");
  const { App } = await import("../src/studio/app");
  const config = { ...(await loadConfig()), ...configOverride };
  const history = await loadHistory();

  const instance = render(createElement(App, { config, history }));
  const { stdin, stdout } = instance;

  await waitFor("the first frame", () => stdout.frames.length > 0);

  return {
    frame: () => stdout.frames.at(-1) ?? "",
    /** Types each key and waits for ink to render a frame in response. */
    async press(...keys: string[]) {
      for (const key of keys) {
        const before = stdout.frames.length;
        stdin.write(key);
        await waitFor(
          `a frame after key ${JSON.stringify(key)}`,
          () => stdout.frames.length > before
        );
      }
    },
    async waitForFrame(what: string, test: (frame: string) => boolean) {
      await waitFor(what, () => test(stdout.frames.at(-1) ?? ""));
    },
    stop: () => {
      instance.unmount();
    },
  };
}

/** Home to Settings, then down to "Default resolution". */
const OPEN_SETTINGS_RESOLUTION = [DOWN, DOWN, DOWN, ENTER, DOWN];

describe("Studio settings", () => {
  it("saves only the edited key, not the project-local values merged into the config", async () => {
    const path = join(motifDir, "config.json");
    writeFileSync(path, '{"apiKey":"global-key-12345678"}');
    const studio = await startStudio({ apiKey: "project-local-key-9999" });

    await studio.press(...OPEN_SETTINGS_RESOLUTION, ENTER, "s");
    await waitFor("the save to reach the file", () =>
      readFileSync(path, "utf-8").includes("defaultResolution")
    );
    studio.stop();

    expect(JSON.parse(readFileSync(path, "utf-8"))).toStrictEqual({
      apiKey: "global-key-12345678",
      defaultResolution: "4K",
    });
  });

  it("gives the screens the saved config without a restart", async () => {
    const studio = await startStudio();

    await studio.press(...OPEN_SETTINGS_RESOLUTION, ENTER, "s");
    await studio.waitForFrame("the Home screen after saving", (frame) =>
      frame.includes("Make an image from a prompt")
    );
    await studio.press(DOWN, DOWN, DOWN, ENTER);
    await studio.waitForFrame("Settings showing the saved value", (frame) =>
      /Default resolution\s+4K/.test(frame)
    );
    studio.stop();
  });

  it("shows a failed save in the error banner and leaves the file", async () => {
    const path = join(motifDir, "config.json");
    const studio = await startStudio();
    writeFileSync(path, "{broken");

    await studio.press(...OPEN_SETTINGS_RESOLUTION, ENTER, "s");
    await studio.waitForFrame("the error banner", showsInvalidJson);

    expect(studio.frame()).toContain("✗");
    expect(studio.frame()).toContain("Settings");

    studio.stop();

    expect(readFileSync(path, "utf-8")).toBe("{broken");
  });

  it("stays on the image list, with the error shown, when the chosen image cannot be read", async () => {
    const missing = join(home, "gone.png");
    writeFileSync(
      join(motifDir, "history.json"),
      JSON.stringify({
        generations: [
          {
            aspect: "1:1",
            cost: null,
            id: "g1",
            model: "banana3",
            output: missing,
            prompt: "a cat",
            resolution: "1K",
            timestamp: "2026-01-01T00:00:00.000Z",
          },
        ],
        lastSessionDate: new Date().toISOString().split("T")[0],
        totalCost: {
          allTime: 0,
          session: 0,
          today: 0,
          unknown: { allTime: 0, session: 0, today: 0 },
        },
      })
    );
    const studio = await startStudio();

    await studio.press(DOWN, ENTER);
    await studio.waitForFrame("the image list", (frame) =>
      frame.includes("Choose an image")
    );
    await studio.press(ENTER);
    await studio.waitForFrame("the error banner", (frame) =>
      frame.includes("gone.png")
    );

    expect(studio.frame()).toContain("Choose an image");
    expect(studio.frame()).not.toContain("Checking cost");

    studio.stop();
  });

  it("shows a history it cannot read in the error banner when Edit opens", async () => {
    const studio = await startStudio();
    writeFileSync(join(motifDir, "history.json"), "{broken");

    await studio.press(DOWN, ENTER);
    await studio.waitForFrame("the error banner", showsInvalidJson);

    expect(studio.frame()).toContain("✗");

    studio.stop();
  });

  it("starts without an API key", async () => {
    const studio = await startStudio();

    expect(studio.frame()).toContain("Generate");

    studio.stop();
  });
});

describe("Studio navigation", () => {
  it("keeps the custom tier, aspect and resolution through review", async () => {
    const studio = await startStudio();

    await studio.press(ENTER, "A ceramic bowl", ENTER, "\t");

    expect(studio.frame()).toContain("Speed or quality");

    await studio.press(DOWN, ENTER);

    expect(studio.frame()).toContain("Aspect ratio");

    await studio.press(RIGHT, RIGHT, ENTER);

    expect(studio.frame()).toContain("Resolution");

    await studio.press(DOWN, ENTER);

    expect(studio.frame()).toMatch(
      /Review.*Tier: balanced.*Aspect: 4:3.*Resolution: 1K.*Cost:/s
    );

    await studio.press("n");

    expect(studio.frame()).toContain("Make an image from a prompt");

    studio.stop();
  });

  it("keeps the cursor on the right image across full and partial pages", async () => {
    const { addGenerations } = await import("../src/utils/config");
    await addGenerations(
      Array.from({ length: 10 }, (_, i) => ({
        aspect: "1:1" as const,
        cost: null,
        id: String(i),
        model: "banana3",
        output: `image-${i}.png`,
        prompt: `Image ${i}`,
        resolution: "1K" as const,
        timestamp: "2026-01-01T00:00:00.000Z",
      }))
    );
    const studio = await startStudio();

    await studio.press(DOWN, DOWN, ENTER, RIGHT);

    expect(studio.frame()).toMatch(/◆ Image 1.*Page 2\/2/s);

    await studio.press(UP);

    expect(studio.frame()).toContain("Page 1/2");
    expect(studio.frame()).toContain("◆ Image 2");

    await studio.press(DOWN, DOWN);

    expect(studio.frame()).toContain("◆ Image 0");

    await studio.press(LEFT);

    expect(studio.frame()).toContain("◆ Image 9");

    studio.stop();
  });

  it("previews a preset, edits the aspect ratio and cancels without generating", async () => {
    const studio = await startStudio();
    await studio.press(ENTER, "A ceramic bowl", ENTER, ENTER);

    expect(studio.frame()).toMatch(/Review.*Aspect: 1:1.*Cost:/s);

    await studio.press(DOWN, ENTER, DOWN, ENTER);

    expect(studio.frame()).toContain("◆ Aspect: 4:3");

    await studio.press("n");

    expect(studio.frame()).toContain("Make an image from a prompt");

    studio.stop();
  });
});
