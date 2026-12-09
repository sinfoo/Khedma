// Several CVs per account ("Data", "Web", "Embedded"): each a template, a section layout and, if it was edited
// on its own, its own text. The main version follows the profile CV and the shared document style. Pure.
import type { Locale } from "@/lib/types";
import { arrangeCv, layoutSections, normalizeLayout, tailorCv, type CvLayout } from "./arrange";
import { normalizeDocStyle, type DocStyle } from "./doc-style";
import { SECTION_LABELS, type SectionKey } from "./sectionize";

export interface CvVersion {
  id: string;
  name: string;
  style: DocStyle;
  layout: CvLayout;
  /** Its own Markdown; "" = the profile CV. */
  md: string;
  /** "fr" | "en" section titles, or "asis" to print them as written. */
  labels: "fr" | "en" | "asis";
}

export const MAIN_ID = "main";
export const MAX_VERSIONS = 8;

export function normalizeVersion(raw: unknown, i = 0): CvVersion {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const id = typeof r.id === "string" && /^[\w-]{1,24}$/.test(r.id) ? r.id : `v${i}`;
  return {
    id,
    name: typeof r.name === "string" && r.name.trim() ? r.name.trim().slice(0, 40) : id === MAIN_ID ? "CV" : `CV ${i + 1}`,
    style: normalizeDocStyle(r.style),
    layout: normalizeLayout(r.layout),
    md: id === MAIN_ID || typeof r.md !== "string" ? "" : r.md.slice(0, 60_000),
    labels: r.labels === "fr" || r.labels === "en" ? r.labels : "asis",
  };
}

/**
 * The text a version prints: its own Markdown or the profile CV, standard section titles in the chosen language
 * (always for the ATS template), its layout, then, for one offer, matching bullets and skills first.
 */
export function versionMarkdown(v: CvVersion, profileMd: string, locale: Locale, offerText = ""): string {
  const md = v.md.trim() ? v.md : profileMd;
  const lang = v.labels === "asis" ? (v.style.template === "ats" ? locale : null) : v.labels;
  const auto = lang ? Object.fromEntries(layoutSections(md).filter((s) => s.key !== "other").map((s) => [s.id, SECTION_LABELS[lang][s.key as SectionKey]])) : {};
  const out = arrangeCv(md, { ...v.layout, rename: { ...auto, ...v.layout.rename } });
  return offerText ? tailorCv(out, offerText) : out;
}

/** The stored list, main first, ids unique, at most MAX_VERSIONS. */
export function normalizeVersions(raw: unknown): CvVersion[] {
  const list = (Array.isArray(raw) ? raw : []).slice(0, MAX_VERSIONS * 2).map(normalizeVersion);
  const seen = new Set<string>();
  const out = list.filter((v) => !seen.has(v.id) && seen.add(v.id));
  const main = out.find((v) => v.id === MAIN_ID) ?? normalizeVersion({ id: MAIN_ID });
  return [main, ...out.filter((v) => v.id !== MAIN_ID)].slice(0, MAX_VERSIONS);
}
