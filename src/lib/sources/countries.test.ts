import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { countryOf } from "../geo";
import { planSearch } from "../search/plan";
import { CATALOG, COUNTRY_FEEDS, EURES_COUNTRIES, platformLinks, type CatalogEntry } from "./catalog";
import { euresBody, mapEures } from "./eures";
import { parseRss } from "./rss";

const fx = (name: string) => readFileSync(path.join(process.cwd(), "src/lib/sources/fixtures", name), "utf8");

test("geo: Nordic, Central European and Turkish places resolve to their country", () => {
  const cases: [string, string][] = [
    ["Oslo", "NO"], ["Kgs. Lyngby", "DK"], ["København S", "DK"], ["Espoo, Finland", "FI"], ["Reykjavík", "IS"],
    ["Wien", "AT"], ["Österreich", "AT"], ["Praha 5", "CZ"], ["Brno, Czech Republic", "CZ"], ["Kraków", "PL"], ["Wrocław", "PL"],
    ["İstanbul", "TR"], ["Ankara, Türkiye", "TR"], ["Göteborg", "SE"], ["Lisboa", "PT"],
  ];
  for (const [place, code] of cases) assert.equal(countryOf(place), code, place);
  assert.notEqual(countryOf("Long Island"), "IS", "no bare 'island' alias for Iceland");
});

test("geo: Africa, Eastern Europe, Asia and Latin America places resolve, and look-alike names stay with their country", () => {
  const cases: [string, string][] = [
    ["Bucharest, Romania", "RO"], ["Cluj-Napoca", "RO"], ["Budapest", "HU"], ["Sofia, Bulgaria", "BG"], ["Athens", "GR"], ["Tallinn", "EE"], ["Riga", "LV"],
    ["Vilnius", "LT"], ["Bratislava", "SK"], ["Ljubljana", "SI"], ["Split, Croatia", "HR"], ["Le Caire", "EG"], ["Benghazi", "LY"], ["Kuwait City", "KW"],
    ["Muscat", "OM"], ["Manama", "BH"], ["Dakar", "SN"], ["Abidjan, Côte d'Ivoire", "CI"], ["Côte d’Ivoire", "CI"], ["Douala", "CM"],
    ["Kuala Lumpur", "MY"], ["Auckland", "NZ"], ["Bengaluru, Karnataka, India", "IN"], ["São Paulo", "BR"], ["Ciudad de México", "MX"], ["Santiago", "CL"],
    ["Fès", "MA"], ["Sétif", "DZ"], ["Ajman", "AE"], ["Riyadh, KSA", "SA"], ["Brisbane", "AU"], ["Esch-sur-Alzette", "LU"],
    ["Albuquerque, New Mexico", "US"], ["Santiago de Compostela", "ES"], ["Porto Alegre", "BR"], ["Porto", "PT"],
  ];
  for (const [place, code] of cases) assert.equal(countryOf(place), code, place);
});

test("eures: the new EU/EEA countries are searchable", () => {
  for (const c of ["NO", "DK", "FI", "IS", "AT", "CZ", "PL"]) assert.ok(EURES_COUNTRIES.has(c), c);
  const p = planSearch({ keywords: ["software"], countries: ["AT", "PL"], remote: "no" });
  assert.equal(p.runs.find((r) => r.kind === "eures")!.handle, "at,pl");
});

test("eures: Eastern Europe is searchable, and Greece is asked and read back under EURES' own code EL", () => {
  for (const c of ["RO", "HU", "BG", "GR", "EE", "LV", "LT", "SK", "SI", "HR"]) assert.ok(EURES_COUNTRIES.has(c), c);
  const p = planSearch({ keywords: ["engineer"], countries: ["GR", "RO"], remote: "no" });
  assert.equal(p.runs.find((r) => r.kind === "eures")!.handle, "gr,ro");
  assert.deepEqual(JSON.parse(euresBody("engineer", ["GR", "RO"])).locationCodes, ["el", "ro"]);
  const jobs = mapEures(JSON.parse(fx("eures-el.json")));
  assert.equal(jobs.length, 3);
  assert.equal(jobs[0].location, "Greece");
  assert.equal(jobs[0].company, "Job Traveler GmbH");
  assert.equal(jobs[2].location, "Germany · Greece");
  assert.equal(countryOf(jobs[0].location), "GR");
});

test("rss: 'Role // Company' titles give the employer, not a location", () => {
  const jobs = parseRss(fx("berlinstartupjobs.rss"), "https://berlinstartupjobs.com/?s=intern&feed=rss2");
  assert.equal(jobs.length, 2);
  assert.equal(jobs[0].company, "Over99");
  assert.ok(jobs[0].title.endsWith("Executive Assistant Intern — Winter 2026"), jobs[0].title);
  assert.equal(jobs[0].location, "");
  assert.equal(jobs[0].type, "stage");
});

