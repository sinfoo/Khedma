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

test("every page and route in the app is reachable online as intended, none left closed by accident", async () => {
  const { readdirSync, statSync } = await import("node:fs");
  const path = await import("node:path");
  const APP = path.join(import.meta.dirname, "..", "app");
  const walk = (dir: string): string[] => readdirSync(dir).flatMap((f) => (statSync(path.join(dir, f)).isDirectory() ? walk(path.join(dir, f)) : [path.join(dir, f)]));
  // A file path becomes its URL: route groups dropped, [param] filled, page/route file names removed.
  const urls = walk(APP)
    .filter((f) => ["page.tsx", "route.ts"].includes(path.basename(f)))
    .map((f) => "/" + path.relative(APP, path.dirname(f)).split(path.sep).filter((s) => s && !/^\(.*\)$/.test(s)).map((s) => s.replace(/^\[\.*(\w+)\]$/, "1")).join("/"))
    .map((u) => (u === "/" ? u : u.replace(/\/$/, "")));
  assert.ok(urls.length > 20, "found no pages: fix the walk");
  // Local-only on purpose: the browser extension authenticates with a per-install token.
  const localOnly = (u: string) => u.startsWith("/api/extension");
  for (const u of urls) if (!localOnly(u)) assert.equal(hostedRoute(u, "GET", true), "pass", `${u} is closed online even when signed in`);
});

test("a Turso stream dropped mid-scan is recognised, other errors are not", async () => {
  const { streamExpired } = await import("./turso");
  assert.ok(streamExpired(new Error('Hrana(Api("status=404 Not Found, body={\\"error\\":\\"stream not found: b7cb323b:2af5561\\"}"))')));
  assert.ok(!streamExpired(new Error("UNIQUE constraint failed: jobs.url")));
});
