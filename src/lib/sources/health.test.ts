import { test } from "node:test";
import assert from "node:assert/strict";
import type { ScanRun } from "../repo/sources";
import { sourceHealth } from "./health";

const run = (started_at: string, detail: Partial<ScanRun["detail"][number]>[]): ScanRun =>
  ({ id: 0, started_at, finished_at: started_at, trigger: "manual", sources: 0, listed: 0, matched: 0, added: 0, duplicates: 0, errors: 0, new_job_ids: [], detail: detail.map((d) => ({ id: 0, label: "", listed: 0, matched: 0, added: 0, known: 0, ms: 100, ...d })) });

test("sourceHealth: last success and the failures since, newest scan first", () => {
  const h = sourceHealth([
    run("2026-12-09", [{ id: 1, error: "HTTP 404" }, { id: 2, listed: 4 }, { id: 0, error: "catalog run" }]),
    run("2026-12-08", [{ id: 1, error: "HTTP 404" }, { id: 2, ms: 0 }]),
    run("2026-12-07", [{ id: 1, ms: 0 }, { id: 3, ms: 0 }]),
    run("2026-12-06", [{ id: 1, listed: 2 }, { id: 2, error: "old failure" }]),
    run("2026-12-05", [{ id: 1, error: "older failure" }]),
  ]);
  assert.deepEqual(h[1], { lastOk: "2026-12-06", streak: 2 }, "the stopped run of the 7th is neither");
  assert.deepEqual(h[2], { lastOk: "2026-12-09", streak: 0 });
  assert.equal(h[3], undefined, "only stopped runs: no health yet");
  assert.equal(h[0], undefined, "catalog runs are not saved sources");
});
