import next from "@howells/lint/oxlint/next";
import owners from "@howells/lint/oxlint/owners";

import { reactRules, rules, testOverrides } from "../../oxlint.shared.ts";

export default {
  env: next.env,
  extends: [next, owners],
  rules: { ...rules, ...reactRules },
  overrides: testOverrides,
};
