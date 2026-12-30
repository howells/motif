import { join } from "node:path";

import { tsImport } from "tsx/esm/api";

/** Read the SDK registry or environment schema without building the package. */
export async function importSdkSource(file) {
  return await tsImport(
    join(import.meta.dirname, "../packages/motif-sdk/src", file),
    import.meta.url
  );
}
