// Guided CV builder ("Build my CV"): the answers, their sanitizing, and the Markdown CV they produce.
// Pure and client-safe. Nothing here invents a fact: every line of the CV comes from an answer.
import { extractSkills } from "@/lib/ai/heuristic";
import type { Locale } from "@/lib/types";
import { cvContact, mergeSkills, normalizeExtra, type LangLevel } from "./model";
import { FRENCH, NO_PERSONAL } from "./conventions";
import { hasMetric, startsWithAction } from "./health";
import { DOC_TEMPLATES, type DocTemplate } from "./doc-style";
import { isBullet, isDateRange, parseCv, SECTION_LABELS, splitDates, stripBullet, wordCount, type SectionKey } from "./sectionize";

export const BUILDER_STEPS = ["goal", "identity", "education", "projects", "experience", "skills", "languages", "activities", "template", "review"] as const;
export type BuilderStep = (typeof BUILDER_STEPS)[number];
export const GOAL_KINDS = ["pfe", "stage", "alternance", "emploi"] as const;
export type GoalKind = (typeof GOAL_KINDS)[number];
/** Study fields with their own example answers; anything else gets the general ones. */
export const FIELDS = ["software", "data", "embedded", "network", "other"] as const;
export type Field = (typeof FIELDS)[number];

/** A project or a job, told through four questions; the bullets are what the CV prints. */
export interface Story {
  id: string;
  title: string;
  org: string;
  place: string;
  from: string;
  to: string;
  current: boolean;
  problem: string;
  built: string;
  tools: string;
  result: string;
  bullets: string[];
}
export interface Edu {
  id: string;
  school: string;
  degree: string;
  from: string;
  to: string;
  grade: string;
  courses: string;
  pfe: string;
}
export interface Activity {
  id: string;
  name: string;
  role: string;
  result: string;
}

export interface BuilderState {
  step: number;
  skipped: BuilderStep[];
  /** The Markdown last written to the profile CV: a different profile CV was edited by hand since. */
  lastMd: string;
  goal: { kind: GoalKind | ""; field: Field | ""; country: string; lang: Locale };
  identity: { name: string; title: string; city: string; phone: string; email: string; linkedin: string; github: string; portfolio: string; photo: boolean };
  education: Edu[];
  projects: Story[];
  experience: Story[];
  skills: string[];
  langs: LangLevel[];
  certs: string[];
  activities: Activity[];
  template: DocTemplate;
}

export const EMPTY_BUILDER: BuilderState = {
  step: 0,
  skipped: [],
  lastMd: "",
  goal: { kind: "", field: "", country: "TN", lang: "fr" },
  identity: { name: "", title: "", city: "", phone: "", email: "", linkedin: "", github: "", portfolio: "", photo: false },
  education: [],
  projects: [],
  experience: [],
  skills: [],
  langs: [],
  certs: [],
  activities: [],
  template: "classic",
};

// ---------- conventions ----------
export type ConventionId = "tn" | "fr" | "eu" | "us";
export interface Convention {
  id: ConventionId;
  lang: Locale;
  /** Whether a photo is usual there: asked only when it is. */
  photo: "common" | "optional" | "no";
}
const MAGHREB = new Set(["TN", "MA", "DZ", "LY", "MR"]);

/** CV convention for the country the student applies to (Tunisian, French, European, US). */
export function conventionFor(country: string): Convention {
  const c = (country || "TN").toUpperCase();
  if (c === "US" || c === "CA") return { id: "us", lang: "en", photo: "no" };
  if (FRENCH.has(c)) return { id: "fr", lang: "fr", photo: "optional" };
  if (MAGHREB.has(c)) return { id: "tn", lang: "fr", photo: "common" };
  return { id: "eu", lang: "en", photo: NO_PERSONAL.has(c) ? "no" : "optional" };
}

// ---------- sanitizing (the client sends this state back: a trust boundary) ----------
const s = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const arr = (v: unknown, max: number) => (Array.isArray(v) ? v.slice(0, max) : []);
const id = (v: unknown, i: number) => (typeof v === "string" && /^[\w-]{1,24}$/.test(v) ? v : `x${i}`);
const strings = (v: unknown, max: number, len: number) => arr(v, max).map((x) => s(x, len)).filter(Boolean);
const pick = <T extends string>(v: unknown, all: readonly T[], d: T): T => (all.includes(v as T) ? (v as T) : d);

