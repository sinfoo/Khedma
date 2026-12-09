// Careers sites on ATS families with a public listing, read as "careers" sources (no new source kind):
// Jobvite boards (one HTML table of every opening) and Oracle Recruiting Cloud sites (the JSON API their own
// career pages call). Checked 2026-12-09: neither host's robots.txt disallows these paths.
import type { NewJob } from "../db";
import { extractTags, guessRemote, guessType, normalizeDate } from "./classify";
import { decodeEntities, htmlToText, pickMeta } from "./html";
import { getJson, getText } from "./http";

const HTML = "text/html, application/xhtml+xml;q=0.9, */*;q=0.5";

/** "https://jobs.jobvite.com/egnyte/jobs" -> "egnyte". */
export function jobviteSlug(u: URL): string | null {
  const slug = u.hostname.toLowerCase() === "jobs.jobvite.com" ? u.pathname.split("/").filter(Boolean)[0]?.toLowerCase() : undefined;
  return slug && /^[a-z0-9][a-z0-9_-]{0,80}$/.test(slug) ? slug : null;
}

/** A Jobvite board's openings: one table row per job with its title link and location. */
export function parseJobviteList(html: string, slug: string): NewJob[] {
  const company = decodeEntities(/<title>([^<]*)<\/title>/i.exec(html)?.[1] ?? "").replace(/\s*(careers|jobs)\s*$/i, "").trim();
  const out: NewJob[] = [];
  const row = /<td class="jv-job-list-name">\s*<a href="([^"]+)">([\s\S]*?)<\/a>\s*<\/td>\s*<td class="jv-job-list-location">([\s\S]*?)<\/td>/gi;
  for (const m of html.matchAll(row)) {
    const title = htmlToText(m[2]).trim();
    const location = htmlToText(m[3]).replace(/\s*,\s*/g, ", ").replace(/\s+/g, " ").trim();
    if (!title) continue;
    out.push({ title, company: company || slug, location, remote: guessRemote(location), url: new URL(decodeEntities(m[1]), "https://jobs.jobvite.com").toString(), source: "url", type: guessType(title, ""), description: "", tags: extractTags(title, ""), posted_at: null, deadline: null });
  }
  return out;
}

/** Oracle Recruiting Cloud candidate site: "https://<pod>.fa.<dc>.oraclecloud.com/hcmUI/CandidateExperience/en/sites/<site>/…". */
export function oracleSite(u: URL): { host: string; site: string } | null {
  const m = /\/hcmUI\/CandidateExperience\/[a-z]{2}(?:-[A-Z]{2})?\/sites\/([A-Za-z0-9_]+)/.exec(u.pathname);
  return /\.oraclecloud\.com$/i.test(u.hostname) && m ? { host: u.hostname.toLowerCase(), site: m[1] } : null;
}

export const oracleApiUrl = (host: string, site: string, keyword: string, offset: number) =>
  `https://${host}/hcmRestApi/resources/latest/recruitingCEJobRequisitions?onlyData=true&expand=requisitionList&finder=findReqs;${[`siteNumber=${site}`, "limit=25", `offset=${offset}`, "sortBy=POSTING_DATES_DESC", ...(keyword ? [`keyword=${encodeURIComponent(JSON.stringify(keyword))}`] : [])].join(",")}`;

interface OracleReq {
  Id?: string;
  Title?: string;
  PostedDate?: string;
  PrimaryLocation?: string;
  WorkplaceType?: string;
  ShortDescriptionStr?: string | null;
}
export interface OraclePayload {
  items?: { TotalJobsCount?: number; requisitionList?: OracleReq[] }[];
}

export function mapOracle(json: OraclePayload, host: string, site: string, company: string): NewJob[] {
  return (json.items?.[0]?.requisitionList ?? []).flatMap((r) => {
    if (!r.Id || !r.Title) return [];
    const location = r.PrimaryLocation ?? "";
    const description = r.ShortDescriptionStr ?? "";
    return [{
      title: r.Title,
      company,
      location,
      remote: /remote/i.test(r.WorkplaceType ?? "") || guessRemote(location),
      url: `https://${host}/hcmUI/CandidateExperience/en/sites/${site}/job/${encodeURIComponent(r.Id)}`,
      source: "url" as const,
      type: guessType(r.Title, description),
      description,
      tags: extractTags(r.Title, description),
      posted_at: normalizeDate(r.PostedDate ?? ""),
      deadline: null,
    }];
  });
}

/** Read a careers URL on one of these families; null when the URL is not one of them. */
export async function scanKnownCareers(u: URL, keywords: string[]): Promise<{ jobs: NewJob[]; error?: string } | null> {
  const jv = jobviteSlug(u);
  if (jv) {
    const { text, error } = await getText(`https://jobs.jobvite.com/${jv}/jobs`, HTML, { timeoutMs: 15_000 });
    return error ? { jobs: [], error } : { jobs: parseJobviteList(text, jv) };
  }
  const orc = oracleSite(u);
  if (!orc) return null;
  const page = await getText(u.toString(), HTML, { timeoutMs: 15_000 });
  const company = (page.text && (pickMeta(page.text, "og:site_name") || /<title>([^<]*)<\/title>/i.exec(page.text)?.[1]?.trim())) || orc.host.split(".")[0];
  // The latest 50 without keywords, else the first 25 matches of up to three keywords.
  const queries = keywords.length ? keywords.slice(0, 3).map((k) => [k, 0] as const) : ([["", 0], ["", 25]] as const);
  const jobs: NewJob[] = [];
  let error: string | undefined;
  for (const [kw, offset] of queries) {
    const r = await getJson<OraclePayload>(oracleApiUrl(orc.host, orc.site, kw, offset), { timeoutMs: 20_000 });
    if (r.error) error = r.error;
    else jobs.push(...mapOracle(r.data ?? {}, orc.host, orc.site, company));
  }
  return { jobs, error: jobs.length ? undefined : error };
}
