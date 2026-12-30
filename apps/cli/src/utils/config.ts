import { randomUUID } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  renameSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

import { isTaskId } from "@howells/motif-sdk";
import type {
  AspectRatio,
  Resolution,
  ResolvedCost,
  TaskId,
} from "@howells/motif-sdk";
import { FAL_TOOLS, isFalToolId } from "@howells/motif-sdk/registry";

import { costFields } from "./cost";
import type { CostFields } from "./cost";
import {
  isRecord,
  optionalFieldProblem,
  readJsonFile,
  requireValidFile,
  requiredFieldProblem,
  StorageError,
} from "./stored-json";
import { hasText } from "./text";

const MOTIF_DIR = join(homedir(), ".motif");
const CONFIG_PATH = join(MOTIF_DIR, "config.json");
const HISTORY_PATH = join(MOTIF_DIR, "history.json");
const LOCAL_CONFIG_PATH = ".motifrc";

/** A Model pinned for one Task: `tasks.<task>.model` in config. */
export interface TaskPin {
  model: string;
}

export interface MotifConfig {
  apiKey?: string;
  defaultAspect: AspectRatio;
  defaultResolution: Resolution;
  tasks?: Partial<Record<TaskId, TaskPin>>;
}

export interface Generation extends CostFields {
  aspect: AspectRatio;
  editedFrom?: string;
  id: string;
  /** Reference images the run took besides its source, e.g. restyle's --like. */
  references?: string[];
  /** Lens id, when the run used one. */
  lens?: string;
  /** Look id, when the run used one. */
  look?: string;
  model: string;
  /** Mood id, when the run used one. */
  mood?: string;
  /** Shot id, when the run used one. */
  shot?: string;
  output: string;
  prompt: string;
  resolution: Resolution;
  timestamp: string;
}

interface CostWindows {
  session: number;
  today: number;
  allTime: number;
}

/** Recorded USD, including older undifferentiated amounts. Track new estimates separately. */
export interface TotalCost extends CostWindows {
  projected?: CostWindows;
  unknown: CostWindows;
}

export interface History {
  generations: Generation[];
  lastSessionDate: string;
  totalCost: TotalCost;
}

const DEFAULT_CONFIG: MotifConfig = {
  defaultAspect: "1:1",
  defaultResolution: "2K",
};

/** The Model pinned per Task, for `resolveTask`'s environment. */
export function taskPins(config: MotifConfig): Partial<Record<TaskId, string>> {
  const pins: Partial<Record<TaskId, string>> = {};

  for (const [task, pin] of Object.entries(config.tasks ?? {})) {
    if (isTaskId(task) && hasText(pin?.model)) {
      pins[task] = pin.model;
    }
  }

  return pins;
}

const emptyTotalCost = (): TotalCost => ({
  allTime: 0,
  session: 0,
  today: 0,
  unknown: { allTime: 0, session: 0, today: 0 },
});

const today = (): string => new Date().toISOString().split("T")[0] ?? "";

const emptyHistory = (): History => ({
  generations: [],
  lastSessionDate: today(),
  totalCost: emptyTotalCost(),
});

const COST_WINDOWS = ["session", "today", "allTime"] as const;

function checkConfig(
  value: unknown,
  path: string
): asserts value is Partial<MotifConfig> {
  requireValidFile(path, configProblem(value));
}

function configProblem(value: unknown): string | undefined {
  if (!isRecord(value)) {
    return "expected a JSON object";
  }

  return (
    optionalFieldProblem(value, "apiKey", "string") ??
    optionalFieldProblem(value, "defaultAspect", "string") ??
    optionalFieldProblem(value, "defaultResolution", "string") ??
    optionalFieldProblem(value, "tasks", "object")
  );
}

function checkHistory(value: unknown, path: string): asserts value is History {
  requireValidFile(path, historyProblem(value));
}

function historyProblem(value: unknown): string | undefined {
  if (!isRecord(value)) {
    return "expected a JSON object";
  }

  if (!Array.isArray(value.generations)) {
    return '"generations" must be an array';
  }

  if (!value.generations.every(isRecord)) {
    return '"generations" must contain only objects';
  }

  const lastSessionDate = requiredFieldProblem(
    value,
    "lastSessionDate",
    "string"
  );

  if (lastSessionDate !== undefined) {
    return lastSessionDate;
  }

  const { totalCost } = value;

  if (!isRecord(totalCost)) {
    return '"totalCost" must be an object';
  }

  const { projected, unknown } = totalCost;

  if (projected !== undefined && !isRecord(projected)) {
    return '"totalCost.projected" must be an object';
  }

  if (!isRecord(unknown)) {
    return '"totalCost.unknown" must be an object';
  }

  for (const window of COST_WINDOWS) {
    const problem =
      requiredFieldProblem(totalCost, window, "number") ??
      requiredFieldProblem(unknown, window, "number") ??
      (projected === undefined
        ? undefined
        : requiredFieldProblem(projected, window, "number"));

    if (problem !== undefined) {
      return `"totalCost" is incomplete: ${problem}`;
    }
  }

  return undefined;
}

