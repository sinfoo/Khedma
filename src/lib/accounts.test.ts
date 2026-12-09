// Online, nobody signed in means no database: db() must refuse before it opens anything.
import { test } from "node:test";
import assert from "node:assert/strict";

process.env.KHEDMA_HOSTED = "1";

test("online, with no signed-in account, there is no tenant and no database", async () => {
  const { tenant, sessionUser } = await import("./accounts");
  const { db } = await import("./db");
  assert.equal(sessionUser(), null);
  assert.throws(() => tenant(), /NEXT_REDIRECT/);
  assert.throws(() => db(), /NEXT_REDIRECT/);
});

test("the account history names a device without keeping the user agent", async () => {
  const { deviceLabel } = await import("./accounts");
  assert.equal(deviceLabel("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36"), "Chrome · Windows");
  assert.equal(deviceLabel("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile Safari/604.1"), "Safari · iOS");
  assert.equal(deviceLabel("Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36 EdgA/131 Edg/131"), "Edge · Android");
  assert.equal(deviceLabel(""), "");
});
