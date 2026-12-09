import { test } from "node:test";
import assert from "node:assert/strict";
import { dedupeByTitle, pathsForRoles, titleHas } from "./paths";

test("a role-path step matches its skill as a whole word only", () => {
  assert.ok(titleHas("Programmation en C pour l'embarqué", "C"));
  assert.ok(!titleHas("Docker for beginners", "C"));
  assert.ok(!titleHas("C++ fundamentals", "C"));
  assert.ok(!titleHas("Digital marketing", "Git"));
  assert.ok(titleHas("Node.js: the complete guide", "Node.js"));
});

test("target roles pick their learning paths, in French or English, as whole words", () => {
  assert.deepEqual(pathsForRoles(["Analyste de données", "Développeur Web"]).map((p) => p.key), ["data-analyst", "web-developer"]);
  assert.deepEqual(pathsForRoles(["Stage PFE DevOps"]).map((p) => p.key), ["devops"]);
  assert.deepEqual(pathsForRoles(["Webmaster"]).map((p) => p.key), []);
  assert.deepEqual(pathsForRoles([]), []);
});

test("the same course from two catalogs is listed once", () => {
  const list = [{ title: "Introduction to Python", id: 1 }, { title: "introduction to python!", id: 2 }, { title: "Python avancé", id: 3 }];
  assert.deepEqual(dedupeByTitle(list).map((c) => c.id), [1, 3]);
});
