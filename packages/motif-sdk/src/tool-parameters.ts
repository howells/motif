import parameters from "./tool-parameters.generated.json" with { type: "json" };

// Refresh this data with `node scripts/sync-tool-parameters.mjs`. The table
// omits media fields and records fal's defaults before Motif applies its own.
/** One argument an endpoint accepts. */
export interface FalToolParameter {
  /** Argument name, exactly as fal expects it in the request body. */
  key: string;
  /** fal's own default when the caller sends nothing. */
  fallback?: boolean | number | string | readonly unknown[];
  /** Whether fal rejects the request without it. */
  required?: boolean;
  /** Compact rendering of fal's declared type, e.g. `enum(a|b)`, `list[string]`. */
  type: string;
}

export const FAL_TOOL_PARAMETERS: Record<string, readonly FalToolParameter[]> =
  parameters;

/** Arguments a tool accepts, including ones Motif does not surface as flags. */
export function falToolParameters(tool: string): readonly FalToolParameter[] {
  return FAL_TOOL_PARAMETERS[tool] ?? [];
}
