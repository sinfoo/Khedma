// The backup upload is gzipped by the page (online request bodies are capped near 4.5 MB).
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { gzipSync } from "node:zlib";

process.env.KHEDMA_DB = path.join(mkdtempSync(path.join(tmpdir(), "khedma-import-")), "test.db");

const send = async (body: BodyInit, type: string) => {
  const { POST } = await import("./route");
  return POST(new Request("http://localhost:3000/api/backup/import?mode=preview", { method: "POST", headers: { host: "localhost:3000", "content-type": type }, body }));
};

test("a gzipped backup is read like a plain one", async () => {
  const plain = await send("{}", "application/json");
  const gz = await send(new Uint8Array(gzipSync("{}")), "application/gzip");
  assert.equal(gz.status, plain.status);
  assert.deepEqual(await gz.json(), await plain.json());
});

test("a gzip bomb stops at the size cap", async () => {
  const bomb = gzipSync(Buffer.alloc(61 * 1024 * 1024, 32));
  const res = await send(new Uint8Array(bomb), "application/gzip");
  assert.equal(res.status, 413);
});

test("other content types are refused", async () => {
  assert.equal((await send("x", "text/plain")).status, 415);
});
