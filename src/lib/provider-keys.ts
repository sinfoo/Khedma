// API keys for the keyed job boards and the AI. Entered in Settings (stored in kv, never exported or shown
// back) or set in .env.local; the Settings value wins. Server only: never import from a client component.
// Online (hosted mode) the environment is the owner's, so its keys are never used for a user, and keys saved in
// Settings are encrypted before they reach the user's database.
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";
import { authSecret } from "./accounts";
import { previousSecret } from "./auth";
import { db, kvGet, kvSet } from "./db";
import { HOSTED } from "./hosted";
import { CATALOG } from "./sources/catalog";

/** kv prefix: under "settings:" so "Reset all data" keeps the keys; the backup export skips it. */
export const KEY_PREFIX = "settings:secret:";
export const AI_KEY = "ANTHROPIC_API_KEY";

/** Every key name the app reads: the catalog's `needsEnv` (new keyed boards appear on their own), then the AI key. */
export function keyNames(): string[] {
  return [...new Set([...CATALOG.flatMap((c) => c.needsEnv ?? []), AI_KEY])];
}

const SEALED = "enc1:";

/** AES-256-GCM key for stored provider keys, derived from the session secret: no second secret to manage. */
const sealKey = (secret: string) => Buffer.from(hkdfSync("sha256", secret, "khedma", "provider-keys", 32));

/** `enc1:<iv>.<tag>.<ciphertext>`, base64url. */
export function sealSecret(value: string, secret: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", sealKey(secret), iv);
  const body = Buffer.concat([c.update(value, "utf8"), c.final()]);
  return SEALED + [iv, c.getAuthTag(), body].map((b) => b.toString("base64url")).join(".");
}

/** The plain value, or "" when the text was not sealed with this secret (tampered, or the secret changed). */
export function openSecret(sealed: string, secret: string): string {
  const [iv, tag, body] = sealed.slice(SEALED.length).split(".").map((p) => Buffer.from(p ?? "", "base64url"));
  try {
    const d = createDecipheriv("aes-256-gcm", sealKey(secret), iv);
    d.setAuthTag(tag);
    return Buffer.concat([d.update(body), d.final()]).toString("utf8");
  } catch {
    return "";
  }
}

/** The environment's key, on a laptop only: online the environment belongs to the owner, not to the user. */
export const envKey = (name: string, hosted = HOSTED) => (hosted ? "" : process.env[name]?.trim() || "");

function stored(name: string): string {
  let v: unknown;
  try {
    v = kvGet<unknown>(KEY_PREFIX + name, "");
  } catch {
    return ""; // no database (unit tests, build): the environment only
  }
  if (typeof v !== "string" || !v.trim()) return "";
  // A laptop has no session secret: a sealed value there cannot be opened.
  if (v.startsWith(SEALED)) {
    if (!HOSTED) return "";
    const now = openSecret(v, authSecret());
    if (now || !previousSecret()) return now.trim();
    // Sealed before a secret rotation: open it with the previous secret and seal it again with the new one.
    const old = openSecret(v, previousSecret()).trim();
    if (old) kvSet(KEY_PREFIX + name, sealSecret(old, authSecret()));
    return old;
  }
  // Saved in plain text before encryption existed: seal it now online.
  if (HOSTED) kvSet(KEY_PREFIX + name, sealSecret(v.trim(), authSecret()));
  return v.trim();
}

/** The key's value: Settings first, then the environment (laptop only). "" when neither is set. */
export function providerKey(name: string): string {
  return stored(name) || envKey(name);
}

/** Where a key comes from, for the masked "•••• set" state. Never the value. */
export function keySource(name: string): "app" | "env" | null {
  return stored(name) ? "app" : envKey(name) ? "env" : null;
}

/** Catalog kinds whose keys are not all set (the scan skips them, the catalog says where to add them). */
export function missingKeyKinds(): string[] {
  return CATALOG.filter((c) => c.needsEnv?.some((n) => !providerKey(n))).map((c) => c.kind);
}

/** Save or clear (empty value) a key from Settings. Unknown names are refused. */
export function setProviderKey(name: string, value: string): boolean {
  if (!keyNames().includes(name)) return false;
  const v = value.trim().slice(0, 500);
  if (v) kvSet(KEY_PREFIX + name, HOSTED ? sealSecret(v, authSecret()) : v);
  else db().prepare("DELETE FROM kv WHERE key = ?").run(KEY_PREFIX + name);
  return true;
}
