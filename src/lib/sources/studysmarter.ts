// StudySmarter Talents (talents.studysmarter.de): internships, working-student and entry jobs in German-speaking
// countries. The /jobs/?keyword= search page (Astro) server-renders its first results in the search-region island's
// props, 10 per page. robots.txt allows /jobs/. Posting pages carry JobPosting JSON-LD.
import type { NewJob } from "../db";
import type { SourceKind } from "../types";
import { extractTags, guessRemote, guessType } from "./classify";
import { decodeEntities } from "./html";
import { getText, sleep } from "./http";

export const studysmarterUrl = (keyword: string, page = 1) =>
  `https://talents.studysmarter.de/jobs/?${new URLSearchParams({ keyword, ...(page > 1 && { page: String(page) }) })}`;

interface SsJob { id?: number; title?: string; companyName?: string; link?: string; jobTypes?: { name?: string }[]; remote?: string; locations?: string[]; salary?: { formatted?: string } | null; postedLabel?: string }

/** Astro island props: every value is a [type, value] pair; type 1 is an array of pairs, type 0 a plain value or object of pairs. */
function astro(pair: unknown): unknown {
  if (!Array.isArray(pair)) return pair;
  const [t, v] = pair as [number, unknown];
  if (t === 1 && Array.isArray(v)) return v.map(astro);
  if (t === 0 && v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, astro(x)]));
  return v;
}

/** "Posted 2 Stunden ago", "Posted 3 Tagen ago" -> a date; null when it says nothing usable. */
function postedOn(label = "", now: Date): string | null {
  const m = /(\d+)\s*(minute|stunde|hour|tag|day|woche|week)/i.exec(label);
  if (!m) return null;
  const days = /tag|day/i.test(m[2]) ? Number(m[1]) : /woche|week/i.test(m[2]) ? Number(m[1]) * 7 : 0;
  return new Date(now.getTime() - days * 86_400_000).toISOString().slice(0, 10);
}

/** Search page HTML -> offers; null when the page has no search island (layout changed). */
export function parseStudySmarter(html: string, now = new Date()): NewJob[] | null {
  const props = /<astro-island\b[^>]*component-url="\/_astro\/search-region[^"]*"[^>]*\bprops="([^"]*)"/.exec(html)?.[1];
  if (!props) return null;
  let jobs: SsJob[];
  try {
    jobs = ((astro([0, JSON.parse(decodeEntities(props))]) as { jobs?: { jobs?: SsJob[] } }).jobs?.jobs ?? []);
  } catch {
    return null;
  }
  return jobs.flatMap((j) => {
    const title = j.title?.trim();
    if (!title || !j.link?.startsWith("https://talents.studysmarter.de/companies/")) return [];
    const contract = (j.jobTypes ?? []).map((t) => t.name).filter(Boolean).join(", ");
    const pay = j.salary?.formatted;
    const cities = (j.locations ?? []).filter(Boolean);
    return [{
      title,
      company: j.companyName?.trim() || "StudySmarter",
      location: cities.slice(0, 3).join(" · "),
      remote: j.remote === "completely" || guessRemote(`${title} ${cities.join(" ")}`),
      url: j.link,
      source: "studysmarter" as SourceKind,
      type: guessType(`${title} ${contract}`),
      description: [contract && `Contract: ${contract}`, pay && `Pay: ${pay}`].filter(Boolean).join("\n"),
      tags: extractTags(title),
      posted_at: postedOn(j.postedLabel, now),
      deadline: null,
    }];
  });
}

export async function scan(_handle: string, keywords: string[] = []): Promise<{ jobs: NewJob[]; error?: string }> {
  const seen = new Map<string, NewJob>();
  let error: string | undefined;
  // ponytail: 3 pages (30 offers) of the first 3 keywords; the board sorts newest first.
  for (const kw of (keywords.length ? keywords : ["informatik"]).slice(0, 3)) {
    for (let page = 1; page <= 3; page++) {
      const { text, error: e } = await getText(studysmarterUrl(kw, page), "text/html");
      const jobs = e ? [] : parseStudySmarter(text);
      if (e || !jobs) error = e ?? "page layout changed (no job list in the HTML)";
      for (const j of jobs ?? []) if (!seen.has(j.url)) seen.set(j.url, j);
      await sleep(1000);
      if (!jobs || jobs.length < 10) break;
    }
  }
  return { jobs: [...seen.values()], error: seen.size ? undefined : error };
}
