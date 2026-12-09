import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_SETTINGS } from "../types";

test("online, a board marked localOnly is not asked", async () => {
  process.env.KHEDMA_HOSTED = "1";
  const { CATALOG, scanSource } = await import("./index");
  const entry = CATALOG.find((c) => c.kind === "greenhouse")!;
  entry.localOnly = true;
  const realFetch = globalThis.fetch;
  let asked = 0;
  globalThis.fetch = (async () => (asked++, new Response("{}"))) as typeof fetch;
  try {
    const profile = { id: 1 as const, name: "", email: "", headline: "", cv_md: "", skills: [], target_roles: [], target_locations: [], target_types: [], languages: [], settings: DEFAULT_SETTINGS };
    const r = await scanSource({ kind: "greenhouse", handle: "acme" }, profile);
    assert.match(r.error ?? "", /^Local only/);
    assert.equal(asked, 0);
  } finally {
    globalThis.fetch = realFetch;
    delete entry.localOnly;
  }
});
