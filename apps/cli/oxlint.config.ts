import owners from "@howells/lint/oxlint/owners";
import react from "@howells/lint/oxlint/react";

import { reactRules, rules, testOverrides } from "../../oxlint.shared.ts";

export default {
  env: react.env,
  extends: [react, owners],
  rules: {
    ...rules,
    ...reactRules,
    // Repo uses non-null assertions after explicit validation/guards.
    "no-non-null-assertion": "off",
    // Async functions kept async for signature/interface consistency even
    // without await.
    "require-await": "off",
    // Style-only expression/branch preferences that conflict with existing
    // code.
    "unicorn/no-await-expression-member": "off",
    "unicorn/prefer-logical-operator-over-ternary": "off",
    "unicorn/prefer-number-coercion": "off",
    "promise/prefer-await-to-then": "off",
    "promise/prefer-await-to-callbacks": "off",
    "no-shadow": "off",
    "consistent-return": "off",
    // Mixed type/value imports; type-only marking is a style choice here.
    "typescript/consistent-type-imports": "off",
  },
  overrides: [
    ...testOverrides,
    {
      // Key lookup for CLI requests and the routing evaluation.
      files: ["src/utils/image.ts", "evals/routing/env.ts"],
      rules: { "no-restricted-properties": "off" },
    },
  ],
};
