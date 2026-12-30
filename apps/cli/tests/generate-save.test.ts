import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { MotifConfig } from "../src/utils/config";

/**
 * Regression coverage for the generate save flow.
 *
 * fal can return a different image format than the requested output filename
 * implies; `downloadImage` corrects the extension and returns the path it
 * actually wrote. Every consumer after the download must use that actual
 * path — most importantly the post-save viewer open, which previously
 * received the stale requested path, threw "Image not found", and turned a
 * successful (billed) generation into a failure exit 5.
 */

/** Answer queue submission, status and result with one generated image. */
function stubFal(url: string): void {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
      const requestUrl =
        input instanceof Request ? input.url : input.toString();

      const body =
        init?.method === "POST"
          ? { request_id: "save-test-request" }
          : requestUrl.includes("/status")
            ? { status: "COMPLETED" }
            : { images: [{ url }] };

      return new Response(JSON.stringify(body), {
        headers: { "content-type": "application/json" },
        status: 200,
      });
    })
  );
}

vi.mock(import("../src/utils/image"), async (importActual) => {
  const actual = await importActual<typeof import("../src/utils/image")>();

  return {
    ...actual,
    downloadImage: vi.fn(),
    getFileSize: vi.fn(),
    getImageDimensions: vi.fn(),
    openImage: vi.fn(),
  };
});

const originalHome = process.env.HOME;
const originalUserProfile = process.env.USERPROFILE;

let home: string;

beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), "motif-generate-save-"));
  process.env.HOME = home;
  process.env.USERPROFILE = home;
  vi.resetModules();
});

afterEach(() => {
  rmSync(home, { force: true, recursive: true });
  process.env.HOME = originalHome;
  process.env.USERPROFILE = originalUserProfile;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const config: MotifConfig = {
  // Placeholder: fetch is stubbed, but the client needs a key to run.
  apiKey: "test-key",
  defaultAspect: "1:1",
  defaultResolution: "2K",
  tasks: { generate: { model: "banana3" } },
};

describe("generateImage save flow", () => {
  it("opens and reports the actual saved path when the download corrects the extension", async () => {
    const image = await import("../src/utils/image");
    const { generateImage } = await import("../src/commands/generate");

    const requestedPath = resolve("generated.png");
    const actualPath = resolve("generated.jpg");

    stubFal("https://example.com/out");
    vi.mocked(image.downloadImage).mockResolvedValue(actualPath);
    vi.mocked(image.getImageDimensions).mockResolvedValue({
      height: 16,
      width: 16,
    });
    vi.mocked(image.getFileSize).mockReturnValue("1.0KB");

    const written: string[] = [];

    const stdoutSpy = vi
      .spyOn(process.stdout, "write")
      .mockImplementation((chunk) => {
        written.push(String(chunk));

        return true;
      });

    await generateImage(
      "a red circle on white",
      { open: true, output: "generated.png" },
      null,
      config,
      { format: "json", sanitize: true }
    );

    expect(image.downloadImage).toHaveBeenCalledWith(
      "https://example.com/out",
      requestedPath
    );

    // The regression: the viewer must open the path that was actually
    // written (.jpg), not the requested one (.png).
    expect(image.openImage).toHaveBeenCalledExactlyOnceWith(actualPath);

    // The structured result must also report the actual path.
    stdoutSpy.mockRestore();
    const jsonLine = written.find((chunk) => chunk.trimStart().startsWith("{"));

    expect(jsonLine).toBeDefined();

    const payload: unknown = JSON.parse(jsonLine ?? "{}");

    expect(payload).toMatchObject({
      command: "generate",
      images: [{ path: actualPath }],
    });
  });

  /**
   * The provider-hosted URL must survive into the structured result.
   *
   * Callers that cannot read a local file — design tools, previews, anything
   * that has to fetch the image itself — depend on this field. Dropping it is
   * silent: the generation still succeeds and the JSON still parses, so
   * nothing fails until someone downstream has an image they cannot reach.
   */
  it("reports the provider-hosted URL alongside the local path", async () => {
    const image = await import("../src/utils/image");
    const { generateImage } = await import("../src/commands/generate");

    const remoteUrl = "https://v3.fal.media/files/b/abc123/out.png";
    const actualPath = resolve("hosted.png");

    stubFal(remoteUrl);
    vi.mocked(image.downloadImage).mockResolvedValue(actualPath);
    vi.mocked(image.getImageDimensions).mockResolvedValue({
      height: 16,
      width: 16,
    });
    vi.mocked(image.getFileSize).mockReturnValue("1.0KB");

    const written: string[] = [];

    const stdoutSpy = vi
      .spyOn(process.stdout, "write")
      .mockImplementation((chunk) => {
        written.push(String(chunk));

        return true;
      });

    await generateImage(
      "a blue square on white",
      { lens: "85mm", output: "hosted.png", shot: "overhead" },
      null,
      config,
      { format: "json", sanitize: true }
    );

    stdoutSpy.mockRestore();
    const jsonLine = written.find((chunk) => chunk.trimStart().startsWith("{"));

    expect(jsonLine).toBeDefined();

    const payload: unknown = JSON.parse(jsonLine ?? "{}");

    expect(payload).toMatchObject({
      images: [{ path: actualPath, remoteUrl }],
    });

    const { loadHistory } = await import("../src/utils/config");
    const history = await loadHistory();

    expect(history.generations.at(-1)).toMatchObject({
      lens: "85mm",
      output: actualPath,
      shot: "overhead",
    });
  });
});
