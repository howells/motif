import core from "@howells/lint/oxlint/core";

import { rules, testOverrides } from "../../oxlint.shared.ts";

// This package implements the fal and OpenRouter image adapters.
export default {
  env: core.env,
  extends: [core],
  rules,
  overrides: [
    ...testOverrides,
    {
      // Each image adapter reads its own provider key.
      files: [
        "src/env.ts",
        "src/image/openai.ts",
        "src/image/openrouter.ts",
        "src/image/replicate.ts",
        "src/image/fal.ts",
      ],
      rules: { "no-restricted-properties": "off" },
    },
  ],
};
