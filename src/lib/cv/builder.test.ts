import { test } from "node:test";
import assert from "node:assert/strict";
import { answersText, buildCvMarkdown, conventionFor, EMPTY_BUILDER, firstMissing, fmtMonth, fromMarkdown, mergeImport, needsNumber, normalizeBuilder, sectionOrder, suggestSkills, weakStart, writeBullets, type BuilderState } from "./builder";
import { parseCv } from "./sectionize";
import { checkFacts } from "./facts";
import { atsVerify } from "./ats-check";

const story = { id: "p1", title: "Room booking app", org: "", place: "", from: "2024-02", to: "2024-06", current: false, bullets: [] };

test("offline bullet writer: action verb, tools, purpose, result, nothing else", () => {
  const [b] = writeBullets({ problem: "cut the time students spent booking rooms", built: "I built a room booking web app", tools: "React, Node.js", result: "used by 300 students" }, "en");
  assert.equal(b, "Built a room booking web app with React, Node.js to cut the time students spent booking rooms, used by 300 students.");
  const fr = writeBullets({ problem: "réduire les pannes", built: "j'ai conçu un capteur connecté", tools: "STM32", result: "" }, "fr");
  assert.deepEqual(fr, ["Conçu un capteur connecté avec STM32 pour réduire les pannes."]);
  assert.deepEqual(writeBullets({ problem: "x", built: "", tools: "", result: "" }, "en"), [], "nothing built, nothing written");
  const long = writeBullets({ problem: "help the maintenance team find failing machines before they stop the whole production line", built: "a predictive maintenance dashboard", tools: "Python, Pandas, Power BI", result: "unplanned stops fell by 25% over three months on two lines" }, "en");
  assert.equal(long.length, 2, "long text splits in two bullets");
  // Every fact of the bullets comes from the answers.
  const a = { problem: "cut booking time", built: "a booking app", tools: "React", result: "300 users, 40% faster" };
  assert.deepEqual(checkFacts(Object.values(a).join("\n"), writeBullets(a, "en").join("\n")), []);
});

test("weak openers and missing numbers", () => {
  assert.deepEqual(weakStart("- Responsible for the database migration"), { weak: "Responsible for", better: "Managed the database migration" });
  assert.equal(weakStart("Chargé de la maintenance du réseau")?.better, "Géré maintenance du réseau");
  assert.equal(weakStart("Built an API"), null);
  assert.ok(needsNumber("Built the internal booking API"));
  assert.ok(!needsNumber("Cut API latency by 40%"));
  assert.ok(needsNumber("Internship from 2023 to 2024 at Vermeg"), "years are not metrics");
});

test("conventions by country", () => {
  assert.deepEqual(conventionFor("US"), { id: "us", lang: "en", photo: "no" });
  assert.equal(conventionFor("FR").id, "fr");
  assert.equal(conventionFor("TN").photo, "common");
  assert.equal(conventionFor("GB").photo, "no");
  assert.equal(conventionFor("DE").photo, "optional");
});

test("normalizeBuilder clamps untrusted input", () => {
  const b = normalizeBuilder({ step: 99, goal: { kind: "hack", country: "fr<script>" }, projects: Array(20).fill({ title: "x".repeat(999), bullets: Array(20).fill("b") }), skills: ["Python", "python", 3], template: "nope" });
  assert.equal(b.step, 9);
  assert.equal(b.goal.kind, "");
  assert.equal(b.goal.country, "TN");
  assert.equal(b.projects.length, 8);
  assert.equal(b.projects[0].title.length, 120);
  assert.equal(b.projects[0].bullets.length, 6);
  assert.deepEqual(b.skills, ["Python"]);
  assert.equal(b.template, "classic");
  assert.deepEqual(normalizeBuilder(null), EMPTY_BUILDER);
});

