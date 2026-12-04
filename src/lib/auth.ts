// Account primitives for hosted mode. Node's crypto only: scrypt for passwords and recovery codes, HMAC for the
// session cookie. No e-mail: a forgotten password is reset with the recovery code shown once at sign-up.
import { createHmac, randomBytes, randomInt, scrypt, timingSafeEqual } from "node:crypto";

export const SESSION_COOKIE = "khedma_session";
export const SESSION_DAYS = 30;

const KEYLEN = 32;
const derive = (secret: string, salt: Buffer) =>
  new Promise<Buffer>((ok, ko) => scrypt(secret.normalize("NFKC"), salt, KEYLEN, { N: 16384, r: 8, p: 1 }, (e, k) => (e ? ko(e) : ok(k))));

/** `scrypt$<salt>$<hash>`, base64url. */
export async function hashSecret(secret: string): Promise<string> {
  const salt = randomBytes(16);
  return `scrypt$${salt.toString("base64url")}$${(await derive(secret, salt)).toString("base64url")}`;
}

export async function verifySecret(secret: string, stored: string): Promise<boolean> {
  const [kind, salt, hash] = stored.split("$");
  if (kind !== "scrypt" || !salt || !hash) return false;
  const want = Buffer.from(hash, "base64url");
  const got = await derive(secret, Buffer.from(salt, "base64url"));
  return want.length === got.length && timingSafeEqual(want, got);
}

const mac = (body: string, secret: string) => createHmac("sha256", secret).update(body).digest("base64url");

/**
 * `<userId>.<stamp>.<expiry ms>.<hmac>`. The stamp changes when the password changes, so older sessions stop
 * working: the account row is checked against it on every request.
 */
export function signSession(userId: string, stamp: string, now: number, secret: string): string {
  const body = `${userId}.${stamp}.${now + SESSION_DAYS * 86_400_000}`;
  return `${body}.${mac(body, secret)}`;
}

export function readSession(token: string | undefined, now: number, secret: string): { userId: string; stamp: string } | null {
  const parts = (token ?? "").split(".");
  if (parts.length !== 4) return null;
  const [userId, stamp, exp, sig] = parts;
  const want = Buffer.from(mac(`${userId}.${stamp}.${exp}`, secret));
  const got = Buffer.from(sig);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  return Number(exp) > now ? { userId, stamp } : null;
}

/** 16 characters in four groups, no 0/O/1/I. */
export function newRecoveryCode(): string {
  const abc = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const c = Array.from({ length: 16 }, () => abc[randomInt(abc.length)]).join("");
  return c.match(/.{4}/g)!.join("-");
}

/** The normalised address, or null. Deliberately loose: one @, a dot in the domain, no spaces. */
export function checkEmail(raw: string): string | null {
  const e = raw.trim().toLowerCase();
  return e.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) ? e : null;
}

export const checkPassword = (p: string) => p.length >= 10 && p.length <= 256;