function ensureMotifDir(): void {
  if (!existsSync(MOTIF_DIR)) {
    try {
      mkdirSync(MOTIF_DIR, { mode: 0o700, recursive: true });
    } catch (error) {
      throw new StorageError(MOTIF_DIR, "write", error);
    }
  }
}

/**
 * Write file atomically using temp-rename pattern in the file's own directory.
 * Prevents corruption if process is interrupted mid-write. Stored JSON is
 * private (0o600); pass `mode` for a file the user will share, such as an image.
 */
export async function atomicWrite(
  filePath: string,
  data: string | Uint8Array,
  mode = 0o600
): Promise<void> {
  const tempPath = `${filePath}.${randomUUID()}.tmp`;

  try {
    writeFileSync(tempPath, data, { mode });
    // Atomic rename (on POSIX systems)
    renameSync(tempPath, filePath);
  } catch (error) {
    // Clean up temp file on failure
    try {
      if (existsSync(tempPath)) {
        unlinkSync(tempPath);
      }
    } catch {
      // Ignore cleanup errors
    }

    throw new StorageError(filePath, "write", error);
  }
}

/** Layer one config over another; `tasks` merges per Task. */
export function mergeConfigLayers(
  base: MotifConfig,
  layer: Partial<MotifConfig>
): MotifConfig {
  const merged: MotifConfig = { ...base, ...layer };

  if (base.tasks !== undefined || layer.tasks !== undefined) {
    merged.tasks = { ...base.tasks, ...layer.tasks };
  }

  return merged;
}

async function loadConfigLayer(
  base: MotifConfig,
  path: string
): Promise<MotifConfig> {
  const stored = await readJsonFile(path, checkConfig);

  return stored === undefined ? base : mergeConfigLayers(base, stored);
}

/**
 * The config in effect: defaults, then `~/.motif/config.json`, then `.motifrc`
 * in the working directory. A file that exists but cannot be used throws
 * `CorruptFileError`; a missing one is skipped.
 */
export async function loadConfig(): Promise<MotifConfig> {
  ensureMotifDir();

  const global = await loadConfigLayer({ ...DEFAULT_CONFIG }, CONFIG_PATH);

  return await loadConfigLayer(global, LOCAL_CONFIG_PATH);
}

/**
 * Merge `config` into `~/.motif/config.json`, so only the keys passed are
 * written. A config file that cannot be used throws `CorruptFileError` and is
 * left as it is.
 */
export async function saveConfig(config: Partial<MotifConfig>): Promise<void> {
  ensureMotifDir();

  const existing = (await readJsonFile(CONFIG_PATH, checkConfig)) ?? {};
  await atomicWrite(
    CONFIG_PATH,
    JSON.stringify({ ...existing, ...config }, null, 2)
  );
}

/**
 * The saved history, with the session and daily costs reset on a new day. A
 * missing file is an empty history; a file that cannot be used throws
 * `CorruptFileError`, so the next write cannot replace it.
 */
async function readHistory(): Promise<History> {
  ensureMotifDir();

  const history = await readJsonFile(HISTORY_PATH, checkHistory);

  if (history === undefined) {
    return emptyHistory();
  }

  if (history.lastSessionDate !== today()) {
    history.totalCost.session = 0;
    history.totalCost.today = 0;
    history.totalCost.unknown.session = 0;
    history.totalCost.unknown.today = 0;

    if (history.totalCost.projected !== undefined) {
      history.totalCost.projected.today = 0;
      history.totalCost.projected.session = 0;
    }

    history.lastSessionDate = today();
  }

  return history;
}

// These models used to have a flat price of zero. Without a basis the
// saved zero is ambiguous. DWPose never had that flat price.
function ambiguousZero(entry: Generation): boolean {
  return (
    entry.cost === 0 &&
    entry.costBasis === undefined &&
    entry.model !== "dwpose" &&
    isFalToolId(entry.model) &&
    FAL_TOOLS[entry.model].price.kind === "compute-second"
  );
}

