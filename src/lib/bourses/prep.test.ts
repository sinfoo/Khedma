import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanPrep, reminderDates, scoreMet } from "./prep";

test("reminders 30, 14 and 3 days before, only those still ahead", () => {
  assert.deepEqual(reminderDates("2027-01-15", "2026-12-01"), [
    { days: 30, date: "2026-12-16" },
    { days: 14, date: "2027-01-01" },
    { days: 3, date: "2027-01-12" },
  ]);
  assert.deepEqual(reminderDates("2027-01-15", "2027-01-05").map((r) => r.days), [3]);
  assert.deepEqual(reminderDates("2026-11-01", "2026-12-01"), []);
});

test("stored prep keeps only valid rows and fields", () => {
  const p = cleanPrep({ referees: [{ name: " Dr Ben Ali ", asked: "2026-11-02", received: "yes" }, { name: "" }], tests: [{ test: "IELTS", required: "6.5", current: 7, date: "soon" }], extra: 1 });
  assert.deepEqual(p, { referees: [{ name: "Dr Ben Ali", asked: "2026-11-02", received: false }], tests: [{ test: "IELTS", required: "6.5", current: "", date: "" }] });
  assert.deepEqual(cleanPrep(null), { referees: [], tests: [] });
});

test("scores compare as numbers or CEFR levels, otherwise unknown", () => {
  assert.equal(scoreMet("6.5", "7"), true);
  assert.equal(scoreMet("90", "85"), false);
  assert.equal(scoreMet("B2", "C1"), true);
  assert.equal(scoreMet("C1", "B2"), false);
  assert.equal(scoreMet("B2", "6.5"), null);
  assert.equal(scoreMet("", "7"), null);
});
