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

type Conn = InstanceType<typeof Database>;
type Stmt = { get(...a: unknown[]): unknown; all(...a: unknown[]): unknown[]; run(...a: unknown[]): unknown };
/** What the app uses of a connection: node:sqlite's `prepare` (get/all/run) and `exec`. */
interface Handle {
  prepare(sql: string): Stmt;
  exec(sql: string): void;
  close(): void;
}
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

/** Turso drops a connection's stream after a few idle seconds; a scan waits on job boards far longer between writes. */
export const streamExpired = (e: unknown) => /stream not found|stream expired|STREAM_EXPIRED/i.test(String((e as Error)?.message ?? e));

/**
 * Database `name` in the Turso group, same interface as node:sqlite. Every query is a round trip to Turso.
 * A query on an expired stream reopens the connection and runs once more (statements are prepared again on it).
 */
export function tursoDb(name: string): DatabaseSync {
  let d = open.get(name);
  if (d) {
    open.delete(name);
    open.set(name, d);
  } else {
    // The package's bundled types predate remote connections: authToken is a real option.
    const connect = () => new Database(`libsql://${host(name)}`, { authToken: env("TURSO_GROUP_TOKEN") } as ConstructorParameters<typeof Database>[1]);
    let conn = connect();
    const retry = <T>(f: () => T): T => {
      try {
        return f();
      } catch (e) {
        if (!streamExpired(e)) throw e;
        try {
          conn.close();
        } catch {
          // already gone
        }
        conn = connect();
        return f();
      }
    };
    const h: Handle = {
      prepare(sql) {
        let st: Stmt | undefined;
        let on: Conn | undefined;
        const fresh = () => {
          if (on !== conn) [st, on] = [conn.prepare(sql) as Stmt, conn];
          return st!;
        };
        return {
          get: (...a) => retry(() => strip(fresh().get(...a))),
          all: (...a) => retry(() => fresh().all(...a).map(strip)),
          run: (...a) => retry(() => fresh().run(...a)),
        };
      },
      exec: (sql) => void retry(() => conn.exec(sql)),
      close: () => conn.close(),
    };
    d = h;
    open.set(name, h);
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
