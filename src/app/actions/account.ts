"use server";

// Online accounts: sign-up, sign-in, reset with the recovery code, sign-out, deletion. No e-mail is ever sent.
import { randomBytes } from "node:crypto";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { HOSTED } from "@/lib/hosted";
import { ACCOUNT_CAP, accountCount, allowAttempt, audit, auditLog, authSecret, core, registrationsFull, sessionUser, userDb, type AuditEntry } from "@/lib/accounts";
import { SESSION_COOKIE, SESSION_COOKIE_OPTIONS, checkEmail, checkPassword, formAge, hashSecret, newRecoveryCode, signSession, verifySecret } from "@/lib/auth";
import { LOCALE_COOKIE, THEME_COOKIE } from "@/lib/i18n/server";
import { createDatabase, deleteDatabase } from "@/lib/turso";

export type AuthResult = {
  error?: "input" | "weak" | "taken" | "wrong" | "wrongCode" | "confirmEmail" | "limit" | "full" | "server";
  recovery?: string;
  ok?: boolean;
} | null;

type Account = { id: string; email: string; pass: string; recovery: string; stamp: string; locale: string; theme: string };

const HOUR = 3_600_000;
/** A person needs more than this between seeing the sign-up form and sending it; a script does not. */
const MIN_FORM_MS = 2_500;
/** Compared against when the e-mail has no account, so a miss costs the same time as a wrong password. */
const DUMMY = "scrypt$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";

async function ip(): Promise<string> {
  return (await headers()).get("x-forwarded-for")?.split(",")[0].trim() || "unknown";
}
const ua = async () => (await headers()).get("user-agent") ?? "";

async function startSession(id: string, stamp: string) {
  (await cookies()).set(SESSION_COOKIE, signSession(id, stamp, Date.now(), authSecret()), SESSION_COOKIE_OPTIONS);
}

const field = (fd: FormData, k: string) => String(fd.get(k) ?? "");
const newStamp = () => randomBytes(6).toString("hex");
const byEmail = (email: string) => core().prepare("SELECT * FROM accounts WHERE email = ?").get(email) as Account | undefined;
const byId = (id: string) => core().prepare("SELECT * FROM accounts WHERE id = ?").get(id) as Account | undefined;
/** "input" when too short, "weak" when long enough but one of the first guesses. */
const passwordError = (p: string, email: string) => (p.length < 10 || p.length > 256 ? "input" : !checkPassword(p, email) ? "weak" : null);

/** This browser's language and theme, as the prefs switches store them. */
async function cookiePrefs() {
  const c = await cookies();
  const locale = c.get(LOCALE_COOKIE)?.value;
  const theme = c.get(THEME_COOKIE)?.value;
  return { locale: locale === "en" || locale === "fr" ? locale : "", theme: theme === "light" || theme === "dark" || theme === "system" ? theme : "" };
}

/**
 * Keep this browser's language and theme on the account, so the next sign-in on another device restores them.
 * Called on sign-up and sign-out; the prefs switches can call it too.
 */
export async function rememberPrefs() {
  const id = HOSTED ? sessionUser() : null;
  if (!id) return;
  const p = await cookiePrefs();
  core().prepare("UPDATE accounts SET locale = COALESCE(NULLIF(?, ''), locale), theme = COALESCE(NULLIF(?, ''), theme) WHERE id = ?").run(p.locale, p.theme, id);
}

