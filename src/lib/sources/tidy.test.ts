import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanText } from "./html";
import { cleanCompany, normalizePlace, tidyJob } from "./tidy";

test("cleanText: entities (even double-encoded), tags, zero-width and odd spaces", () => {
  assert.equal(cleanText("R&amp;amp;D  Engineer&nbsp;(H/F)"), "R&D Engineer (H/F)");
  assert.equal(cleanText("<b>Stage</b>​ PFE –\tData"), "Stage PFE – Data");
  assert.equal(cleanText("Développeur".normalize("NFD")), "Développeur");
  assert.equal(cleanText("Salary < 50k"), "Salary < 50k", "a lone < is text, not a tag");
});

test("cleanCompany strips one trailing legal form only", () => {
  assert.equal(cleanCompany("Acme SARL"), "Acme");
  assert.equal(cleanCompany("Globex, Inc."), "Globex");
  assert.equal(cleanCompany("Swisslinx AG"), "Swisslinx");
  assert.equal(cleanCompany("Société Générale S.A."), "Société Générale");
  assert.equal(cleanCompany("SA"), "SA", "nothing left: keep the name");
  assert.equal(cleanCompany("Sagemcom"), "Sagemcom", "a word starting like a legal form stays");
});

test("normalizePlace: Tunisian places in one form, everything else untouched", () => {
  assert.equal(normalizePlace("Grand Tunis"), "Tunis, Tunisia");
  assert.equal(normalizePlace("Tunis, TN"), "Tunis, Tunisia");
  assert.equal(normalizePlace("Tunisie"), "Tunisia");
  assert.equal(normalizePlace("TN"), "Tunisia");
  assert.equal(normalizePlace("Sfax - Tunisie"), "Sfax, Tunisia");
  assert.equal(normalizePlace("gabes, tunisia"), "Gabès, Tunisia");
  assert.equal(normalizePlace("Lac 2, Tunis, Tunisie"), "Lac 2, Tunis, Tunisia");
  assert.equal(normalizePlace("Nashville, TN"), "Nashville, TN", "Tennessee, not Tunisia");
  assert.equal(normalizePlace("Remote, Tunisia"), "Remote, Tunisia");
  assert.equal(normalizePlace("Paris, France"), "Paris, France");
  assert.equal(normalizePlace(""), "");
});

test("tidyJob cleans title, company and place, and leaves the rest", () => {
  const j = tidyJob({ title: " Stage&nbsp;PFE ", company: "Acme SARL", location: "Grand Tunis", remote: false, url: "https://x.tn/1", source: "keejob", type: "pfe", description: "<p>x</p>", tags: [], posted_at: null, deadline: null });
  assert.deepEqual([j.title, j.company, j.location, j.description], ["Stage PFE", "Acme", "Tunis, Tunisia", "<p>x</p>"]);
});
