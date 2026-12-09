// Learning from what the user does with offers: "more / less like this", hides from the list and reports.
// Each mark is a signal (a title and a company with a weight); an offer leans towards the signals it resembles. Pure.
import { fold } from "../sources/classify";
import { tokenize } from "./similarity";

export interface Signal {
  title: string;
  company: string;
  /** +1 "more like this", -1 "less like this" or a report, -0.5 a hide from the list. */
  vote: number;
}

const companyKey = (s: string) =>
  fold(s).replace(/[^a-z0-9]+/g, " ").replace(/\b(sarl|suarl|sa|sas|sasu|ltd|llc|inc|gmbh|group|groupe|tunisie|tunisia)\b/g, " ").replace(/\s+/g, " ").trim();

function jaccard(a: Set<string>, b: Set<string>): number {
  if (!a.size || !b.size) return 0;
  let n = 0;
  for (const x of a) if (b.has(x)) n++;
  return n / (a.size + b.size - n);
}

/**
 * -1..1: how much an offer looks like the marked ones. Same employer counts half, a close title (half its words or
 * more in common) counts its overlap; the strongest signals win, they do not pile up past 1.
 */
// ponytail: O(offers x signals), each title tokenized once; fine for hundreds of marks, index by token beyond that.
export function leanScorer(signals: Signal[]): (offer: { title: string; company: string }) => number {
  const prepared = signals.map((s) => ({ vote: s.vote, company: companyKey(s.company), tokens: new Set(tokenize(s.title)) }));
  return (offer) => {
    if (!prepared.length) return 0;
    const company = companyKey(offer.company);
    const tokens = new Set(tokenize(offer.title));
    let sum = 0;
    for (const s of prepared) {
      const t = jaccard(tokens, s.tokens);
      const sim = Math.max(t >= 0.5 ? t : 0, company && s.company === company ? 0.5 : 0);
      sum += sim * s.vote;
    }
    return Math.max(-1, Math.min(1, sum));
  };
}

const NOISE = new Set(
  "stage stagiaire intern internship pfe alternance alternant emploi job poste offre h/f f/h junior senior the and for with pour avec dans des les une chez based".split(" "),
);
const words = (title: string) => [...new Set(fold(title).split(/[^a-z0-9+#]+/).filter((w) => w.length >= 4 && !NOISE.has(w)))];

/**
 * Words to exclude from scans, read from the offers marked "less like this" or reported: a word in at least `min` of
 * them that no kept offer (starred, tracked, "more like this") has, and that is not excluded already.
 */
export function suggestNegatives(down: string[], kept: string[], excluded: string[], min = 3): { word: string; n: number }[] {
  const keep = new Set(kept.flatMap(words));
  const done = new Set(excluded.map((w) => fold(w).replace(/^(word|stem):/, "").trim()));
  const n = new Map<string, number>();
  for (const t of down) for (const w of words(t)) if (!keep.has(w) && !done.has(w)) n.set(w, (n.get(w) ?? 0) + 1);
  return [...n].filter(([, c]) => c >= min).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([word, c]) => ({ word, n: c }));
}