export async function signUp(_prev: AuthResult, fd: FormData): Promise<AuthResult> {
  if (!HOSTED) return { error: "server" };
  const email = checkEmail(field(fd, "email"));
  const password = field(fd, "password");
  if (!email) return { error: "input" };
  const weak = passwordError(password, email);
  if (weak) return { error: weak };
  // Honeypot (a field people never see) and time-to-submit: bots get the generic answer.
  const age = formAge(field(fd, "ts"), Date.now(), authSecret());
  if (field(fd, "website") || age === null || age < MIN_FORM_MS) return { error: "server" };
  if (!allowAttempt(await ip(), "signup", 5, 24 * HOUR)) return { error: "limit" };
  if (byEmail(email)) return { error: "taken" };
  if (registrationsFull()) return { error: "full" };
  const id = randomBytes(8).toString("hex");
  const stamp = newStamp();
  const recovery = newRecoveryCode();
  try {
    await createDatabase(userDb(id));
  } catch (e) {
    console.error("signup: database", e);
    return { error: (e as Error).message.includes("limit") ? "full" : "server" };
  }
  const prefs = await cookiePrefs();
  try {
    core()
      .prepare("INSERT INTO accounts (id, email, pass, recovery, stamp, locale, theme) VALUES (?, ?, ?, ?, ?, ?, ?)")
      .run(id, email, await hashSecret(password), await hashSecret(recovery), stamp, prefs.locale, prefs.theme);
  } catch {
    await deleteDatabase(userDb(id)).catch(() => {});
    return { error: "taken" }; // the same address, signed up a moment earlier
  }
  // The Turso free plan's database ceiling: warn the operator from 80 % of the cap. Counts only, no address.
  const n = accountCount();
  if (n >= ACCOUNT_CAP * 0.8) console.warn(`accounts: ${n}/${ACCOUNT_CAP} of the cap used; raise ACCOUNT_CAP or the Turso plan before sign-ups close`);
  audit(id, "signup", await ua());
  await startSession(id, stamp);
  return { recovery };
}

export async function signIn(_prev: AuthResult, fd: FormData): Promise<AuthResult> {
  if (!HOSTED) return { error: "server" };
  const email = checkEmail(field(fd, "email"));
  const password = field(fd, "password");
  if (!email || !password) return { error: "wrong" };
  if (!allowAttempt(await ip(), "signin", 10, HOUR / 4)) return { error: "limit" };
  // Per address too, so one account cannot be guessed at from many IPs.
  if (!allowAttempt(`email:${email}`, "signin", 10, HOUR)) return { error: "limit" };
  const a = byEmail(email);
  const ok = await verifySecret(password, a?.pass ?? DUMMY);
  if (!a || !ok) return { error: "wrong" };
  await startSession(a.id, a.stamp);
  // The language and theme this account last used, on any device.
  const c = await cookies();
  const YEAR = 365 * 86_400;
  if (a.locale) c.set(LOCALE_COOKIE, a.locale, { maxAge: YEAR, path: "/", sameSite: "lax" });
  if (a.theme) c.set(THEME_COOKIE, a.theme, { maxAge: YEAR, path: "/", sameSite: "lax" });
  audit(a.id, "signin", await ua());
  redirect("/app");
}

export async function resetPassword(_prev: AuthResult, fd: FormData): Promise<AuthResult> {
  if (!HOSTED) return { error: "server" };
  const email = checkEmail(field(fd, "email"));
  const code = field(fd, "code").toUpperCase().replace(/[^A-Z0-9]/g, "").replace(/(.{4})(?=.)/g, "$1-");
  const password = field(fd, "password");
  if (!email) return { error: "input" };
  const weak = passwordError(password, email);
  if (weak) return { error: weak };
  if (!allowAttempt(await ip(), "reset", 5, HOUR)) return { error: "limit" };
  const a = byEmail(email);
  const ok = await verifySecret(code, a?.recovery ?? DUMMY);
  if (!a || !ok) return { error: "wrongCode" };
  const stamp = newStamp(); // ends every other session of this account
  const recovery = newRecoveryCode();
  core().prepare("UPDATE accounts SET pass = ?, recovery = ?, stamp = ? WHERE id = ?").run(await hashSecret(password), await hashSecret(recovery), stamp, a.id);
  audit(a.id, "reset", await ua());
  await startSession(a.id, stamp);
  return { recovery };
}