const story = (r: unknown, i: number): Story => {
  const x = obj(r);
  return {
    id: id(x.id, i), title: s(x.title, 120), org: s(x.org, 120), place: s(x.place, 80), from: s(x.from, 20), to: s(x.to, 20), current: x.current === true,
    problem: s(x.problem, 400), built: s(x.built, 400), tools: s(x.tools, 200), result: s(x.result, 300), bullets: strings(x.bullets, 6, 300),
  };
};

export function normalizeBuilder(raw: unknown): BuilderState {
  const r = obj(raw);
  const g = obj(r.goal);
  const idn = obj(r.identity);
  const step = Number(r.step);
  return {
    step: Number.isFinite(step) ? Math.min(BUILDER_STEPS.length - 1, Math.max(0, Math.round(step))) : 0,
    skipped: arr(r.skipped, BUILDER_STEPS.length).filter((x): x is BuilderStep => (BUILDER_STEPS as readonly unknown[]).includes(x)),
    lastMd: s(r.lastMd, 60_000),
    goal: {
      kind: (GOAL_KINDS as readonly unknown[]).includes(g.kind) ? (g.kind as GoalKind) : "",
      field: (FIELDS as readonly unknown[]).includes(g.field) ? (g.field as Field) : "",
      country: /^[A-Z]{2}$/.test(String(g.country)) ? String(g.country) : "TN",
      lang: g.lang === "en" ? "en" : "fr",
    },
    identity: {
      name: s(idn.name, 120), title: s(idn.title, 200), city: s(idn.city, 80), phone: s(idn.phone, 40), email: s(idn.email, 200),
      linkedin: s(idn.linkedin, 300), github: s(idn.github, 300), portfolio: s(idn.portfolio, 300), photo: idn.photo === true,
    },
    education: arr(r.education, 6).map((e, i) => {
      const x = obj(e);
      return { id: id(x.id, i), school: s(x.school, 120), degree: s(x.degree, 160), from: s(x.from, 20), to: s(x.to, 20), grade: s(x.grade, 80), courses: s(x.courses, 300), pfe: s(x.pfe, 300) };
    }),
    projects: arr(r.projects, 8).map(story),
    experience: arr(r.experience, 8).map(story),
    skills: mergeSkills(strings(r.skills, 60, 60), []),
    langs: normalizeExtra({ langs: r.langs }).langs,
    certs: strings(r.certs, 10, 120),
    activities: arr(r.activities, 8).map((a, i) => {
      const x = obj(a);
      return { id: id(x.id, i), name: s(x.name, 120), role: s(x.role, 120), result: s(x.result, 300) };
    }),
    template: pick(r.template, DOC_TEMPLATES, "classic"),
  };
}

// ---------- the offline bullet writer ----------
export interface Answers {
  problem: string;
  built: string;
  tools: string;
  result: string;
}