const full = (): BuilderState =>
  normalizeBuilder({
    goal: { kind: "pfe", field: "software", country: "TN", lang: "fr" },
    identity: { name: "Amira Ben Salah", title: "Élève ingénieure en informatique", email: "amira@example.com", phone: "+216 22 333 444", city: "Tunis", github: "https://github.com/amira" },
    education: [{ id: "e1", school: "ENIT", degree: "Diplôme d'ingénieur", from: "2022-09", to: "2025-06", courses: "Bases de données, Réseaux", pfe: "" }],
    projects: [{ ...story, problem: "réduire le temps de réservation", built: "une application de réservation de salles", tools: "React", result: "utilisée par 300 étudiants" }],
    experience: [],
    skills: ["Python", "React", "Docker", "SQL", "Git"],
    langs: [{ name: "Arabe", level: "native" }, { name: "Anglais", level: "B2" }],
  });

test("answers become a CV that parses, prints no empty heading and reads well to an ATS", () => {
  const md = buildCvMarkdown(full());
  const doc = parseCv(md);
  assert.equal(doc.name, "Amira Ben Salah");
  assert.deepEqual(doc.sections.map((s) => s.key), ["education", "projects", "skills", "languages"], "experience skipped: no heading");
  assert.match(md, /### Diplôme d'ingénieur · ENIT · sept\. 2022 – juin 2025/);
  assert.match(md, /- Développé une application de réservation de salles avec React pour réduire le temps de réservation, utilisée par 300 étudiants\./);
  assert.match(md, /Arabe \(langue maternelle\), Anglais \(B2\)/);
  assert.ok(atsVerify(md).items.find((i) => i.id === "sections")!.ok);
  // The CV says only what the answers said.
  assert.deepEqual(checkFacts(answersText(full()), md), []);
  assert.deepEqual(parseCv(buildCvMarkdown(EMPTY_BUILDER)).sections, [], "an empty builder renders a name line only");
});

test("section order follows the goal and the template", () => {
  assert.deepEqual(sectionOrder({ goal: { ...EMPTY_BUILDER.goal, kind: "emploi" }, template: "classic" }).slice(0, 3), ["experience", "projects", "education"]);
  assert.deepEqual(sectionOrder({ goal: { ...EMPTY_BUILDER.goal, kind: "pfe" }, template: "engineering" }).slice(0, 3), ["projects", "education", "experience"]);
});

test("dates", () => {
  assert.match(fmtMonth("2024-09", "en"), /^Sept? 2024$/);
  assert.equal(fmtMonth("09/2024", "fr"), "sept. 2024");
  assert.equal(fmtMonth("2024", "fr"), "2024");
});

test("import pre-fills only what is missing, and the next step is the first unanswered one", () => {
  const md = buildCvMarkdown(full());
  const found = fromMarkdown(md);
  assert.equal(found.identity?.email, "amira@example.com");
  assert.equal(found.identity?.github, "github.com/amira");
  assert.equal(found.education?.[0].degree, "Diplôme d'ingénieur");
  assert.equal(found.education?.[0].from, "sept. 2022");
  assert.equal(found.projects?.[0].bullets.length, 1);
  assert.deepEqual(found.skills, ["Python", "React", "Docker", "SQL", "Git"]);
  assert.deepEqual(found.langs?.map((l) => l.level), ["native", "B2"]);
  const mine = normalizeBuilder({ identity: { name: "Typed by me" } });
  const merged = mergeImport(mine, found);
  assert.equal(merged.identity.name, "Typed by me", "an answer is never overwritten");
  assert.equal(merged.identity.email, "amira@example.com");
  assert.equal(firstMissing(merged), 0, "the goal is still unanswered");
  assert.equal(firstMissing({ ...merged, goal: { ...merged.goal, kind: "pfe" } }), 4, "experience is next");
});

test("skills are suggested from earlier answers", () => {
  const b = full();
  assert.deepEqual(suggestSkills({ ...b, skills: ["Python"] }), ["React"]);
});
