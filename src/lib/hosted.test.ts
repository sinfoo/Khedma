// Hosted mode's gate: which requests a public server answers, signed in or not. Default is closed.
import { test } from "node:test";
import assert from "node:assert/strict";
import { hostedRoute } from "./hosted";

test("public pages and their files are served to everyone", () => {
  for (const p of ["/", "/about", "/guide", "/login", "/signup", "/reset"]) assert.equal(hostedRoute(p, "GET", false), "pass", p);
  for (const p of ["/_next/static/chunks/a.js", "/_next/image", "/icon.svg", "/icon1/32", "/icon1/512", "/apple-icon", "/opengraph-image", "/manifest.webmanifest", "/favicon.ico"])
    assert.equal(hostedRoute(p, "GET", false), "pass", p);
  assert.equal(hostedRoute("/", "HEAD", false), "pass");
});

test("account forms and the language switch may post to their page, nothing else public may write", () => {
  assert.equal(hostedRoute("/signup", "POST", false), "pass");
  assert.equal(hostedRoute("/about", "POST", false), "pass");
  assert.equal(hostedRoute("/about", "DELETE", false), "closed");
  assert.equal(hostedRoute("/_next/static/chunks/a.js", "POST", false), "closed");
});

test("signed out, the app leads to sign-in and its API and print pages are closed", () => {
  assert.equal(hostedRoute("/app", "GET", false), "login");
  assert.equal(hostedRoute("/app/offers/12", "GET", false), "login");
  assert.equal(hostedRoute("/app/settings", "POST", false), "closed");
  for (const p of ["/api/backup/export", "/api/sources/scan", "/print/1"]) for (const m of ["GET", "POST"]) assert.equal(hostedRoute(p, m, false), "closed", `${m} ${p}`);
});

test("signed in, the app, its API and print pages are served", () => {
  for (const p of ["/app", "/app/settings", "/api/sources/scan", "/print/3"]) for (const m of ["GET", "POST"]) assert.equal(hostedRoute(p, m, true), "pass", `${m} ${p}`);
});

test("the extension endpoint and anything unknown stay closed, even signed in", () => {
  for (const p of ["/api/extension/fill", "/khedma-clipper.js", "/apple", "/application", "/apix", "/aboutx", "/icon1", "/icon1/x", "/admin", "/soon"])
    for (const s of [false, true]) assert.equal(hostedRoute(p, "GET", s), "closed", `${p} ${s}`);
});
