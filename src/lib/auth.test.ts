// Account primitives for hosted mode: password and recovery-code hashing, the signed session cookie, input checks.
import { test } from "node:test";
import assert from "node:assert/strict";
import { checkEmail, checkPassword, hashSecret, newRecoveryCode, readSession, signSession, verifySecret } from "./auth";

const SECRET = "x".repeat(32);

test("a hashed secret verifies only with the same secret", async () => {
  const h = await hashSecret("correct horse battery");
  assert.match(h, /^scrypt\$/);
  assert.equal(await verifySecret("correct horse battery", h), true);
  assert.equal(await verifySecret("correct horse batterz", h), false);
  assert.notEqual(await hashSecret("correct horse battery"), h, "salted: same input, different hash");
  assert.equal(await verifySecret("anything", "garbage"), false);
});

test("a session reads back its user and stamp until it expires", () => {
  const now = 1_000_000;
  const tok = signSession("u42", "st1", now, SECRET);
  assert.deepEqual(readSession(tok, now + 1000, SECRET), { userId: "u42", stamp: "st1" });
  assert.equal(readSession(tok, now + 31 * 86_400_000, SECRET), null, "expired after 30 days");
});

test("a forged or altered session is refused", () => {
  const tok = signSession("u42", "st1", 0, SECRET);
  assert.equal(readSession(tok, 1, "y".repeat(32)), null, "other secret");
  assert.equal(readSession(tok.replace("u42", "u43"), 1, SECRET), null, "other user");
  for (const bad of ["", "a.b", "a.b.c.d.e", undefined]) assert.equal(readSession(bad, 1, SECRET), null);
});

test("recovery codes are long, readable and distinct", () => {
  const a = newRecoveryCode();
  assert.match(a, /^[A-Z2-9]{4}(-[A-Z2-9]{4}){3}$/);
  assert.notEqual(a, newRecoveryCode());
});

test("e-mail and password checks", () => {
  assert.equal(checkEmail("  Ana@Example.TN "), "ana@example.tn");
  for (const bad of ["", "ana", "ana@", "@x.tn", "a b@x.tn", `${"a".repeat(250)}@x.tn`]) assert.equal(checkEmail(bad), null, bad);
  assert.equal(checkPassword("short"), false);
  assert.equal(checkPassword("long enough pass"), true);
  assert.equal(checkPassword("x".repeat(257)), false);
});
