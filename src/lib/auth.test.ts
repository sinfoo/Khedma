// Account primitives for hosted mode: password and recovery-code hashing, the signed session cookie, input checks.
import { test } from "node:test";
import assert from "node:assert/strict";
import { checkEmail, checkPassword, formAge, formStamp, hashSecret, newRecoveryCode, readSession, previousSecret, renewSession, signSession, verifySecret } from "./auth";
import { passwordScore } from "./password";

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
  // Look-alikes: Cyrillic letters are refused, fullwidth forms fold to the plain address.
  assert.equal(checkEmail("аna@example.tn"), null, "Cyrillic a");
  assert.equal(checkEmail("ana＠example.tn"), "ana@example.tn");
  assert.equal(checkEmail("ana@exämple.tn"), null);
});

test("common passwords are refused, strong ones score higher", () => {
  for (const bad of ["password123", "Azerty12345", "1234567890", "motdepasse!", "qwertyuiop", "aaaaaaaaaaaa", "Tunisie2024!", "98765432101"])
    assert.equal(checkPassword(bad), false, bad);
  assert.equal(checkPassword("ana.ben.salah1", "ana.ben.salah@x.tn"), false, "the e-mail's own name");
  assert.equal(passwordScore("short"), 0);
  assert.equal(passwordScore("plainlowercase"), 2);
  assert.equal(passwordScore("Correct-Horse-Battery-9"), 3);
  assert.ok(passwordScore("long enough pass") >= 1);
});

test("a session is renewed after a day, with the same stamp", () => {
  const tok = signSession("u42", "st1", 0, SECRET);
  assert.equal(renewSession(tok, 3_600_000, SECRET), null, "fresh: no new cookie");
  const day2 = 2 * 86_400_000;
  const next = renewSession(tok, day2, SECRET)!;
  assert.deepEqual(readSession(next, day2 + 29 * 86_400_000, SECRET), { userId: "u42", stamp: "st1" });
  assert.equal(renewSession(tok, 31 * 86_400_000, SECRET), null, "expired stays expired");
  assert.equal(renewSession("forged", day2, SECRET), null);
});

test("the sign-up form stamp gives its age and refuses forgeries", () => {
  const s = formStamp(1000, SECRET);
  assert.equal(formAge(s, 5000, SECRET), 4000);
  assert.equal(formAge(s.replace("1000", "1"), 5000, SECRET), null);
  for (const bad of ["", "abc", "1000.x"]) assert.equal(formAge(bad, 5000, SECRET), null);
});

test("secret rotation: the previous secret is used only when long enough", () => {
  const was = process.env.AUTH_SECRET_PREVIOUS;
  process.env.AUTH_SECRET_PREVIOUS = "short";
  assert.equal(previousSecret(), "");
  const old = "o".repeat(32);
  process.env.AUTH_SECRET_PREVIOUS = old;
  assert.equal(previousSecret(), old);
  const token = signSession("u1", "s1", 0, old);
  assert.equal(readSession(token, 1, "n".repeat(32)), null);
  assert.deepEqual(readSession(token, 1, previousSecret()), { userId: "u1", stamp: "s1" });
  if (was === undefined) delete process.env.AUTH_SECRET_PREVIOUS;
  else process.env.AUTH_SECRET_PREVIOUS = was;
});
