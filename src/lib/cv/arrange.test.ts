import { test } from "node:test";
import assert from "node:assert/strict";
import { arrangeCv, EMPTY_LAYOUT, layoutSections, normalizeLayout, tailorCv } from "./arrange";
import { cvQuality } from "./quality";

const CV = `# Sami Trabelsi

sami@example.com · +216 22 333 444

## Education

### ENIT · Software engineering · 2022 - 2025

## Experience

### Intern · Vermeg · Jun 2024 - Aug 2024
- Wrote unit tests for the billing service
- Built a REST API in Spring Boot used by 4 teams
- Set up Docker images for the CI pipeline

## Skills

- **Languages**: Java, Python, JavaScript
- **Tools**: Git, Docker, Kubernetes

## Hobbies

- Chess
`;

test("layout: order, hide and rename sections without touching their text", () => {
  const layout = normalizeLayout({ order: ["experience", "skills"], hidden: ["interests"], rename: { education: "Studies" }, junk: 1 });
  const out = arrangeCv(CV, layout);
  assert.deepEqual(layoutSections(out).map((s) => s.title), ["Experience", "Skills", "Studies"]);
  assert.ok(!out.includes("Chess"));
  assert.ok(out.includes("- Built a REST API in Spring Boot used by 4 teams"));
  assert.ok(out.startsWith("# Sami Trabelsi\n\nsami@example.com"));
  assert.equal(arrangeCv(CV, EMPTY_LAYOUT), CV, "an empty layout returns the text untouched");
  assert.deepEqual(normalizeLayout({ order: "x", rename: { a: 3 } }), EMPTY_LAYOUT);
});

test("tailoring for an offer only reorders lines and skill items", () => {
  const out = tailorCv(CV, "Backend intern: Spring Boot, Docker, Kubernetes. Python is a plus.");
  const sorted = (s: string) => s.split("\n").flatMap((l) => l.replace(/^- \*\*[^*]+\*\*: /, "").split(/,\s*/)).sort();
  assert.deepEqual(sorted(out), sorted(CV), "a permutation: nothing added, nothing dropped");
  const exp = out.split("\n").filter((l) => l.startsWith("- ") && !l.includes("**"));
  assert.equal(exp[0], "- Built a REST API in Spring Boot used by 4 teams");
  assert.ok(out.includes("- **Languages**: Python, Java, JavaScript"));
  assert.ok(out.includes("- **Tools**: Docker, Kubernetes, Git"));
  assert.equal(tailorCv(CV, "no known skill here"), CV);
});

test("content checks: weak openers, numbers, tense, ID numbers, clichés", () => {
  const md = `# A B

## Experience

### Intern · Acme · Jun 2024 - Present
- Responsible for the deployment of the reporting tool
- Built the reporting tool for 3 teams

### Intern · Beta · 2022 - 2023
- Design the new onboarding screens for 2 apps

## Personal

- CIN: 01234567

## Summary

Passionate developer who loves robust code.
`;
  const ids = cvQuality(md).map((f) => `${f.id}:${f.line.slice(0, 14)}`);
  assert.ok(ids.includes("weakStart:Responsible fo"));
  assert.ok(ids.includes("noNumber:Responsible fo"));
  assert.ok(!ids.includes("noNumber:Built the repo"));
  assert.ok(ids.includes("tense:Built the repo"), "current role, past tense");
  assert.ok(ids.includes("tense:Design the new"), "ended role, present tense");
  assert.ok(ids.some((x) => x.startsWith("idNumber:")));
  assert.ok(ids.some((x) => x.startsWith("buzzword:")));
  assert.equal(cvQuality(md).find((f) => f.id === "weakStart")?.better, "Managed the deployment of the reporting tool");
});
