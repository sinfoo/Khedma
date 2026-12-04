// Who is asking, online. Accounts live in the "core" Turso database; each account's own data in database `u-<id>`.
// Server only. On a laptop (local mode) there are no accounts and the tenant is always "local".
import { redirect } from "next/navigation";
import { workUnitAsyncStorage } from "next/dist/server/app-render/work-unit-async-storage.external";
import { HOSTED } from "./hosted";
import { SESSION_COOKIE, readSession } from "./auth";
import { replica } from "./turso";

const CORE_SCHEMA = `
CREATE TABLE IF NOT EXISTS accounts (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  pass TEXT NOT NULL,
  recovery TEXT NOT NULL,
  stamp TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS attempts (ip TEXT NOT NULL, kind TEXT NOT NULL, at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS attempts_by_ip ON attempts (ip, kind, at);`;

let coreReady = false;
export function core() {
  const d = replica("core");
  if (!coreReady) {
    d.exec(CORE_SCHEMA);
    coreReady = true;
  }
  return d;
}

export function authSecret(): string {
  const s = process.env.AUTH_SECRET ?? "";
  if (s.length < 32) throw new Error("AUTH_SECRET must be at least 32 characters");
  return s;
}

export const userDb = (id: string) => `u-${id}`;

const who = new WeakMap<object, string | null>();

/** The signed-in account for this request, or null. Checked against the account's stamp, once per request. */
export function sessionUser(): string | null {
  const store = workUnitAsyncStorage.getStore();
  if (!store || store.type !== "request") return null;
  if (who.has(store)) return who.get(store)!;
  const s = readSession(store.cookies.get(SESSION_COOKIE)?.value, Date.now(), authSecret());
  const row = s ? (core().prepare("SELECT stamp FROM accounts WHERE id = ?").get(s.userId) as { stamp: string } | undefined) : undefined;
  const id = s && row?.stamp === s.stamp ? s.userId : null;
  who.set(store, id);
  return id;
}

/**
 * "local" on a laptop; the signed-in account online. Online with nobody signed in (or a session ended by a password
 * reset or a deleted account), it redirects to sign-in, which also stops whatever was about to read data.
 */
export function tenant(): string {
  if (!HOSTED) return "local";
  const id = sessionUser();
  if (!id) redirect("/login");
  return id;
}

const states = ((globalThis as { __khedmaUserState?: Map<string, object> }).__khedmaUserState ??= new Map());

/**
 * In-memory state of one feature area (a running scan, its log...) for whoever is asking. One server answers many
 * users online, so such state must never be process-wide. ponytail: never evicted; one small object per user and area.
 */
export function userState<T extends object>(area: string): Partial<T> {
  const k = `${tenant()}:${area}`;
  let s = states.get(k);
  if (!s) states.set(k, (s = {}));
  return s as Partial<T>;
}

/**
 * Count an attempt of `kind` from `ip` and say whether it stays within `max` per `windowMs`. Online only.
 * ponytail: rows are pruned per IP on each attempt, never globally; add a daily cleanup if the table grows.
 */
export function allowAttempt(ip: string, kind: string, max: number, windowMs: number): boolean {
  const d = core();
  const now = Date.now();
  d.prepare("DELETE FROM attempts WHERE ip = ? AND kind = ? AND at < ?").run(ip, kind, now - windowMs);
  const n = (d.prepare("SELECT COUNT(*) AS n FROM attempts WHERE ip = ? AND kind = ?").get(ip, kind) as { n: number }).n;
  if (n >= max) return false;
  d.prepare("INSERT INTO attempts (ip, kind, at) VALUES (?, ?, ?)").run(ip, kind, now);
  return true;
}
