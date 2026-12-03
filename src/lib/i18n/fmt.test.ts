import { test } from "node:test";
import assert from "node:assert/strict";
import { fmt } from "./dict";

test("fmt plurals: one or other, and a branch can hold {vars}", () => {
  assert.equal(fmt("{n} {n:offre|offres}", { n: 1 }), "1 offre");
  assert.equal(fmt("{n} {n:offre|offres}", { n: 3 }), "3 offres");
  assert.equal(fmt("Évaluer {n:la meilleure|les {n} meilleures}", { n: 1 }), "Évaluer la meilleure");
  assert.equal(fmt("Évaluer {n:la meilleure|les {n} meilleures}", { n: 20 }), "Évaluer les 20 meilleures");
});
