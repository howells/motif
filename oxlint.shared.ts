import core from "@howells/lint/oxlint/core";

// Motif reports the existing anti-slop backlog as warnings in all packages.
function newStyleWarnings(
  config: typeof core | string
): Record<string, "warn"> {
  if (typeof config === "string") {
    return {};
  }

  return Object.fromEntries([
    ...(config.extends ?? []).flatMap((preset) =>
      Object.entries(newStyleWarnings(preset))
    ),
    ...Object.keys(config.rules ?? {})
      .filter((rule) => rule.startsWith("anti-slop/"))
      .map((rule): [string, "warn"] => [rule, "warn"]),
  ]);
}

export const reactRules = {
  "react/function-component-definition": "warn",
  "react/immutability": "warn",
  "react/purity": "warn",
  "react/set-state-in-effect": "warn",
};

export const rules = {
  ...newStyleWarnings(core),
  // Repo convention: function declarations, not expressions. Flipping every
  // top-level helper is a convention change, not a mechanical fix.
  "func-style": "off",
  // Repo relies on function hoisting; helpers are defined below their callers.
  "no-use-before-define": "off",
  // FalClient/tool handlers intentionally expose methods that don't use `this`.
  "class-methods-use-this": "off",
  // Repo imports named members from node builtins (e.g. node:path).
  "unicorn/import-style": "off",
  // Object key order in model/schema metadata is semantic (rank, tiers), not
  // alphabetical.
  "sort-keys": "off",
  // Sequential awaits are intentional (queue polling, ordered generation,
  // pagination).
  "no-await-in-loop": "off",
  // Promise-based sleep/poll helpers (`new Promise(r => setTimeout(r, ...))`)
  // are legitimate.
  "no-promise-executor-return": "off",
  "promise/avoid-new": "off",
  "promise/param-names": "off",
  // Adding the `u` flag changes regex matching semantics — not
  // behavior-preserving.
  "require-unicode-regexp": "off",
  // Motif also sorts local arrays in place and reverses fresh copies.
  "unicorn/no-array-reverse": "off",
  "unicorn/no-array-sort": "off",
  // Style-only rules that conflict with existing control flow / expressions.
  "unicorn/no-lonely-if": "off",
  "no-nested-ternary": "off",
  "unicorn/no-nested-ternary": "off",
  "no-plusplus": "off",
  "no-inline-comments": "off",
  "prefer-named-capture-group": "off",
  "prefer-destructuring": "off",
  "unicorn/prefer-response-static-json": "off",
  // Small related classes (server + error type) are colocated intentionally.
  "max-classes-per-file": "off",
  // Exhaustive switches over string-literal unions; TS covers missing cases.
  "default-case": "off",
};

export const testOverrides = [
  {
    files: ["**/*.test.*", "**/*.spec.*", "**/__tests__/**"],
    plugins: ["vitest"],
    rules: {
      // Existing Result-based tests narrow success/error before asserting.
      "vitest/no-conditional-expect": "warn",
      "vitest/require-mock-type-parameters": "warn",
      "vitest/prefer-import-in-mock": "warn",
      "vitest/prefer-called-once": "warn",
      "vitest/prefer-mock-return-shorthand": "warn",
      "vitest/expect-expect": "warn",
      "vitest/prefer-to-have-length": "warn",
      // Vitest accepts an optional diagnostic message as the second argument.
      "vitest/valid-expect": ["error", { maxArgs: 2 }],
      "vitest/prefer-strict-equal": "warn",
      "vitest/prefer-describe-function-title": "warn",
      "vitest/max-expects": "warn",
      "vitest/prefer-expect-type-of": "warn",
      "vitest/require-top-level-describe": "warn",
    },
  },
  {
    // The test harness reads fake credentials and can load test fixtures dynamically.
    files: [
      "**/*.test.{js,jsx,ts,tsx}",
      "**/*.spec.{js,jsx,ts,tsx}",
      "**/tests/**/*.{js,jsx,ts,tsx}",
    ],
    rules: {
      "no-restricted-properties": "off",
      "promise/avoid-new": "off",
      "howells/no-runtime-dynamic-imports": "off",
      "unicorn/prefer-module": "off",
    },
  },
];
