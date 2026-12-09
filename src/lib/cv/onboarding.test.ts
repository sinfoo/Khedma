import { test } from "node:test";
import assert from "node:assert/strict";
import { needsOnboarding } from "./onboarding";

const empty = { name: "", cv_md: "" };
const filled = { name: "Ana", cv_md: "" };

test("the wizard opens for a new account and resumes a half-done setup", () => {
  assert.equal(needsOnboarding(empty, { step: 1, done: false }), true, "nothing set up yet");
  assert.equal(needsOnboarding(filled, { step: 3, done: false }), true, "left at step 3: resume");
  assert.equal(needsOnboarding(filled, { step: 1, done: false }), false, "profile filled by hand, wizard never opened");
  assert.equal(needsOnboarding(empty, { step: 4, done: true }), false, "finished or skipped");
});