const FIRST_PERSON_OPENER = /^(?:j['’]ai|nous avons|on a|je|i've|we've|i|we|my team and i|our team)\s+/i;
const trimEnd = (x: string) => x.trim().replace(/[.;,\s]+$/, "");
const lcFirst = (x: string) => (/^\p{Lu}\p{Ll}/u.test(x) ? x.charAt(0).toLowerCase() + x.slice(1) : x);
const ucFirst = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);
const clean = (x: string) => trimEnd(x.replace(FIRST_PERSON_OPENER, ""));

/**
 * Action verb + what was built + with what + why, then the result. Offline and deterministic: only words
 * from the answers, plus one action verb when the answer does not start with one. Long text splits in two.
 */
export function writeBullets(a: Answers, lang: Locale): string[] {
  const built = clean(a.built);
  if (!built) return [];
  const fr = lang === "fr";
  let line = startsWithAction(built) ? ucFirst(built) : `${fr ? "Développé" : "Built"} ${lcFirst(built)}`;
  const tools = trimEnd(a.tools);
  if (tools && !line.toLowerCase().includes(tools.toLowerCase())) line += fr ? ` avec ${tools}` : ` with ${tools}`;
  const why = lcFirst(clean(a.problem));
  if (why) line += fr ? (/^(pour|afin|qui|car)\b/i.test(why) ? ` ${why}` : ` pour ${why}`) : /^(to|for|so)\b/i.test(why) ? ` ${why}` : ` to ${why}`;
  const result = clean(a.result);
  if (!result) return [`${line}.`];
  if (wordCount(line) + wordCount(result) <= 28) return [`${line}, ${lcFirst(result)}.`];
  return [`${line}.`, `${ucFirst(result)}.`];
}

/** Weak openers ("responsible for", "chargé de") with the stronger start that replaces them. */
const WEAK: [RegExp, string][] = [
  [/^(?:was\s+)?responsible\s+for\s+/i, "Managed "],
  [/^(?:was\s+)?in\s+charge\s+of\s+/i, "Managed "],
  [/^worked\s+on\s+/i, "Developed "],
  [/^(?:helped|assisted)\s+(?:with\s+|to\s+|in\s+)?/i, "Contributed to "],
  [/^(?:participated|was\s+involved)\s+in\s+/i, "Contributed to "],
  [/^duties\s+included\s+/i, "Handled "],
  [/^(?:responsable|charg[ée]e?)\s+d(?:e\s+|['’])(?:la\s+|l['’]|du\s+|des\s+)?/i, "Géré "],
  [/^(?:j['’]ai\s+)?particip[ée]e?\s+(?:à|a)\s+/i, "Contribué à "],
  [/^participation\s+(?:à|a)\s+/i, "Contribué à "],
  [/^(?:j['’]ai\s+)?aid[ée]e?\s+(?:à|a)\s+/i, "Contribué à "],
  [/^(?:j['’]ai\s+)?travaill[ée]e?\s+sur\s+/i, "Développé "],
];

/** The weak opener of a bullet and a rewrite that starts with a real verb; null when the bullet is fine. */
export function weakStart(bullet: string): { weak: string; better: string } | null {
  const b = stripBullet(bullet);
  for (const [re, verb] of WEAK) {
    const m = re.exec(b);
    if (m) return { weak: m[0].trim(), better: verb + b.slice(m[0].length) };
  }
  return null;
}

/** A content bullet with no number at all (years do not count): worth asking "how many, how much faster?". */
export const needsNumber = (bullet: string) => wordCount(bullet) >= 4 && !hasMetric(bullet);

// ---------- skills ----------
export const SKILL_GROUPS = ["languages", "web", "data", "devops", "embedded", "soft", "tools"] as const;
export type SkillGroup = (typeof SKILL_GROUPS)[number];
const GROUP_RE: [SkillGroup, RegExp][] = [
  ["languages", /^(?:python|java|c|c\+\+|c#|javascript|typescript|php|kotlin|swift|dart|golang|go|rust|sql|r|scala|bash)$/i],
  ["web", /react|next|angular|vue|node|express|nest|django|flask|fastapi|spring|\.net|laravel|symfony|html|css|tailwind|rest|graphql|flutter|android|ios/i],
  ["data", /sql|mongo|redis|firebase|oracle|machine learning|deep learning|nlp|vision|tensorflow|pytorch|scikit|pandas|numpy|power bi|spark|tableau|excel/i],
  ["devops", /docker|kubernetes|aws|azure|gcp|terraform|jenkins|github actions|ci\/cd|linux|git\b|jira/i],
  ["embedded", /embedded|stm32|arduino|raspberry|freertos|iot|mqtt|fpga|vhdl|matlab|networking|cisco|autocad|solidworks|catia/i],
  ["soft", /agile|scrum|teamwork|communication|leadership|uml|oop|design patterns/i],
];
export const skillGroup = (skill: string): SkillGroup => GROUP_RE.find(([, re]) => re.test(skill.trim()))?.[0] ?? "tools";

/** Skills named in the earlier answers (tools, courses, PFE, bullets) that are not chosen yet. */
export function suggestSkills(b: BuilderState): string[] {
  const text = [
    ...b.projects.flatMap((p) => [p.tools, p.built, ...p.bullets]),
    ...b.experience.flatMap((p) => [p.tools, p.built, ...p.bullets]),
    ...b.education.flatMap((e) => [e.courses, e.pfe]),
    ...b.activities.map((a) => a.result),
  ].join("\n");
  const have = new Set(b.skills.map((x) => x.toLowerCase()));
  return extractSkills(text).filter((x) => !have.has(x.toLowerCase()));
}

// ---------- progress ----------
/** Whether a step holds enough to print; "ask only what is missing" jumps to the first step that does not. */
export function stepDone(b: BuilderState, step: BuilderStep): boolean {
  switch (step) {
    case "goal": return !!b.goal.kind && !!b.goal.country;
    case "identity": return !!b.identity.name && /\S+@\S+\.\S+/.test(b.identity.email);
    case "education": return b.education.some((e) => e.school || e.degree);
    case "projects": return b.projects.some((p) => storyBullets(p, b.goal.lang).length > 0);
    case "experience": return b.experience.some((p) => storyBullets(p, b.goal.lang).length > 0);
    case "skills": return b.skills.length >= 5;
    case "languages": return b.langs.length > 0;
    case "activities": return b.activities.some((a) => a.name);
    case "template": return true;
    case "review": return false;
  }
}

export function firstMissing(b: BuilderState): number {
  const i = BUILDER_STEPS.findIndex((st) => !b.skipped.includes(st) && !stepDone(b, st));
  return i === -1 ? BUILDER_STEPS.length - 1 : i;
}

// ---------- answers → Markdown ----------
const MONTH = /^(\d{4})-(\d{2})$|^(\d{1,2})[/.-](\d{4})$/;
const CURRENT = /present|présent|aujourd['’]hui|now|current|en cours/i;

/** "2024-09" or "09/2024" → "sept. 2024" / "Sep 2024"; a year or free text stays as typed. */
export function fmtMonth(v: string, lang: Locale): string {
  const m = MONTH.exec(v.trim());
  if (!m) return v.trim();
  const y = Number(m[1] ?? m[4]);
  const mo = Number(m[2] ?? m[3]);
  if (mo < 1 || mo > 12) return v.trim();
  return new Date(Date.UTC(y, mo - 1, 1)).toLocaleDateString(lang === "fr" ? "fr-FR" : "en-GB", { month: "short", year: "numeric", timeZone: "UTC" });
}

function dates(from: string, to: string, current: boolean, lang: Locale): string {
  const a = fmtMonth(from, lang);
  const z = current ? (lang === "fr" ? "Présent" : "Present") : fmtMonth(to, lang);
  return a && z ? `${a} – ${z}` : a || z;
}

/** The bullets a story prints: the edited ones, else the ones written from its four answers. */
export const storyBullets = (p: Story, lang: Locale) => (p.bullets.length ? p.bullets : writeBullets(p, lang));

const join = (parts: string[], sep = " · ") => parts.map((x) => x.trim()).filter(Boolean).join(sep);
const shortUrl = (u: string) => u.replace(/^https?:\/\/(www\.)?/i, "").replace(/\/$/, "");

/** Section order: students lead with education, a job seeker with experience. */
export function sectionOrder(b: Pick<BuilderState, "goal" | "template">): SectionKey[] {
  const order: SectionKey[] = b.goal.kind === "emploi" ? ["experience", "projects", "education"] : ["education", "experience", "projects"];
  // Engineering: projects first, for students with little experience.
  const first = b.template === "engineering" ? ["projects" as const, ...order.filter((k) => k !== "projects")] : order;
  return [...first, "skills", "languages", "certifications", "activities"];
}

export function buildCvMarkdown(b: BuilderState): string {
  const lang = b.goal.lang;
  const L = SECTION_LABELS[lang];
  const fr = lang === "fr";
  const i = b.identity;
  const out: string[] = [`# ${i.name || (fr ? "Prénom Nom" : "First Last")}`, ""];
  const contact = join([i.email, i.phone, i.city, shortUrl(i.linkedin), shortUrl(i.github), shortUrl(i.portfolio)]);
  if (contact) out.push(contact, "");
  if (i.title) out.push(`**${i.title}**`, "");

  const stories = (list: Story[], withOrg: boolean) =>
    list
      .map((p) => {
        const bullets = storyBullets(p, lang);
        const head = join([p.title, withOrg ? join([p.org, p.place], ", ") : p.org, dates(p.from, p.to, p.current, lang)]);
        return head || bullets.length ? [head ? `### ${head}` : "", ...bullets.map((x) => `- ${x}`)].filter(Boolean).join("\n") : "";
      })
      .filter(Boolean);

  const body: Partial<Record<SectionKey, string[]>> = {
    education: b.education
      .filter((e) => e.school || e.degree)
      .map((e) =>
        [
          `### ${join([e.degree, e.school, dates(e.from, e.to, false, lang)])}`,
          e.grade && `- ${fr ? "Mention :" : "Grade:"} ${e.grade}`,
          e.courses && `- ${fr ? "Cours" : "Relevant courses"}${fr ? " :" : ":"} ${e.courses}`,
          e.pfe && `- ${fr ? "Projet de fin d'études" : "Final-year project"}${fr ? " :" : ":"} ${e.pfe}`,
        ].filter(Boolean).join("\n"),
      ),
    experience: stories(b.experience, true),
    projects: stories(b.projects, false),
    skills: (() => {
      const groups = new Map<SkillGroup, string[]>();
      for (const k of b.skills) groups.set(skillGroup(k), [...(groups.get(skillGroup(k)) ?? []), k]);
      // A short list reads better on one line than under seven group labels.
      if (b.skills.length < 8 || groups.size < 2) return b.skills.length ? [`- ${b.skills.join(", ")}`] : [];
      return [SKILL_GROUPS.filter((g) => groups.has(g)).map((g) => `- **${GROUP_LABELS[lang][g]}**${fr ? " :" : ":"} ${groups.get(g)!.join(", ")}`).join("\n")];
    })(),
    languages: b.langs.length ? [`- ${b.langs.map((l) => `${l.name} (${l.level === "native" ? (fr ? "langue maternelle" : "native") : l.level})`).join(", ")}`] : [],
    certifications: b.certs.length ? [b.certs.map((c) => `- ${c}`).join("\n")] : [],
    activities: b.activities
      .filter((a) => a.name)
      .map((a) => [`### ${join([a.role, a.name])}`, a.result && `- ${ucFirst(clean(a.result))}.`].filter(Boolean).join("\n")),
  };
  for (const key of sectionOrder(b)) {
    const parts = body[key];
    // A skipped or empty step prints nothing: never an empty heading.
    if (!parts?.length) continue;
    out.push(`## ${L[key]}`, "", parts.join("\n\n"), "");
  }
  return out.join("\n").replace(/\n{3,}/g, "\n\n").trim() + "\n";
}

export const GROUP_LABELS: Record<Locale, Record<SkillGroup, string>> = {
  fr: { languages: "Langages", web: "Web et mobile", data: "Données et IA", devops: "Cloud et DevOps", embedded: "Embarqué et réseaux", soft: "Méthodes", tools: "Outils" },
  en: { languages: "Languages", web: "Web and mobile", data: "Data and AI", devops: "Cloud and DevOps", embedded: "Embedded and networks", soft: "Methods", tools: "Tools" },
};

// ---------- import: an existing Markdown CV pre-fills what it can ----------
const CEFR = /\b(A1|A2|B1|B2|C1|C2)\b|(natif|native|maternelle|mother tongue|bilingue|bilingual)/i;
let seq = 0;
const nextId = () => `i${Date.now().toString(36)}${(seq++).toString(36)}`;

function entries(body: string): { head: string; bullets: string[] }[] {
  const out: { head: string; bullets: string[] }[] = [];
  for (const raw of body.split("\n")) {
    const l = raw.trim();
    if (!l) continue;
    const h = /^#{3,6}\s+(.+)$/.exec(l);
    if (h || !out.length) out.push({ head: h ? h[1].replace(/\*\*/g, "").trim() : "", bullets: [] });
    if (h) continue;
    const last = out[out.length - 1];
    const bare = l.replace(/\*\*|__/g, "").trim();
    // "**2019 - 2021**" under a heading: the entry's dates.
    if (isDateRange(bare)) last.head = last.head ? `${last.head} · ${bare}` : bare;
    else last.bullets.push(isBullet(l) ? stripBullet(l) : bare);
  }
  return out.filter((e) => e.head || e.bullets.length);
}

function headParts(head: string): { parts: string[]; from: string; to: string; current: boolean } {
  const split = splitDates(head);
  const range = split?.[1] ?? "";
  const [from = "", to = ""] = range.split(/\s*[-–]\s*/);
  return { parts: (split?.[0] ?? head).split(/\s*[·|]\s*/).filter(Boolean), from, to: CURRENT.test(to) ? "" : to, current: CURRENT.test(to) };
}

/** What an existing CV already answers. Empty arrays and strings where it says nothing. */
export function fromMarkdown(md: string): Partial<BuilderState> {
  const doc = parseCv(md);
  const c = cvContact(md);
  const intro = doc.intro;
  const url = (re: RegExp) => (intro.match(re)?.[0] ?? "").replace(/[)\]]+$/, "");
  const title = intro.split("\n").map((l) => l.trim()).find((l) => /^\*\*.+\*\*$/.test(l))?.replace(/\*\*/g, "") ?? "";
  const sec = (k: SectionKey) => doc.sections.filter((x) => x.key === k).map((x) => x.body).join("\n");
  const story = (e: { head: string; bullets: string[] }): Story => {
    const h = headParts(e.head);
    return { id: nextId(), title: h.parts[0] ?? "", org: h.parts.slice(1).join(" · "), place: "", from: h.from, to: h.to, current: h.current, problem: "", built: "", tools: "", result: "", bullets: e.bullets.slice(0, 6) };
  };
  const listItems = (k: SectionKey) =>
    sec(k)
      .split("\n")
      .map((l) => stripBullet(l.trim()).replace(/^\*\*[^*]+\*\*\s*:?\s*/, ""))
      .flatMap((l) => l.split(/\s*[,;•·]\s*/))
      .map((x) => x.replace(/\*\*/g, "").trim())
      .filter((x) => x && x.length <= 60);
  return {
    identity: {
      name: doc.name || c.name,
      title,
      city: "",
      phone: c.phone,
      email: c.email,
      linkedin: url(/(?:https?:\/\/)?(?:[\w-]+\.)?linkedin\.com\/[^\s·|)]+/i),
      github: url(/(?:https?:\/\/)?github\.com\/[^\s·|)]+/i),
      portfolio: "",
      photo: false,
    },
    education: entries(sec("education")).map((e) => {
      const h = headParts(e.head);
      return { id: nextId(), degree: h.parts[0] ?? "", school: h.parts.slice(1).join(" · "), from: h.from, to: h.to, grade: "", courses: e.bullets.join("; "), pfe: "" };
    }),
    experience: entries(sec("experience")).map(story),
    projects: entries(sec("projects")).map(story),
    activities: entries(sec("activities")).map((e) => ({ id: nextId(), name: e.head || e.bullets[0] || "", role: "", result: e.head ? e.bullets.join(" ") : "" })),
    skills: mergeSkills(listItems("skills"), []),
    certs: listItems("certifications").slice(0, 10),
    langs: normalizeExtra({
      langs: listItems("languages").map((x) => {
        const m = CEFR.exec(x);
        return { name: x.replace(/\(.*\)|[:–-].*$/, "").trim(), level: m?.[1]?.toUpperCase() ?? (m?.[2] ? "native" : "B2") };
      }),
    }).langs,
  };
}

/** Fill only what the builder does not have yet: an import never overwrites an answer. */
export function mergeImport(b: BuilderState, found: Partial<BuilderState>): BuilderState {
  const idn = { ...b.identity };
  for (const [k, v] of Object.entries(found.identity ?? {}) as [keyof BuilderState["identity"], string | boolean][]) {
    if (typeof v === "string" && v && !idn[k]) (idn as Record<string, unknown>)[k] = v;
  }
  return normalizeBuilder({
    ...b,
    identity: idn,
    education: b.education.length ? b.education : found.education ?? [],
    experience: b.experience.length ? b.experience : found.experience ?? [],
    projects: b.projects.length ? b.projects : found.projects ?? [],
    activities: b.activities.length ? b.activities : found.activities ?? [],
    skills: mergeSkills(b.skills, found.skills ?? []),
    certs: b.certs.length ? b.certs : found.certs ?? [],
    langs: b.langs.length ? b.langs : found.langs ?? [],
  });
}

/** Every answer the student typed, as one text: what the CV and any online rewrite must trace back to. */
export function answersText(b: BuilderState): string {
  const vals = (v: unknown): string[] => (typeof v === "string" ? [v] : Array.isArray(v) ? v.flatMap(vals) : v && typeof v === "object" ? Object.values(v).flatMap(vals) : []);
  return vals({ ...b, lastMd: "", template: "", skipped: [] }).filter(Boolean).join("\n");
}
