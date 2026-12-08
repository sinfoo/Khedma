// Online storage: one Turso database per user plus one "core" database for accounts. Each is opened as a remote
// connection with the synchronous libsql driver, so the app's synchronous database code runs unchanged. No local
// replica: replicas pulled the whole database on every cold start and spent Turso's monthly sync quota, and when any
// quota runs out Turso blocks every database. Server only.
import Database from "libsql";
import type { DatabaseSync } from "node:sqlite";

const env = (k: string) => {
  const v = process.env[k];
  if (!v) throw new Error(`${k} is not set`);
  return v;
};

/** `<name>-<org>.<region>.turso.io`, from TURSO_ORG and TURSO_REGION. */
const host = (name: string) => `${name}-${env("TURSO_ORG")}.${env("TURSO_REGION")}.turso.io`;

type Handle = InstanceType<typeof Database>;
const g = globalThis as { __khedmaTurso?: Map<string, Handle> };
// Open connections, least recently used first (a Map keeps insertion order; a use moves the entry to the end).
const open = (g.__khedmaTurso ??= new Map());
/** Connections kept open per server instance; the least recently used one closes past this. "core" is never closed. */
// ponytail: a handle held across an await by a request could be closed if 40 other users open databases meanwhile;
// reference-count handles per request if that ever shows up in the logs.
const MAX_OPEN = 40;

/** libsql adds `_metadata` to every row; node:sqlite rows (what the app expects) have no such key. */
function strip<T>(row: T): T {
  if (row && typeof row === "object") delete (row as { _metadata?: unknown })._metadata;
  return row;
}

/** Database `name` in the Turso group, same interface as node:sqlite. Every query is a round trip to Turso. */
export function tursoDb(name: string): DatabaseSync {
  let d = open.get(name);
  if (d) {
    open.delete(name);
    open.set(name, d);
  } else {
    // The package's bundled types predate remote connections: authToken is a real option.
    d = new Database(`libsql://${host(name)}`, { authToken: env("TURSO_GROUP_TOKEN") } as ConstructorParameters<typeof Database>[1]);
    const prepare = d.prepare.bind(d);
    d.prepare = ((sql: string) => {
      const st = prepare(sql);
      const get = st.get.bind(st);
      const all = st.all.bind(st);
      st.get = (...a: unknown[]) => strip(get(...a));
      st.all = (...a: unknown[]) => all(...a).map(strip);
      return st;
    }) as typeof d.prepare;
    open.set(name, d);
    for (const [k, h] of open) {
      if (open.size <= MAX_OPEN) break;
      if (k === "core" || k === name) continue;
      h.close();
      open.delete(k);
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
