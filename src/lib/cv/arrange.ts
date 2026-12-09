// Per-version section layout (order, hidden, renamed) and per-offer reordering of bullets and skills.
// Pure, client-safe. Neither adds a word: arranging only moves, hides or renames sections, tailoring only moves lines.
import { extractSkills } from "@/lib/ai/heuristic";
import { isBullet, parseCv, type CvSection } from "./sectionize";

export interface CvLayout {
  /** Section ids in print order; sections not listed keep their place after these. */
  order: string[];
  hidden: string[];
  /** Section id → printed title. */
  rename: Record<string, string>;
}

export const EMPTY_LAYOUT: CvLayout = { order: [], hidden: [], rename: {} };

/** Stable id of a section: its standard key, or its title for a section Khedma does not recognise. */
export const sectionId = (s: Pick<CvSection, "key" | "title">) => (s.key === "other" ? `other:${s.title.trim().toLowerCase().slice(0, 60)}` : s.key);

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const ids = (v: unknown) => (Array.isArray(v) ? v : []).map((x) => str(x, 80)).filter(Boolean).slice(0, 30);

export function normalizeLayout(raw: unknown): CvLayout {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const rename: Record<string, string> = {};
  for (const [k, v] of Object.entries(r.rename && typeof r.rename === "object" ? (r.rename as Record<string, unknown>) : {}).slice(0, 30)) {
    const t = str(v, 60);
    if (k.trim() && t) rename[k.trim().slice(0, 80)] = t;
  }
  return { order: ids(r.order), hidden: ids(r.hidden), rename };
}

/** The sections of a CV with their ids, in the order the layout prints them (hidden ones included). */
export function layoutSections(md: string, layout: CvLayout = EMPTY_LAYOUT): (CvSection & { id: string })[] {
  const secs = parseCv(md).sections.map((s) => ({ ...s, id: sectionId(s) }));
  const pos = (id: string) => {
    const i = layout.order.indexOf(id);
    return i === -1 ? layout.order.length : i;
  };
  return secs.map((s, i) => ({ s, i })).sort((a, b) => pos(a.s.id) - pos(b.s.id) || a.i - b.i).map((x) => x.s);
}

/** The CV as this version prints it. An empty layout returns the text untouched. */
export function arrangeCv(md: string, layout: CvLayout): string {
  if (!layout.order.length && !layout.hidden.length && !Object.keys(layout.rename).length) return md;
  const doc = parseCv(md);
  const head = [doc.name ? `# ${doc.name}` : "", doc.intro].filter(Boolean).join("\n\n");
  const body = layoutSections(md, layout)
    .filter((s) => !layout.hidden.includes(s.id))
    .map((s) => `## ${layout.rename[s.id] || s.title}\n\n${s.body}`);
  return [head, ...body].filter(Boolean).join("\n\n") + "\n";
}

/**
 * Bullets and skills that match the offer move up, inside their own list. Nothing is added, removed or reworded:
 * the output is a permutation of the input lines (and of the items of each skill line).
 */
export function tailorCv(md: string, offerText: string): string {
  const wanted = new Set(extractSkills(offerText ?? "").map((k) => k.toLowerCase()));
  if (!wanted.size) return md;
  const score = (line: string) => extractSkills(line).filter((k) => wanted.has(k.toLowerCase())).length;
  const lines = (md ?? "").replace(/\r\n?/g, "\n").split("\n");
  let inSkills = false;
  for (let i = 0; i < lines.length; i++) {
    const h2 = /^##\s+(.+)$/.exec(lines[i]);
    if (h2) inSkills = parseCv(`## ${h2[1]}`).sections[0]?.key === "skills";
    if (inSkills && !h2 && lines[i].includes(",")) {
      // "- **Languages**: Python, Java" keeps its label; the items after it are reordered.
      const m = /^(\s*(?:[-*]\s+)?(?:\*\*[^*]+\*\*\s*:?\s*|[^:,]{1,30}:\s*)?)(.*)$/.exec(lines[i])!;
      const items = m[2].split(/\s*,\s*/);
      const sorted = items.map((x, k) => ({ x, k, s: score(x) })).sort((a, b) => b.s - a.s || a.k - b.k).map((y) => y.x);
      lines[i] = m[1] + sorted.join(", ");
      continue;
    }
    if (!isBullet(lines[i])) continue;
    let j = i;
    while (j + 1 < lines.length && isBullet(lines[j + 1])) j++;
    const run = lines.slice(i, j + 1).map((x, k) => ({ x, k, s: score(x) }));
    run.sort((a, b) => b.s - a.s || a.k - b.k).forEach((r, k) => (lines[i + k] = r.x));
    i = j;
  }
  return lines.join("\n");
}