function countUnpriced(history: History, entry: Generation): void {
  history.totalCost.unknown.allTime += 1;

  if (entry.timestamp?.startsWith(history.lastSessionDate)) {
    history.totalCost.unknown.session += 1;
    history.totalCost.unknown.today += 1;
  }
}

/** Interpret ambiguous zeros only in the read view. Never write guesses back. */
export async function loadHistory(): Promise<History> {
  const history = await readHistory();

  for (const entry of history.generations) {
    if (ambiguousZero(entry)) {
      countUnpriced(history, entry);
      entry.cost = null;
      entry.costBasis = "unknown";
    }
  }

  return history;
}

async function saveHistory(history: History): Promise<void> {
  ensureMotifDir();
  await atomicWrite(HISTORY_PATH, JSON.stringify(history, null, 2));
}

export async function addGeneration(generation: Generation): Promise<void> {
  await addGenerations([generation]);
}

/** A multi-image request has several files but only one charge. */
export async function addGenerations(
  generations: Generation[],
  runCost?: ResolvedCost
): Promise<void> {
  if (generations.length === 0 && runCost === undefined) {
    return;
  }

  const history = await readHistory();
  const totals = history.totalCost;

  for (const { cost, costBasis } of runCost === undefined
    ? generations
    : [costFields(runCost)]) {
    let amounts: CostWindows = totals;

    if (cost === null) {
      amounts = totals.unknown;
    } else if (costBasis === "projected") {
      totals.projected ??= { allTime: 0, session: 0, today: 0 };
      amounts = totals.projected;
    }

    for (const window of COST_WINDOWS) {
      amounts[window] += cost ?? 1;
    }
  }

  history.generations.push(...generations);

  // Once an old row leaves the retained 100 it can no longer be counted at read time.
  while (history.generations.length > 100) {
    const oldest = history.generations.shift();

    if (oldest !== undefined && ambiguousZero(oldest)) {
      countUnpriced(history, oldest);
    }
  }

  await saveHistory(history);
}

export async function getLastGeneration(): Promise<Generation | null> {
  const history = await loadHistory();

  // Generations are stored oldest-first, so last element is most recent
  return history.generations.at(-1) ?? null;
}

export const MISSING_FAL_KEY_MESSAGE =
  "FAL_KEY not found. Set FAL_KEY environment variable or add apiKey to ~/.motif/config.json";

export function generateId(): string {
  // Use cryptographically secure UUID for guaranteed uniqueness
  return randomUUID();
}

/** A history prompt's leading `[verb] ` tag, from an earlier Task run. */
const HISTORY_TAG_REGEX = /^\[[\w-]+\]\s*/;

/**
 * The history prompt for a Task run: `[verb]`, then the prompt it came from.
 * A source made by an earlier Task run already carries a tag, which is
 * replaced so history never reads "[layers] [layers]".
 */
export function historyPrompt(
  command: string,
  prompt: string | undefined
): string {
  const base = (prompt ?? "").replace(HISTORY_TAG_REGEX, "").trim();

  return hasText(base) ? `[${command}] ${base}` : `[${command}]`;
}

/** What a history entry is made of; `newGeneration` adds the id and timestamp. */
export type GenerationFields = Omit<
  Generation,
  "id" | "timestamp" | keyof CostFields
> & {
  cost: ResolvedCost;
  timestamp?: string;
};

/**
 * A history entry, with an id, and a timestamp unless the caller shares one.
 * Optional fields are left out when they have nothing to say.
 */
export function newGeneration(fields: GenerationFields): Generation {
  return {
    aspect: fields.aspect,
    ...costFields(fields.cost),
    ...(hasText(fields.editedFrom) && { editedFrom: fields.editedFrom }),
    id: generateId(),
    ...(hasText(fields.lens) && { lens: fields.lens }),
    ...(hasText(fields.look) && { look: fields.look }),
    model: fields.model,
    ...(hasText(fields.mood) && { mood: fields.mood }),
    ...(hasText(fields.shot) && { shot: fields.shot }),
    output: fields.output,
    prompt: fields.prompt,
    ...(fields.references !== undefined &&
      fields.references.length > 0 && { references: fields.references }),
    resolution: fields.resolution,
    timestamp: fields.timestamp ?? new Date().toISOString(),
  };
}

export { CONFIG_PATH, HISTORY_PATH, MOTIF_DIR };
