/**
 * Save generated images to disk and record them in history.
 *
 * Shared by generate and vary. fal returns URLs to download, or data URLs
 * whose bytes are written directly. Either way the saved paths are the ones
 * actually written, which can differ from the requested path when the
 * extension is corrected.
 */

import { resolve } from "node:path";

import type {
  AspectRatio,
  MotifClient,
  Resolution,
  TaskFile,
} from "@howells/motif-sdk";
import chalk from "chalk";

import { hasTransparentPixels, TransparencyMissingError } from "../utils/alpha";
import { addGenerations, newGeneration } from "../utils/config";
import { exitForErrorCode, recordingFailure } from "../utils/errors";
import type { RecordingFailure } from "../utils/errors";
import { decodeDataUrl, indexedOutputPath } from "../utils/image";
import { emitError, isStructured } from "../utils/output";
import type { OutputFormat } from "../utils/output";
import { saveFiles } from "../utils/output-files";
import type { FailedFile } from "../utils/output-files";
import { hasText } from "../utils/text";

export interface SavedImage {
  height?: number;
  path: string;
  /**
   * The provider-hosted URL the image was downloaded from.
   *
   * Kept so callers that need an HTTPS source — design tools, previews, anything
   * that cannot read a local file — do not have to re-upload an image that is
   * already served somewhere. Absent once the provider expires it, so treat it
   * as a convenience rather than durable storage.
   */
  remoteUrl?: string;
  size: string;
  width?: number;
}

/** What history records about the run, plus save-time checks. */
export interface SaveMeta {
  aspect: AspectRatio;
  /** Per-image USD from the plan, or null when unknown. */
  costPerImage: number | null;
  editPaths?: string[];
  lens?: string;
  look?: string;
  model: string;
  mood?: string;
  prompt: string;
  shot?: string;
  /** Check every saved file for transparent pixels before recording it. */
  requireTransparency?: boolean;
  resolution: Resolution;
}

export interface SaveResult {
  cost: number | null;
  /**
   * Returned files that could not be written; present only when some failed.
   * The caller reports them after the result.
   */
  failed?: FailedFile[];
  /**
   * Why history was not written although the files were: set only when the
   * history file could not be used. The caller reports the result, then calls
   * `exitIfNotRecorded` with it.
   */
  historyFailure?: RecordingFailure;
  historyRecorded: boolean;
  /** The last history entry's id; absent when no file was saved. */
  id?: string;
  images: SavedImage[];
  timestamp: string;
}

/** Throw when a transparent run saved any image with no transparent pixels. */
async function assertTransparent(paths: string[]): Promise<void> {
  const checks = await Promise.all(
    paths.map(async (path) => ({
      ok: await hasTransparentPixels(path),
      path: resolve(path),
    }))
  );
  const opaque = checks.filter((check) => !check.ok).map((check) => check.path);
  if (opaque.length > 0) {
    throw new TransparencyMissingError(opaque);
  }
}

/**
 * Write a run's files, check transparency if asked, and build, and optionally
 * record, one history entry per file. Prints and opens nothing: each caller
 * reports in its own format.
 */
export async function saveGeneratedImages(
  files: readonly TaskFile[],
  outputPath: string,
  meta: SaveMeta,
  historyRecorded = true
): Promise<SaveResult> {
  const { failed, written } = await saveFiles(files, {
    // The files that came back decide the names, never the count asked for.
    paths: files.map((_, i) =>
      files.length > 1 ? indexedOutputPath(outputPath, i) : outputPath
    ),
  });

  if (meta.requireTransparency === true) {
    await assertTransparent(written.map((file) => file.path));
  }

  const now = new Date().toISOString();
  const firstEditPath = meta.editPaths?.[0];
  const editedFrom = hasText(firstEditPath)
    ? resolve(firstEditPath)
    : undefined;
  const generations = written.map((file) =>
    newGeneration({
      aspect: meta.aspect,
      cost: meta.costPerImage,
      editedFrom,
      lens: meta.lens,
      look: meta.look,
      model: meta.model,
      mood: meta.mood,
      output: file.path,
      prompt: meta.prompt,
      shot: meta.shot,
      resolution: meta.resolution,
      timestamp: now,
    })
  );
  const historyFailure = historyRecorded
    ? await recordingFailure(async () => {
        await addGenerations(generations);
      })
    : undefined;

  // The run billed every returned file, saved or not.
  const cost =
    meta.costPerImage === null ? null : meta.costPerImage * files.length;
  const lastGen = generations.at(-1);
  return {
    cost,
    ...(failed.length > 0 && { failed }),
    historyFailure,
    historyRecorded: historyRecorded && historyFailure === undefined,
    id: lastGen?.id,
    images: written.map((file, i): SavedImage => {
      const url = files[i]?.url;
      return {
        height: file.height,
        path: file.path,
        remoteUrl:
          url === undefined || decodeDataUrl(url) !== null ? undefined : url,
        size: file.size,
        width: file.width,
      };
    }),
    timestamp: lastGen?.timestamp ?? now,
  };
}

/** Delete fal's stored payloads once an ephemeral run has saved locally. */
export async function deleteEphemeralPayloads(
  client: MotifClient,
  requestId: string | undefined,
  format: OutputFormat
): Promise<{ payloadDeleteError?: string; payloadsDeleted: boolean }> {
  if (!hasText(requestId)) {
    return {
      payloadDeleteError: "fal response did not include a request_id",
      payloadsDeleted: false,
    };
  }
  const deleted = await client.deletePayloads(requestId);
  if (deleted.isOk()) {
    return { payloadsDeleted: true };
  }
  const payloadDeleteError = deleted.error.message;
  if (!isStructured(format)) {
    console.warn(
      chalk.yellow(
        `Warning: saved locally, but fal payload deletion failed: ${payloadDeleteError}`
      )
    );
  }
  return { payloadDeleteError, payloadsDeleted: false };
}

/** Exit with TRANSPARENCY_MISSING when a save failed the transparency check. */
export function exitIfTransparencyMissing(
  error: unknown,
  format: OutputFormat
): void {
  if (!(error instanceof TransparencyMissingError)) {
    return;
  }
  emitError(
    {
      code: "TRANSPARENCY_MISSING",
      details: { paths: error.paths },
      message: error.message,
    },
    format
  );
  exitForErrorCode("TRANSPARENCY_MISSING");
}
