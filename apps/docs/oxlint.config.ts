import core from "@howells/lint/oxlint/core";
import owners from "@howells/lint/oxlint/owners";

import { rules, testOverrides } from "../../oxlint.shared.ts";

export default {
  env: core.env,
  extends: [core, owners],
  rules,
  overrides: testOverrides,
};
