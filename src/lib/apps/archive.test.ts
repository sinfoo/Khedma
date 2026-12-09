import { test } from "node:test";
import assert from "node:assert/strict";
import { staleIds, type StaleInput } from "./archive";

const now = new Date("2026-12-09T12:00:00Z");
const base: StaleInput = { id: 1, status: "applied", applied_at: "2026-09-01T10:00:00.000Z", lastEvent: null, keptAt: null, busy: false };

test("a sent application silent for more than 60 days is stale", () => {
  assert.deepEqual(staleIds([base], now), [1]);
});

test("recent activity, a later stage, something planned or an undone archive keep it", () => {
  assert.deepEqual(staleIds([{ ...base, lastEvent: "2026-11-20 09:00:00" }], now), []);
  assert.deepEqual(staleIds([{ ...base, status: "responded" }], now), []);
  assert.deepEqual(staleIds([{ ...base, busy: true }], now), []);
  assert.deepEqual(staleIds([{ ...base, keptAt: "2026-12-01T00:00:00.000Z" }], now), []);
  assert.deepEqual(staleIds([{ ...base, applied_at: null }], now), []);
});
