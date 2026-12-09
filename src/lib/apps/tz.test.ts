import { test } from "node:test";
import assert from "node:assert/strict";
import { convertWall } from "./tz";

test("an interview time in Paris lands on the Tunis clock across the March DST change", () => {
  // Paris is UTC+1 until 29 March 2026, UTC+2 after; Tunis stays UTC+1.
  assert.equal(convertWall("2026-03-28T14:00", "Europe/Paris", "Africa/Tunis"), "2026-03-28T14:00");
  assert.equal(convertWall("2026-03-30T14:00", "Europe/Paris", "Africa/Tunis"), "2026-03-30T13:00");
});

test("a New York morning is the Tunis evening, and the day can change", () => {
  assert.equal(convertWall("2026-06-10T10:00", "America/New_York", "Africa/Tunis"), "2026-06-10T15:00");
  assert.equal(convertWall("2026-01-10T21:30", "America/Los_Angeles", "Africa/Tunis"), "2026-01-11T06:30");
});

test("the same zone changes nothing", () => {
  assert.equal(convertWall("2026-10-25T09:15", "Europe/Paris", "Europe/Paris"), "2026-10-25T09:15");
});
