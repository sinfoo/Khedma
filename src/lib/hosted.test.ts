// Hosted mode's gate: which requests a public server answers before accounts exist. Default is closed.
import { test } from "node:test";
import assert from "node:assert/strict";
import { hostedRoute } from "./hosted";

test("public pages and their files are served", () => {
  for (const p of ["/", "/about", "/guide", "/soon"]) assert.equal(hostedRoute(p, "GET"), "pass", p);
  for (const p of ["/_next/static/chunks/a.js", "/_next/image", "/icon.svg", "/icon1/32", "/icon1/512", "/apple-icon", "/opengraph-image", "/manifest.webmanifest", "/favicon.ico"])
    assert.equal(hostedRoute(p, "GET"), "pass", p);
  assert.equal(hostedRoute("/", "HEAD"), "pass");
});

test("the language and theme switches may post to a public page, nothing else may write", () => {
  assert.equal(hostedRoute("/about", "POST"), "pass");
  assert.equal(hostedRoute("/about", "DELETE"), "closed");
  assert.equal(hostedRoute("/_next/static/chunks/a.js", "POST"), "closed");
});

test("the app leads to the opening-soon page", () => {
  assert.equal(hostedRoute("/app", "GET"), "soon");
  assert.equal(hostedRoute("/app/offers/12", "GET"), "soon");
  assert.equal(hostedRoute("/app/settings", "POST"), "closed");
});

test("the API, the print pages and anything unknown stay closed", () => {
  for (const p of ["/api/backup/export", "/api/extension/fill", "/api/sources/scan", "/print/1", "/khedma-clipper.js", "/apple", "/application", "/aboutx", "/icon1", "/icon1/x", "/admin"])
    for (const m of ["GET", "POST"]) assert.equal(hostedRoute(p, m), "closed", `${m} ${p}`);
});
