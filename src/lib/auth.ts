// Account primitives for hosted mode. Node's crypto only: scrypt for passwords and recovery codes, HMAC for the
// session cookie. No e-mail: a forgotten password is reset with the recovery code shown once at sign-up.
import { createHmac, randomBytes, randomInt, scrypt, timingSafeEqual } from "node:crypto";
import { isCommonPassword } from "./password";

export const SESSION_COOKIE = "khedma_session";
export const SESSION_DAYS = 30;
const DAY = 86_400_000;
/** Shared by sign-in (server actions) and the daily renewal (proxy). */
export const SESSION_COOKIE_OPTIONS = { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: SESSION_DAYS * 86_400 } as const;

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
  const body = `${userId}.${stamp}.${now + SESSION_DAYS * DAY}`;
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

/**
 * The secret before the last rotation, or "". To rotate: move AUTH_SECRET to AUTH_SECRET_PREVIOUS, set a new
 * AUTH_SECRET, and drop the previous one after SESSION_DAYS. Sessions and saved keys signed with it keep working
 * and are re-signed with the new one on use.
 */
export const previousSecret = () => {
  const p = process.env.AUTH_SECRET_PREVIOUS ?? "";
  return p.length >= 32 ? p : "";
};

/**
 * Sliding session: a valid token signed more than a day ago comes back re-signed for another 30 days, else null.
 * The stamp is kept, so a session ended by a password change or "sign out everywhere" stays ended.
 */
export function renewSession(token: string | undefined, now: number, secret: string): string | null {
  const s = readSession(token, now, secret);
  if (!s || Number(token!.split(".")[2]) > now + (SESSION_DAYS - 1) * DAY) return null;
  return signSession(s.userId, s.stamp, now, secret);
}

/** A signed "form shown at" time for the sign-up page, so the action can refuse forms posted inhumanly fast. */
export const formStamp = (now: number, secret: string) => `${now}.${mac(`form.${now}`, secret)}`;

/** How long ago the form was shown, in ms, or null when the stamp is missing or forged. */
export function formAge(stamp: string, now: number, secret: string): number | null {
  const [at, sig] = stamp.split(".");
  const want = Buffer.from(mac(`form.${at}`, secret));
  const got = Buffer.from(sig ?? "");
  return /^\d+$/.test(at) && want.length === got.length && timingSafeEqual(want, got) ? now - Number(at) : null;
}

/** 16 characters in four groups, no 0/O/1/I. */
export function newRecoveryCode(): string {
  const abc = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const c = Array.from({ length: 16 }, () => abc[randomInt(abc.length)]).join("");
  return c.match(/.{4}/g)!.join("-");
}

/**
 * The normalised address, or null. Every entry point (sign-up, sign-in, reset, delete, waitlist) goes through it.
 * Deliberately loose: one @, a dot in the domain, no spaces. NFKC folds fullwidth forms ("＠") to ASCII, then only
 * printable ASCII passes, so a Cyrillic "а" cannot make a look-alike of an existing address. ponytail: no internationalised addresses; allow IDN
 * (punycode) domains if a student ever needs one.
 */
export function checkEmail(raw: string): string | null {
  const e = raw.normalize("NFKC").trim().toLowerCase();
  return e.length <= 254 && /^[!-~]+$/.test(e) && /^[^@]+@[^@]+\.[^@]+$/.test(e) ? e : null;
}

/** Long enough and not one of the first guesses. Sign-in never checks it, so older passwords keep working. */
export const checkPassword = (p: string, email = "") => p.length >= 10 && p.length <= 256 && !isCommonPassword(p, email);
