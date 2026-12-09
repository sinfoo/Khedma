import { test } from "node:test";
import assert from "node:assert/strict";
import { rankOptions } from "./combobox";

test("combobox options: accent-blind, prefix matches first, capped", () => {
  const o = ["Data engineer", "Développeur web", "Big data analyst", "DevOps", "Designer"];
  assert.deepEqual(rankOptions(o, "dev", 8), ["Développeur web", "DevOps"]);
  assert.deepEqual(rankOptions(o, "data", 8), ["Data engineer", "Big data analyst"]);
  assert.deepEqual(rankOptions(o, "", 2), ["Data engineer", "Développeur web"]);
  assert.deepEqual(rankOptions(o, "zz", 8), []);
});
