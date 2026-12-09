// Content checks a recruiter notices and a parser does not: weak openers, bullets without a number, long or
// hard-to-read bullets, tense mix-ups, overlong sections, ID numbers, clichés. Pure, client-safe. Kept out of the
// ATS score on purpose: that score measures parseability only.
import { detectLanguage } from "@/lib/ai/heuristic";
import { lintWriting } from "@/lib/ai/writing";
import { needsNumber, weakStart } from "./builder";
import { startsWithAction } from "./health";
import { isBullet, isDateRange, parseCv, splitDates, stripBullet, wordCount } from "./sectionize";

export type QualityId = "weakStart" | "noNumber" | "longBullet" | "tense" | "sectionLong" | "idNumber" | "buzzword";

export interface QualityFinding {
  id: QualityId;
  /** The bullet, line or section title concerned. */
  line: string;
  /** A rewrite (weak opener), the expected tense ("past" | "present"), or the cliché's advice. */
  better?: string;
}

const CURRENT = /present|présent|aujourd['’]hui|\bnow\b|current|en cours/i;
const IRREGULAR_PAST = new Set("built led wrote ran made drove grew won taught began did set cut took gave got held kept met sent spent brought bought thought found chose rewrote rebuilt oversaw undertook sold drew".split(" "));
const ID_NUMBER = /\b(?:CIN|C\.I\.N\.?|carte d['’]identit[ée]|passport (?:no|number)|n[°º]\s*(?:de )?passeport|social security|SSN|s[ée]curit[ée] sociale)\b/i;
const CLICHE_RULES = new Set(["banned", "deadPhrase", "genericOpener"]);

/** Tense of an English bullet's first word: past ("Built"), present ("Build"), or neither ("Building", a noun). */
function tense(bullet: string): "past" | "present" | null {
  const w = stripBullet(bullet).split(/\s+/)[0]?.toLowerCase().replace(/[^a-z]/g, "") ?? "";
  if (!w || w.endsWith("ing")) return null;
  if (w.endsWith("ed") || IRREGULAR_PAST.has(w)) return "past";
  return startsWithAction(w) && !/(?:ment|tion|sion|ance|ence|ure|ship|s)$/.test(w) ? "present" : null;
}

export function cvQuality(md: string): QualityFinding[] {
  const out: QualityFinding[] = [];
  const english = detectLanguage(md ?? "") === "en";
  for (const sec of parseCv(md ?? "").sections) {
    const story = sec.key === "experience" || sec.key === "projects" || sec.key === "activities";
    if (sec.key === "summary" ? wordCount(sec.body) > 60 : wordCount(sec.body) > 250) out.push({ id: "sectionLong", line: sec.title });
    // An entry ("### ..." then its bullets): ended or current decides the tense its bullets should use.
    let current: boolean | null = null;
    let bullets = 0;
    for (const raw of sec.body.split("\n")) {
      const l = raw.trim();
      const bare = l.replace(/\*\*|__/g, "");
      if (/^#{3,6}\s/.test(l)) {
        bullets = 0;
        const range = splitDates(bare.replace(/^#+\s*/, ""))?.[1];
        current = range ? CURRENT.test(range) : null;
        continue;
      }
      if (isDateRange(bare)) {
        current = CURRENT.test(bare);
        continue;
      }
      if (!isBullet(l) || !story) continue;
      if (++bullets === 6) out.push({ id: "sectionLong", line: sec.title });
      const weak = weakStart(l);
      if (weak) out.push({ id: "weakStart", line: stripBullet(l), better: weak.better });
      if (sec.key !== "activities" && needsNumber(l)) out.push({ id: "noNumber", line: stripBullet(l) });
      const words = wordCount(stripBullet(l));
      if (words > 28 || (l.match(/,/g) ?? []).length >= 4) out.push({ id: "longBullet", line: stripBullet(l) });
      const t = english && current !== null ? tense(l) : null;
      if (t && t !== (current ? "present" : "past")) out.push({ id: "tense", line: stripBullet(l), better: current ? "present" : "past" });
    }
  }
  for (const l of (md ?? "").split("\n")) if (ID_NUMBER.test(l)) out.push({ id: "idNumber", line: l.trim().slice(0, 120) });
  for (const f of lintWriting(md ?? "", english ? "en" : "fr")) if (CLICHE_RULES.has(f.rule)) out.push({ id: "buzzword", line: f.excerpt, better: f.suggestion });
  // One finding per line and kind.
  return out.filter((f, i) => out.findIndex((g) => g.id === f.id && g.line === f.line) === i);
}
