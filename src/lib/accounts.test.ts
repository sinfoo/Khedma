// Online, nobody signed in means no database: db() must refuse before it opens anything.
import { test } from "node:test";
import assert from "node:assert/strict";

process.env.KHEDMA_HOSTED = "1";

test("online, with no signed-in account, there is no tenant and no database", async () => {
  const { tenant, sessionUser } = await import("./accounts");
  const { db } = await import("./db");
  assert.equal(sessionUser(), null);
  assert.throws(() => tenant(), /not-signed-in/);
  assert.throws(() => db(), /not-signed-in/);
});