const entry = (over: Partial<CatalogEntry>): CatalogEntry => ({ kind: "jobroom", name: "X", country: "NL", method: "html", site: "https://x", handle: { type: "none" }, keywords: true, ...over });

test("plan: a multi-country board runs once with the chosen countries it covers", () => {
  const catalog = [entry({ kind: "jobroom", name: "Expat", handle: { type: "slug", placeholder: "nl,de" }, countries: ["NL", "DE", "CH"] })];
  const p = planSearch({ keywords: ["x"], countries: ["DE", "FR", "CH"], remote: "no", catalog });
  const r = p.runs.filter((x) => x.kind === "jobroom");
  assert.deepEqual(r.map((x) => [x.handle, x.country]), [["de,ch", "DE"]]);
  assert.equal(planSearch({ keywords: ["x"], countries: ["FR"], remote: "no", catalog }).runs.filter((x) => x.kind === "jobroom").length, 0);
});

test("plan: keyed country boards run only once their key is set", () => {
  const catalog = [entry({ kind: "reed", country: "GB", needsEnv: ["REED_KEY"] })];
  const run = (missingEnv?: string[]) => planSearch({ keywords: ["x"], countries: ["GB"], remote: "no", catalog, missingEnv }).runs.some((r) => r.kind === "reed");
  assert.equal(run(), false, "unknown key state: never run");
  assert.equal(run(["reed"]), false);
  assert.equal(run([]), true);
});

test("plan: a saved country feed runs only for its country", () => {
  const feed = COUNTRY_FEEDS.find((f) => f.country === "DK")!;
  const saved = [{ id: 9, kind: "rss", label: feed.label, handle: feed.handle }, { id: 10, kind: "rss", label: "Blog", handle: "https://acme.example/jobs.rss" }];
  const dk = planSearch({ keywords: ["x"], countries: ["DK"], remote: "no", enabledSources: saved });
  assert.ok(dk.runs.some((r) => r.handle === feed.handle));
  const tn = planSearch({ keywords: ["x"], countries: ["TN"], remote: "no", enabledSources: saved });
  assert.ok(!tn.runs.some((r) => r.handle === feed.handle));
  assert.deepEqual(tn.skipped, [{ label: feed.label, reason: "country" }]);
  assert.ok(tn.runs.some((r) => r.handle === "https://acme.example/jobs.rss"), "other feeds still always run");
});

test("links: Egypt and Malaysia get their own boards' searches and Indeed's local site", () => {
  const urls = platformLinks(["data engineer"], ["EG", "MY"]).map((l) => l.url);
  assert.ok(urls.includes("https://wuzzuf.net/search/jobs/?q=data%20engineer"));
  assert.ok(urls.includes("https://my.jobstreet.com/data-engineer-jobs"));
  assert.ok(urls.includes("https://eg.indeed.com/jobs?q=data%20engineer&l=Egypt"));
  assert.ok(urls.includes("https://malaysia.indeed.com/jobs?q=data%20engineer&l=Malaysia"));
  assert.ok(!urls.some((u) => u.includes("rekrute")), "Moroccan boards stay out of an Egypt search");
});

test("rss: EU Careers traineeships become internships at each institution, closed programmes left out", () => {
  const jobs = parseRss(fx("eu-traineeships.rss"), "https://eu-careers.europa.eu/node/66/rss_en");
  assert.deepEqual(jobs.map((j) => [j.title, j.company, j.location, j.type]), [
    ["Traineeship – European Union Agency for Law Enforcement Training (CEPOL)", "European Union Agency for Law Enforcement Training (CEPOL)", "Budapest, Brussels", "stage"],
    ["Traineeship – European Agency for Safety and Health at Work (EU-OSHA)", "European Agency for Safety and Health at Work (EU-OSHA)", "Bilbao, Brussels", "stage"],
  ]);
  assert.match(jobs[0].description, /Duration: 6-12 months/);
  assert.equal(jobs[0].url, "https://www.cepol.europa.eu/work/careers/traineeships");
});

test("catalog: every new country has at least one readable board", () => {
  for (const c of ["SE", "NO", "PL", "AT", "CZ", "PT", "ES", "NL"]) {
    assert.ok(CATALOG.some((e) => !e.linkOnly && (e.country === c || e.countries?.includes(c as CatalogEntry["country"]))), c);
  }
});
