// jobs.ch and jobup.ch (Switzerland, same JobCloud engine). Their /api/ is disallowed by robots.txt, but the
// public search page carries its results in the `__INIT__` state script, and the detail page a full JobPosting.
import type { NewJob } from "../db";
import type { SourceKind } from "../types";
import { extractTags, guessRemote, guessType, normalizeDate } from "./classify";
import { htmlToText, pickJsonLdJobPosting } from "./html";
import { getText, sleep } from "./http";

const SITES = {
  jobsch: { base: "https://www.jobs.ch", path: "/en/vacancies/" },
  jobup: { base: "https://www.jobup.ch", path: "/en/jobs/" },
} as const;
export type JobCloudSite = keyof typeof SITES;

export function jobcloudSearchUrl(site: JobCloudSite, term: string, location = ""): string {
  const p = new URLSearchParams();
  if (location) p.set("location", location);
  p.set("term", term);
  return `${SITES[site].base}${SITES[site].path}?${p}`;
}

interface LdPosting {
  description?: string;
  validThrough?: string;
}

interface InitVacancy {
  id?: string;
  title?: string;
  company?: { name?: string };
  place?: string;
  locations?: { city?: string; countryCode?: string }[];
  publicationDate?: string;
  initialPublicationDate?: string;
  salary?: { currency?: string; unit?: string; range?: { minValue?: number; maxValue?: number } };
}
type InitState = { vacancy?: { results?: { main?: { results?: InitVacancy[] } } } };

/** The page's `__INIT__ = {…};` state, or null. A JSON string cannot hold a raw newline, so the first "};\n" ends it. */
function initState(html: string): InitState | null {
  const i = html.indexOf("__INIT__ = ");
  if (i < 0) return null;
  const end = html.indexOf("};\n", i);
  try {
    return JSON.parse(html.slice(i + 11, end < 0 ? undefined : end + 1)) as InitState;
  } catch {
    return null;
  }
}

function toJob(v: InitVacancy, site: JobCloudSite): NewJob | null {
  if (!v.title || !v.id || !/^[0-9a-f-]{36}$/i.test(v.id)) return null;
  const title = v.title.trim();
  const loc = v.locations?.[0];
  const location = [loc?.city || v.place, !loc?.countryCode || loc.countryCode === "CH" ? "Switzerland" : loc.countryCode].filter(Boolean).join(", ");
  const r = v.salary?.range;
  const pay = r?.minValue ? `Salary: ${v.salary!.currency ?? "CHF"} ${r.minValue}${r.maxValue && r.maxValue !== r.minValue ? `–${r.maxValue}` : ""} per ${(v.salary!.unit ?? "year").toLowerCase()}` : "";
  return {
    title,
    company: v.company?.name?.trim() || (site === "jobsch" ? "jobs.ch" : "jobup.ch"),
    location,
    remote: guessRemote(title),
    // One segment after detail/: robots.txt disallows detail/*/*/*.
    url: `${SITES[site].base}${SITES[site].path}detail/${v.id}/`,
    source: site as SourceKind,
    type: guessType(title, ""),
    description: pay,
    tags: extractTags(title, ""),
    posted_at: normalizeDate(v.publicationDate ?? v.initialPublicationDate),
    deadline: null,
  };
}

/** Search page HTML -> offers from its `__INIT__` state (vacancy.results.main.results); null when the page has none. */
export function parseJobcloudSearch(html: string, site: JobCloudSite): NewJob[] | null {
  const state = initState(html);
  if (!state) return null;
  return (state.vacancy?.results?.main?.results ?? []).map((v) => toJob(v, site)).filter((j): j is NewJob => !!j);
}

/** Detail page HTML -> full description (JSON-LD JobPosting). */
export function parseJobcloudDetail(html: string): Partial<NewJob> | null {
  const ld = pickJsonLdJobPosting(html) as LdPosting | null;
  if (!ld?.description) return null;
  const description = htmlToText(ld.description);
  return description.length > 40 ? { description, deadline: normalizeDate(ld.validThrough) } : null;
}

export function make(site: JobCloudSite) {
  return {
    async list(handle: string, keywords: string[] = []): Promise<{ jobs: NewJob[]; error?: string }> {
      // No keywords: one internship and one junior query, so jobs are not left out.
      const terms = keywords.length ? keywords.slice(0, 3) : ["internship", "junior"];
      const jobs: NewJob[] = [];
      let error: string | undefined;
      for (const kw of terms) {
        const { text, error: e } = await getText(jobcloudSearchUrl(site, kw, handle.trim()), "text/html", { timeoutMs: 15_000 });
        if (e) {
          error = e;
          continue;
        }
        const found = parseJobcloudSearch(text, site);
        // A 200 page without the state script means the layout changed; with it, no result is a real "0 offers".
        if (!found) error = "page layout changed (no job list in the HTML)";
        jobs.push(...(found ?? []));
        await sleep(800);
      }
      return { jobs, error: jobs.length ? undefined : error };
    },
    async detail(job: NewJob): Promise<Partial<NewJob> | null> {
      const { text, error } = await getText(job.url, "text/html", { timeoutMs: 15_000 });
      if (error) return null;
      const d = parseJobcloudDetail(text);
      if (!d) return null;
      const pay = job.description.split("\n")[0];
      return { ...d, description: [pay.startsWith("Salary:") ? pay : "", d.description].filter(Boolean).join("\n\n") };
    },
  };
}
