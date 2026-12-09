// Who is asking, online. Accounts live in the "core" Turso database; each account's own data in database `u-<id>`.
// Server only. On a laptop (local mode) there are no accounts and the tenant is always "local".
import { redirect } from "next/navigation";
import { workUnitAsyncStorage } from "next/dist/server/app-render/work-unit-async-storage.external";
import { HOSTED } from "./hosted";
import { SESSION_COOKIE, previousSecret, readSession } from "./auth";
import { tursoDb } from "./turso";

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
CREATE INDEX IF NOT EXISTS attempts_by_ip ON attempts (ip, kind, at);
CREATE TABLE IF NOT EXISTS audit (account TEXT NOT NULL, kind TEXT NOT NULL, device TEXT NOT NULL DEFAULT '', at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS audit_by_account ON audit (account, at);
CREATE TABLE IF NOT EXISTS waitlist (email TEXT PRIMARY KEY, at INTEGER NOT NULL);`;

/** Columns added after the first accounts were created: CREATE TABLE IF NOT EXISTS never adds them. */
const CORE_COLUMNS = ["ALTER TABLE accounts ADD COLUMN locale TEXT NOT NULL DEFAULT ''", "ALTER TABLE accounts ADD COLUMN theme TEXT NOT NULL DEFAULT ''"];

let coreReady = false;
export function core() {
  const d = tursoDb("core");
  if (!coreReady) {
    d.exec(CORE_SCHEMA);
    for (const sql of CORE_COLUMNS) {
      try {
        d.exec(sql);
      } catch (e) {
        if (!/duplicate column/i.test((e as Error).message)) throw e;
      }
    }
    coreReady = true;
  }
  return d;
}

/** Turso Free holds 100 databases: one for accounts, the rest for users, with a margin. */
export const ACCOUNT_CAP = Number(process.env.ACCOUNT_CAP) || 90;
export const accountCount = () => (core().prepare("SELECT COUNT(*) AS n FROM accounts").get() as { n: number }).n;
export const registrationsFull = () => accountCount() >= ACCOUNT_CAP;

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
  const token = store.cookies.get(SESSION_COOKIE)?.value;
  const prev = previousSecret();
  const s = readSession(token, Date.now(), authSecret()) ?? (prev ? readSession(token, Date.now(), prev) : null);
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

const DAY = 86_400_000;
/** Longest `windowMs` any caller passes to allowAttempt (sign-up's day): older attempts count for nothing. */
const ATTEMPT_KEEP = DAY;
/** How long the account history keeps an event. */
const AUDIT_KEEP = 90 * DAY;
let prunedAt = 0;

/** At most once an hour per server: drop attempts past every window and history past 90 days. */
export function pruneCore(now = Date.now()) {
  if (now - prunedAt < DAY / 24) return;
  prunedAt = now;
  const d = core();
  d.prepare("DELETE FROM attempts WHERE at < ?").run(now - ATTEMPT_KEEP);
  d.prepare("DELETE FROM audit WHERE at < ?").run(now - AUDIT_KEEP);
}

/**
 * Count an attempt of `kind` from `ip` and say whether it stays within `max` per `windowMs`. Online only.
 * `windowMs` must not exceed ATTEMPT_KEEP, or the hourly prune forgets attempts still in the window.
 */
export function allowAttempt(ip: string, kind: string, max: number, windowMs: number): boolean {
  const d = core();
  const now = Date.now();
  pruneCore(now);
  d.prepare("DELETE FROM attempts WHERE ip = ? AND kind = ? AND at < ?").run(ip, kind, now - windowMs);
  const n = (d.prepare("SELECT COUNT(*) AS n FROM attempts WHERE ip = ? AND kind = ?").get(ip, kind) as { n: number }).n;
  if (n >= max) return false;
  d.prepare("INSERT INTO attempts (ip, kind, at) VALUES (?, ?, ?)").run(ip, kind, now);
  return true;
}

export type AuditKind = "signup" | "signin" | "reset" | "password" | "recovery" | "signoutAll" | "export";
export type AuditEntry = { kind: AuditKind; device: string; at: number };

/** "Chrome · Windows": enough to recognise a device, without keeping the raw user agent. */
export function deviceLabel(ua: string): string {
  const browser = /Edg\//.test(ua) ? "Edge" : /OPR\//.test(ua) ? "Opera" : /Firefox\//.test(ua) ? "Firefox" : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "";
  const os = /Android/.test(ua) ? "Android" : /iPhone|iPad/.test(ua) ? "iOS" : /Windows/.test(ua) ? "Windows" : /Mac OS X/.test(ua) ? "macOS" : /Linux/.test(ua) ? "Linux" : "";
  return [browser, os].filter(Boolean).join(" · ");
}

/** Record an account event for the history on the account page. Never fails the action it records. */
export function audit(account: string, kind: AuditKind, ua = "") {
  try {
    core().prepare("INSERT INTO audit (account, kind, device, at) VALUES (?, ?, ?, ?)").run(account, kind, deviceLabel(ua), Date.now());
  } catch (e) {
    console.error("audit", e);
  }
}

export const auditLog = (account: string, limit = 20) =>
  core().prepare("SELECT kind, device, at FROM audit WHERE account = ? ORDER BY at DESC LIMIT ?").all(account, limit) as AuditEntry[];
