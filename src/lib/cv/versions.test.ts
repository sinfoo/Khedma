import { test } from "node:test";
import assert from "node:assert/strict";
import { MAIN_ID, normalizeVersions, versionMarkdown, normalizeVersion } from "./versions";

const CV = "# A B\n\na@b.co\n\n## Compétences\n\n- Java, Docker\n\n## Formation\n\n### ENIT · 2022 - 2025\n";

test("versions: main first, unique ids, own text only off main", () => {
  const list = normalizeVersions([{ id: "data", name: "Data", md: "x" }, { id: "data" }, { id: MAIN_ID, md: "ignored" }, { id: "bad id!" }]);
  assert.deepEqual(list.map((v) => v.id), [MAIN_ID, "data", "v3"]);
  assert.equal(list[0].md, "", "the main version always follows the profile CV");
  assert.equal(normalizeVersions(null).length, 1);
});

test("a version prints its layout, its section language, and offer order", () => {
  const v = normalizeVersion({ id: "web", labels: "en", layout: { order: ["education"] } });
  const out = versionMarkdown(v, CV, "fr");
  assert.match(out, /## Education[\s\S]*## Skills/);
  const ats = normalizeVersion({ id: "a", style: { template: "ats" } });
  assert.match(versionMarkdown(ats, CV, "en"), /## Skills/, "the ATS template prints standard headings");
  assert.equal(versionMarkdown(normalizeVersion({ id: "b" }), CV, "fr"), CV, "as written: untouched");
  assert.match(versionMarkdown(normalizeVersion({ id: "c" }), CV, "fr", "Docker"), /- Java, Docker|- Docker, Java/);
  assert.match(versionMarkdown(normalizeVersion({ id: "c" }), CV, "fr", "Docker et Kubernetes"), /- Docker, Java/);
});
