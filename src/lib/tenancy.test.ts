// Online, one server answers many accounts. These checks keep one account's data out of another's reach:
// databases are opened in one place, keyed by the signed-in account, and process-wide state is only shared,
// public data (HTTP cache, robots.txt) or per-account maps keyed by tenant.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";

const SRC = path.join(import.meta.dirname, "..");
const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((f) => {
    const p = path.join(dir, f);
    return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f) ? [p] : [];
  });
const sources = files(SRC).map((p) => ({ rel: path.relative(SRC, p).replaceAll("\\", "/"), text: readFileSync(p, "utf8") }));

test("only the storage modules open databases", () => {
  const openers = sources.filter((s) => /new DatabaseSync\(|new Database\(|\btursoDb\(/.test(s.text)).map((s) => s.rel);
  assert.deepEqual(openers.sort(), ["lib/accounts.ts", "lib/db.ts", "lib/turso.ts"]);
});

test("online, the database is the signed-in account's own", () => {
  const db = sources.find((s) => s.rel === "lib/db.ts")!.text;
  assert.match(db, /if \(HOSTED\) \{\s*d = tursoDb\(userDb\(tenant\(\)\)\);/);
  const accounts = sources.find((s) => s.rel === "lib/accounts.ts")!.text;
  assert.match(accounts, /export const userDb = \(id: string\) => `u-\$\{id\}`;/);
  // In-memory feature state is keyed by tenant, never shared across accounts.
  assert.match(accounts, /const k = `\$\{tenant\(\)\}:\$\{area\}`;/);
});

test("process-wide state holds no account data", () => {
  const allowed = new Set([
    "__khedmaDb", // local only: the one laptop database
    "__khedmaTurso", // connections, keyed by database name
    "__khedmaUserState", // keyed by tenant (checked above)
    "__khedmaAutoTimer", // local only
    "__khedmaRobots", // public robots.txt files
    "__khedmaHttpCache", // public job board pages
    "__khedmaHostSlots", // request slots per job board host
    "__khedmaFailStreaks", // failed runs per public board (kind:handle); keyed boards are never paused
  ]);
  const found = new Set(sources.flatMap((s) => [...s.text.matchAll(/globalThis(?:\s+as\s+\{\s*)?\.?(__khedma\w+)/g)].map((m) => m[1])));
  assert.ok(found.size >= 5, "the scan for process-wide state found nothing: fix the pattern");
  for (const name of found) assert.ok(allowed.has(name), `${name}: new process-wide state; key it by tenant() or add it here with a reason`);
});
