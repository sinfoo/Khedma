import test from "node:test";
import assert from "node:assert/strict";
import { cvQuality } from "./quality";

const CV = `# Amira Ben Ali
amira@example.com · CIN 01234567

## Experience
### Software Intern · Sofrecom · Jun 2023 – Aug 2023
- Responsible for the testing of the billing service for the team
- Build a ticket dashboard in React used by 40 agents

### Teaching Assistant · ENIT · Sep 2024 – Present
- Built weekly lab sessions on databases for 60 students, raising the pass rate by 15%
`;

test("cvQuality flags weak openers, missing numbers, wrong tense and ID numbers", () => {
  const f = cvQuality(CV);
  const has = (id: string, part: string) => f.some((x) => x.id === id && x.line.includes(part));
  assert.ok(has("weakStart", "Responsible for"), "weak opener");
  assert.ok(has("noNumber", "Responsible for"), "no number");
  assert.ok(has("tense", "Build a ticket"), "present tense under an ended role");
  assert.ok(has("tense", "Built weekly"), "past tense under a current role");
  assert.ok(has("idNumber", "CIN"), "ID number");
  assert.ok(!has("noNumber", "Build a ticket"), "a bullet with a number passes");
});
