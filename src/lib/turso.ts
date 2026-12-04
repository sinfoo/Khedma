// Online storage: one Turso database per user plus one "core" database for accounts, each opened as an embedded
// replica in /tmp with the synchronous libsql driver, so the app's synchronous database code runs unchanged.
// Reads are local; writes go to Turso and are readable at once (read-your-writes). Server only.
import Database from "libsql";
import { mkdirSync } from "node:fs";
import path from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { workUnitAsyncStorage } from "next/dist/server/app-render/work-unit-async-storage.external";

const env = (k: string) => {
  const v = process.env[k];
  if (!v) throw new Error(`${k} is not set`);
  return v;
};

/** `<name>-<org>.<region>.turso.io`, from TURSO_ORG and TURSO_REGION. */
const host = (name: string) => `${name}-${env("TURSO_ORG")}.${env("TURSO_REGION")}.turso.io`;

type Handle = InstanceType<typeof Database>;
const g = globalThis as { __khedmaReplicas?: Map<string, Handle> };
// ponytail: one open replica per user for the life of the server instance, never evicted. Add an LRU when an instance
// serves enough users for memory or /tmp to matter.
const open = (g.__khedmaReplicas ??= new Map());
/** Requests that already pulled a given replica: each request syncs once, so it sees other instances' writes. */
const synced = new Map<string, WeakSet<object>>();

/** libsql adds `_metadata` to every row; node:sqlite rows (what the app expects) have no such key. */
function strip<T>(row: T): T {
  if (row && typeof row === "object") delete (row as { _metadata?: unknown })._metadata;
  return row;
}

/** The replica of database `name`, synced once for the current request. Same interface as node:sqlite. */
export function replica(name: string): DatabaseSync {
  let d = open.get(name);
  if (!d) {
    const dir = path.join("/tmp", "khedma");
    mkdirSync(dir, { recursive: true });
    // The package's bundled types predate embedded replicas: syncUrl and authToken are real options.
    const opts = { syncUrl: `libsql://${host(name)}`, authToken: env("TURSO_GROUP_TOKEN") } as ConstructorParameters<typeof Database>[1];
    d = new Database(path.join(dir, `${name}.db`), opts);
    const prepare = d.prepare.bind(d);
    d.prepare = ((sql: string) => {
      const st = prepare(sql);
      const get = st.get.bind(st);
      const all = st.all.bind(st);
      st.get = (...a: unknown[]) => strip(get(...a));
      st.all = (...a: unknown[]) => all(...a).map(strip);
      return st;
    }) as typeof d.prepare;
    d.sync();
    open.set(name, d);
  }
  const store = workUnitAsyncStorage.getStore();
  if (store) {
    const seen = synced.get(name) ?? synced.set(name, new WeakSet()).get(name)!;
    if (!seen.has(store)) {
      seen.add(store);
      if (!d.inTransaction) d.sync();
    }
  }
  return d as unknown as DatabaseSync;
}

/** Create the user database `name` in the Turso group. Already existing counts as done. */
export async function createDatabase(name: string): Promise<void> {
  const res = await fetch(`https://api.turso.tech/v1/organizations/${env("TURSO_ORG")}/databases`, {
    method: "POST",
    headers: { authorization: `Bearer ${env("TURSO_PLATFORM_TOKEN")}`, "content-type": "application/json" },
    body: JSON.stringify({ name, group: env("TURSO_GROUP") }),
  });
  if (!res.ok && res.status !== 409) throw new Error(`turso-create-${res.status}: ${(await res.text()).slice(0, 200)}`);
}

export async function deleteDatabase(name: string): Promise<void> {
  const res = await fetch(`https://api.turso.tech/v1/organizations/${env("TURSO_ORG")}/databases/${name}`, {
    method: "DELETE",
    headers: { authorization: `Bearer ${env("TURSO_PLATFORM_TOKEN")}` },
  });
  if (!res.ok && res.status !== 404) throw new Error(`turso-delete-${res.status}`);
  open.get(name)?.close();
  open.delete(name);
}