/** Change the password with the current one. Every other session of the account ends (new stamp). */
export async function changePassword(_prev: AuthResult, fd: FormData): Promise<AuthResult> {
  const id = HOSTED ? sessionUser() : null;
  if (!id) return { error: "server" };
  const a = byId(id);
  const next = field(fd, "password");
  const weak = passwordError(next, a?.email ?? "");
  if (weak) return { error: weak };
  if (!allowAttempt(`user:${id}`, "change", 5, HOUR)) return { error: "limit" };
  if (!a || !(await verifySecret(field(fd, "current"), a.pass))) return { error: "wrong" };
  const stamp = newStamp();
  core().prepare("UPDATE accounts SET pass = ?, stamp = ? WHERE id = ?").run(await hashSecret(next), stamp, id);
  audit(id, "password", await ua());
  await startSession(id, stamp);
  return { ok: true };
}

/** A new recovery code, after the password. The old code stops working; sessions are kept. */
export async function regenerateRecovery(_prev: AuthResult, fd: FormData): Promise<AuthResult> {
  const id = HOSTED ? sessionUser() : null;
  if (!id) return { error: "server" };
  if (!allowAttempt(`user:${id}`, "recovery", 5, HOUR)) return { error: "limit" };
  const a = byId(id);
  if (!a || !(await verifySecret(field(fd, "password"), a.pass))) return { error: "wrong" };
  const recovery = newRecoveryCode();
  core().prepare("UPDATE accounts SET recovery = ? WHERE id = ?").run(await hashSecret(recovery), id);
  audit(id, "recovery", await ua());
  return { recovery };
}

/** Sign out on every device: a new stamp invalidates every session cookie of the account, this one included. */
export async function signOutEverywhere() {
  const id = HOSTED ? sessionUser() : null;
  if (id) {
    await rememberPrefs().catch(() => {});
    core().prepare("UPDATE accounts SET stamp = ? WHERE id = ?").run(newStamp(), id);
    audit(id, "signoutAll", await ua());
  }
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/login");
}

export async function signOut() {
  await rememberPrefs().catch(() => {}); // never blocks signing out
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/");
}

/** Deletion needs the account's e-mail typed out and the password. Its history goes with it. */
export async function deleteAccount(_prev: AuthResult, fd: FormData): Promise<AuthResult> {
  const id = HOSTED ? sessionUser() : null;
  if (!id) return { error: "server" };
  const a = byId(id);
  if (!a) return { error: "server" };
  if (checkEmail(field(fd, "email")) !== a.email) return { error: "confirmEmail" };
  if (!allowAttempt(`user:${id}`, "delete", 5, HOUR)) return { error: "limit" };
  if (!(await verifySecret(field(fd, "password"), a.pass))) return { error: "wrong" };
  try {
    await deleteDatabase(userDb(id));
  } catch (e) {
    console.error("delete account: database", e);
    return { error: "server" };
  }
  core().prepare("DELETE FROM accounts WHERE id = ?").run(id);
  core().prepare("DELETE FROM audit WHERE account = ?").run(id);
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/");
}

/** "Registrations are full": leave an address to hear when places open. Follow-up is by hand (no mail service). */
export async function joinWaitlist(_prev: AuthResult, fd: FormData): Promise<AuthResult> {
  if (!HOSTED) return { error: "server" };
  const email = checkEmail(field(fd, "email"));
  if (!email) return { error: "input" };
  if (!allowAttempt(await ip(), "waitlist", 5, 24 * HOUR)) return { error: "limit" };
  core().prepare("INSERT OR IGNORE INTO waitlist (email, at) VALUES (?, ?)").run(email, Date.now());
  return { ok: true };
}

/** The signed-in account's e-mail and recent history, for the account page. */
export async function accountInfo(): Promise<{ email: string; history: AuditEntry[] } | null> {
  const id = HOSTED ? sessionUser() : null;
  const a = id ? byId(id) : undefined;
  return a ? { email: a.email, history: auditLog(a.id) } : null;
}
