"use server";

// Online accounts: sign-up, sign-in, reset with the recovery code, sign-out, deletion. No e-mail is ever sent.
import { randomBytes } from "node:crypto";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { HOSTED } from "@/lib/hosted";
import { allowAttempt, authSecret, core, sessionUser, userDb } from "@/lib/accounts";
import { SESSION_COOKIE, SESSION_DAYS, checkEmail, checkPassword, hashSecret, newRecoveryCode, signSession, verifySecret } from "@/lib/auth";
import { createDatabase, deleteDatabase } from "@/lib/turso";

export type AuthResult = { error?: "input" | "taken" | "wrong" | "wrongCode" | "limit" | "full" | "server"; recovery?: string; ok?: boolean } | null;

type Account = { id: string; email: string; pass: string; recovery: string; stamp: string };

/** Turso Free holds 100 databases: one for accounts, the rest for users, with a margin. */
const CAP = Number(process.env.ACCOUNT_CAP) || 90;
const HOUR = 3_600_000;
/** Compared against when the e-mail has no account, so a miss costs the same time as a wrong password. */
const DUMMY = "scrypt$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";

async function ip(): Promise<string> {
  return (await headers()).get("x-forwarded-for")?.split(",")[0].trim() || "unknown";
}

async function startSession(id: string, stamp: string) {
  (await cookies()).set(SESSION_COOKIE, signSession(id, stamp, Date.now(), authSecret()), {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_DAYS * 86_400,
  });
}

const field = (fd: FormData, k: string) => String(fd.get(k) ?? "");
const newStamp = () => randomBytes(6).toString("hex");
const byEmail = (email: string) => core().prepare("SELECT * FROM accounts WHERE email = ?").get(email) as Account | undefined;

export async function signUp(_prev: AuthResult, fd: FormData): Promise<AuthResult> {
  if (!HOSTED) return { error: "server" };
  const email = checkEmail(field(fd, "email"));
  const password = field(fd, "password");
  if (!email || !checkPassword(password)) return { error: "input" };
  // Honeypot: a field people never see. Bots that fill every input get the generic answer.
  if (field(fd, "website")) return { error: "server" };
  if (!allowAttempt(await ip(), "signup", 5, 24 * HOUR)) return { error: "limit" };
  if (byEmail(email)) return { error: "taken" };
  if ((core().prepare("SELECT COUNT(*) AS n FROM accounts").get() as { n: number }).n >= CAP) return { error: "full" };
  const id = randomBytes(8).toString("hex");
  const stamp = newStamp();
  const recovery = newRecoveryCode();
  try {
    await createDatabase(userDb(id));
  } catch (e) {
    console.error("signup: database", e);
    return { error: (e as Error).message.includes("limit") ? "full" : "server" };
  }
  try {
    core()
      .prepare("INSERT INTO accounts (id, email, pass, recovery, stamp) VALUES (?, ?, ?, ?, ?)")
      .run(id, email, await hashSecret(password), await hashSecret(recovery), stamp);
  } catch {
    await deleteDatabase(userDb(id)).catch(() => {});
    return { error: "taken" }; // the same address, signed up a moment earlier
  }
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
  redirect("/app");
}

export async function resetPassword(_prev: AuthResult, fd: FormData): Promise<AuthResult> {
  if (!HOSTED) return { error: "server" };
  const email = checkEmail(field(fd, "email"));
  const code = field(fd, "code").toUpperCase().replace(/[^A-Z0-9]/g, "").replace(/(.{4})(?=.)/g, "$1-");
  const password = field(fd, "password");
  if (!email || !checkPassword(password)) return { error: "input" };
  if (!allowAttempt(await ip(), "reset", 5, HOUR)) return { error: "limit" };
  const a = byEmail(email);
  const ok = await verifySecret(code, a?.recovery ?? DUMMY);
  if (!a || !ok) return { error: "wrongCode" };
  const stamp = newStamp(); // ends every other session of this account
  const recovery = newRecoveryCode();
  core().prepare("UPDATE accounts SET pass = ?, recovery = ?, stamp = ? WHERE id = ?").run(await hashSecret(password), await hashSecret(recovery), stamp, a.id);
  await startSession(a.id, stamp);
  return { recovery };
}

/** Change the password with the current one. Every other session of the account ends (new stamp). */
export async function changePassword(_prev: AuthResult, fd: FormData): Promise<AuthResult> {
  const id = HOSTED ? sessionUser() : null;
  if (!id) return { error: "server" };
  const next = field(fd, "password");
  if (!checkPassword(next)) return { error: "input" };
  if (!allowAttempt(`user:${id}`, "change", 5, HOUR)) return { error: "limit" };
  const a = core().prepare("SELECT * FROM accounts WHERE id = ?").get(id) as Account | undefined;
  if (!a || !(await verifySecret(field(fd, "current"), a.pass))) return { error: "wrong" };
  const stamp = newStamp();
  core().prepare("UPDATE accounts SET pass = ?, stamp = ? WHERE id = ?").run(await hashSecret(next), stamp, id);
  await startSession(id, stamp);
  return { ok: true };
}

/** Sign out on every device: a new stamp invalidates every session cookie of the account, this one included. */
export async function signOutEverywhere() {
  const id = HOSTED ? sessionUser() : null;
  if (id) core().prepare("UPDATE accounts SET stamp = ? WHERE id = ?").run(newStamp(), id);
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/login");
}

export async function signOut() {
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/");
}

export async function deleteAccount(_prev: AuthResult, fd: FormData): Promise<AuthResult> {
  const id = HOSTED ? sessionUser() : null;
  if (!id) return { error: "server" };
  const a = core().prepare("SELECT * FROM accounts WHERE id = ?").get(id) as Account | undefined;
  if (!a || !(await verifySecret(field(fd, "password"), a.pass))) return { error: "wrong" };
  try {
    await deleteDatabase(userDb(id));
  } catch (e) {
    console.error("delete account: database", e);
    return { error: "server" };
  }
  core().prepare("DELETE FROM accounts WHERE id = ?").run(id);
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/");
}

/** The signed-in account's e-mail, for the account page. */
export async function accountEmail(): Promise<string | null> {
  const id = HOSTED ? sessionUser() : null;
  return id ? ((core().prepare("SELECT email FROM accounts WHERE id = ?").get(id) as { email: string } | undefined)?.email ?? null) : null;
}
