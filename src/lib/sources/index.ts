import type { NewJob } from "../db";
import type { Profile, Source } from "../types";
import { extractTags, guessType, matchesProfile } from "./classify";
import { mapLimit, scanCache, scanSignal } from "./http";
import { canonicalPostingUrl } from "./url";
import { tidyJob } from "./tidy";
import * as greenhouse from "./greenhouse";
import * as lever from "./lever";
import * as ashby from "./ashby";
import * as more from "./ats-more";
import * as rss from "./rss";
import * as keejob from "./keejob";
import * as tanitjobs from "./tanitjobs";
import * as farojob from "./farojob";
import * as linkedin from "./linkedin";
import * as arbeitnow from "./arbeitnow";
import * as jobroom from "./jobroom";
import * as wantedly from "./wantedly";
import * as daijob from "./daijob";
import * as jobbank from "./jobbank";
import * as jobcloud from "./jobcloud";
import * as englishjobs from "./englishjobs";
import * as remote from "./remote";
import * as keyed from "./keyed";
import * as ats from "./ats";
import * as arbeitsagentur from "./arbeitsagentur";
import * as eures from "./eures";
import * as simplify from "./simplify";
import * as jobtech from "./jobtech";
import * as nav from "./nav";
import * as getinit from "./getinit";
import * as studysmarter from "./studysmarter";
import * as iamexpat from "./iamexpat";
import * as karriere from "./karriere";
import * as justjoin from "./justjoin";
import * as nofluff from "./nofluff";
import * as startupjobs from "./startupjobs";
import * as landingjobs from "./landingjobs";
import * as jobsacuk from "./jobsacuk";
import * as builtin from "./builtin";
import * as devbg from "./devbg";
import * as emploitic from "./emploitic";
import * as drjobpro from "./drjobpro";
import * as jobsly from "./jobsly";
import * as mycareersfuture from "./mycareersfuture";
import * as workablejobs from "./workablejobs";
import { fitsPlaces } from "../geo";
import { dropBucket, type Decision } from "../search/filter";

export { importFromUrl } from "./url";
export { DEMO_JOBS } from "./demo";
export { guessType, extractTags, matchesProfile, matchesKeywords, dedupeKey } from "./classify";
export { CATALOG, PROVIDER_KINDS, LINK_KINDS, isProviderKind, platformLinks, placeCodes, type ProviderKind, type LinkKind, type CatalogEntry, type CatalogCountry } from "./catalog";
export { detectAts, detectAtsUrl, detectAtsInHtml, scanCareersPage, type Detected } from "./ats";
import { CATALOG, COUNTRY_FEEDS, type ProviderKind } from "./catalog";
import { HOSTED } from "../hosted";

/** Public boards verified live on 2026-10-07 (all returned 200 with postings). */
export const SUGGESTED_SOURCES: Pick<Source, "kind" | "label" | "handle">[] = [
  { kind: "greenhouse", label: "Vercel", handle: "vercel" },
  { kind: "greenhouse", label: "GitLab", handle: "gitlab" },
  // Doctolib left Greenhouse (its board answers 404 since 2026-11): not suggested any more.
  { kind: "lever", label: "Qonto", handle: "qonto" },
  { kind: "ashby", label: "Supabase", handle: "supabase" },
  { kind: "ashby", label: "Replit", handle: "replit" },
  { kind: "rss", label: "We Work Remotely – Programming", handle: "https://weworkremotely.com/categories/remote-programming-jobs.rss" },
  { kind: "rss", label: "Python.org Jobs", handle: "https://www.python.org/jobs/feed/rss/" },
  // Gulf, Egypt and Latin American employers with open boards (each returned offers on 2026-10-31), after the remote
  // feeds so recommendations keep those first. Company boards run on every search whatever the country, so this stays
  // a short list of the largest.
  { kind: "greenhouse", label: "Tamara (Saudi Arabia)", handle: "tamara" },
  { kind: "greenhouse", label: "Careem (UAE)", handle: "careem" },
  { kind: "ashby", label: "Ziina (UAE)", handle: "ziina" },
  { kind: "workable", label: "Bayut & dubizzle (UAE)", handle: "bayutdubizzle" },
  { kind: "workable", label: "Salla (Saudi Arabia)", handle: "salla" },
  { kind: "workable", label: "Foodics (Saudi Arabia)", handle: "foodics" },
  { kind: "workable", label: "Lucidya (Saudi Arabia)", handle: "lucidya" },
  { kind: "ashby", label: "Thndr (Egypt)", handle: "thndr" },
  { kind: "ashby", label: "Nubank (Brazil)", handle: "nubank" },
  { kind: "lever", label: "dLocal (Uruguay)", handle: "dlocal" },
  ...COUNTRY_FEEDS.map((f) => ({ kind: "rss" as const, label: f.label, handle: f.handle })),
];

/** Tunisian boards verified live on 2026-10-13 (robots.txt checked, real postings returned). */
export const SUGGESTED_TN_SOURCES: { kind: ProviderKind; label: string; handle: string }[] = [
  { kind: "keejob", label: "Keejob", handle: "" },
  { kind: "tanitjobs", label: "Tanitjobs – Informatique", handle: "705/informatique-jobs" },
  { kind: "farojob", label: "Farojob – Informatique", handle: "informatique" },
];

type ListFn = (handle: string, keywords: string[]) => Promise<{ jobs: NewJob[]; error?: string }>;
interface Provider {
  list: ListFn;
  /** Optional detail fetch for offers the listing only summarizes. */
  detail?: (job: NewJob) => Promise<Partial<NewJob> | null>;
  /** Pause between detail fetches (sequential) when the site's robots.txt asks for a crawl delay. */
  detailGapMs?: number;
}

const PROVIDERS: Record<ProviderKind, Provider> = {
  greenhouse: { list: (h) => greenhouse.scan(h) },
  lever: { list: (h) => lever.scan(h) },
  ashby: { list: (h) => ashby.scan(h) },
  workable: { list: (h) => more.workable(h) },
  smartrecruiters: { list: (h) => more.smartRecruiters(h), detail: more.smartRecruitersDetail, detailGapMs: 150 },
  recruitee: { list: (h) => more.recruitee(h) },
  personio: { list: (h) => more.personio(h) },
  pinpoint: { list: (h) => more.pinpoint(h) },
  workday: { list: (h) => more.workday(h), detail: more.workdayDetail, detailGapMs: 250 },
  teamtailor: { list: (h) => more.teamtailor(h), detail: more.teamtailorDetail },
  bamboohr: { list: (h) => more.bamboohr(h), detail: more.bamboohrDetail },
  breezy: { list: (h) => more.breezy(h), detail: (j) => more.ldDetail(j) },
  gem: { list: (h) => more.gem(h) },
  rippling: { list: (h) => more.rippling(h), detail: more.ripplingDetail, detailGapMs: 150 },
  flatchr: { list: (h) => more.flatchr(h) },
  jobscore: { list: (h) => more.jobScore(h) },
  join: { list: (h) => more.joinCom(h), detail: more.joinDetail, detailGapMs: 300 },
  softgarden: { list: (h) => more.softgarden(h), detail: (j) => more.ldDetail(j) },
  successfactors: { list: (h) => more.successFactors(h), detail: more.successFactorsDetail },
  icims: { list: (h) => more.icims(h), detail: more.icimsDetail },
  thehub: { list: (_h, kw) => more.theHub(kw), detail: (j) => more.ldDetail(j) },
  hackernews: { list: () => more.hackerNews() },
  rss: { list: (h) => rss.scan(h) },
  keejob: { list: keejob.scan, detail: keejob.detail },
  tanitjobs: { list: tanitjobs.scan, detail: tanitjobs.detail },
  farojob: { list: farojob.scan, detail: farojob.detail },
  linkedin: { list: linkedin.scan, detail: linkedin.detail },
  arbeitnow: { list: arbeitnow.scan },
  englishjobs_de: { list: englishjobs.make("englishjobs_de") },
  englishjobs_fr: { list: englishjobs.make("englishjobs_fr") },
  englishjobs_ch: { list: englishjobs.make("englishjobs_ch") },
  jobsch: jobcloud.make("jobsch"),
  jobup: jobcloud.make("jobup"),
  jobroom: { list: jobroom.scan, detail: jobroom.detail },
  jobbank: { list: jobbank.scan, detail: jobbank.detail, detailGapMs: 5000 },
  daijob: { list: daijob.scan },
  wantedly: { list: wantedly.scan },
  remoteok: { list: remote.scan.remoteok },
  jobicy: { list: remote.scan.jobicy },
  himalayas: { list: remote.scan.himalayas },
  remotive: { list: remote.scan.remotive },
  aijobs: { list: remote.scan.aijobs },
  weworkremotely: { list: remote.scan.weworkremotely },
  eures: { list: eures.scan },
  arbeitsagentur: { list: arbeitsagentur.scan, detail: arbeitsagentur.detail, detailGapMs: 1000 },
  adzuna: { list: keyed.scan.adzuna },
  jooble: { list: keyed.scan.jooble },
  reed: { list: keyed.scan.reed },
  findwork: { list: keyed.scan.findwork },
  francetravail: { list: keyed.scan.francetravail },
  itjobs: { list: keyed.scan.itjobs },
  infojobs: { list: keyed.scan.infojobs },
  simplify: { list: simplify.scan },
  jobtech: { list: jobtech.scan },
  nav: { list: nav.scan, detail: nav.detail, detailGapMs: 500 },
  getinit: { list: getinit.scan, detail: (j) => more.ldDetail(j), detailGapMs: 1000 },
  studysmarter: { list: studysmarter.scan, detail: (j) => more.ldDetail(j), detailGapMs: 1000 },
  iamexpat: { list: iamexpat.scan },
  karriere: { list: karriere.scan, detail: (j) => more.ldDetail(j), detailGapMs: 500 },
  justjoin: { list: justjoin.scan, detail: justjoin.detail, detailGapMs: 500 },
  nofluff: { list: nofluff.scan, detail: nofluff.detail, detailGapMs: 500 },
  startupjobs: { list: startupjobs.scan, detail: startupjobs.detail, detailGapMs: 500 },
  landingjobs: { list: landingjobs.scan, detail: landingjobs.detail, detailGapMs: 500 },
  jobsacuk: { list: jobsacuk.scan, detail: jobsacuk.detail, detailGapMs: 1000 },
  builtin: { list: builtin.scan, detail: builtin.detail, detailGapMs: 1000 },
  workablejobs: { list: workablejobs.scan },
  mycareersfuture: { list: mycareersfuture.scan },
  jobsly: { list: jobsly.scan, detail: jobsly.detail, detailGapMs: 500 },
  drjobpro: { list: drjobpro.scan, detail: (j) => more.ldDetail(j), detailGapMs: 1000 },
  emploitic: { list: emploitic.scan, detail: (j) => more.ldDetail(j), detailGapMs: 1000 },
  devbg: { list: devbg.scan },
  careers: { list: ats.scanCareersPage },
};

export interface ScanOptions {
  /** Search keywords for boards that support them. Empty = provider default listing. */
  keywords?: string[];
  /** Skip the profile filter and keep every listed offer. */
  keepAll?: boolean;
  /** Already-stored offers: they are skipped before any detail page is fetched. */
  isKnown?: (job: NewJob) => boolean;
  /** Called for each matched offer that is already stored, to refresh its row; true when something changed. */
  refresh?: (job: NewJob) => boolean;
  /** Offer URLs already read by an earlier query of the same board (keyword tiers): not counted or fetched twice. */
  seen?: Set<string>;
  /** Detail pages fetched per scan (politeness cap). */
  maxDetails?: number;
  /** Where the user wants to apply; offers in other countries are dropped (unknown locations pass). */
  places?: { countries: string[]; remote: "yes" | "only" | "no" };
  /** Search filter (title / seniority / location / type); replaces the plain profile match when given. */
  decide?: (job: NewJob) => Decision;
}

/**
 * Boards that return every open offer in one response: when one of them answers without error, an offer it no
 * longer lists is gone. Paged or capped readers stay out (a short page would close live offers).
 * Contract after elliottdehn/open-jobs' ok/gone/partial board results (CC0).
 */
const FULL_BOARDS = new Set<string>(["greenhouse", "lever", "ashby", "workable", "recruitee", "gem", "rippling", "flatchr", "jobscore"]);

export interface ScanResult {
  /** Every offer URL and employer name of a complete board listing (FULL_BOARDS only), to close what disappeared. */
  listed?: { urls: string[]; companies: string[] };
  jobs: NewJob[];
  /** Distinct offers listed, before filtering. */
  total: number;
  /** Offers that passed the profile filter (before skipping known ones). */
  matched: number;
  /** Matched offers already in the database (same URL or same company + title). */
  known: number;
  /** Known offers whose stored row changed (new deadline, fuller description). */
  updated?: number;
  /** Every request was answered from the short-lived cache: nothing new was read from the board. */
  cached?: boolean;
  /** Why offers were dropped, by bucket ("senior", "location", "type", "title"…). */
  dropped: Record<string, number>;
  error?: string;
}

/** Detail pages already fetched per source run, keyed by the run's `seen` set (shared by its keyword tiers). */
const detailsUsed = new WeakMap<Set<string>, number>();
/** Crawl-delay pauses one source run may spend between detail pages. */
const DETAIL_PAUSE_BUDGET_MS = 60_000;

/**
 * A source that failed FAIL_LIMIT runs in a row rests for PAUSE_MS: scans skip it with a "Paused after…" error
 * instead of asking a dead board again, then one run tries it again (one more failure pauses it again). A run is
 * counted once, whatever its keyword tiers (they share `seen`); a stopped run does not count.
 * ponytail: in memory per process, so a restart forgets it; keep the streak on the sources row to switch a saved
 * source off for good.
 */
const FAIL_LIMIT = 5;
const PAUSE_MS = 24 * 3_600_000;
const streaks = ((globalThis as { __khedmaFailStreaks?: Map<string, { fails: number; run?: object; until?: number }> }).__khedmaFailStreaks ??= new Map());
export const clearFailStreaks = () => streaks.clear();

function recordOutcome(key: string, run: object, failed: boolean): void {
  if (!failed) return void streaks.delete(key);
  const s = streaks.get(key) ?? { fails: 0 };
  if (s.run === run) return;
  s.run = run;
  if (++s.fails >= FAIL_LIMIT) {
    s.until = Date.now() + PAUSE_MS;
    s.fails = FAIL_LIMIT - 1;
  }
  streaks.set(key, s);
}

/** Scan one source: list, dedupe by url, filter, refresh and skip known offers, enrich the new ones with detail pages. */
export function scanSource(source: { kind: string; handle: string }, profile: Profile, opts: ScanOptions = {}): Promise<ScanResult> {
  const requests = { hits: 0, misses: 0 };
  return scanCache.run(requests, async () => {
    const r = await readSource(source, profile, opts);
    return { ...r, cached: requests.hits > 0 && requests.misses === 0 };
  });
}

async function readSource(source: { kind: string; handle: string }, profile: Profile, opts: ScanOptions): Promise<ScanResult> {
  const provider = PROVIDERS[source.kind as ProviderKind];
  if (!provider) return { jobs: [], total: 0, matched: 0, known: 0, dropped: {}, error: `Unknown source kind: ${source.kind}` };
  if (HOSTED && CATALOG.some((c) => c.kind === source.kind && c.localOnly)) return { jobs: [], total: 0, matched: 0, known: 0, dropped: {}, error: "Local only: this board refuses hosted servers" };
  const key = `${source.kind}:${source.handle.trim().toLowerCase()}`;
  const until = streaks.get(key)?.until ?? 0;
  if (until > Date.now()) return { jobs: [], total: 0, matched: 0, known: 0, dropped: {}, error: `Paused after ${FAIL_LIMIT} failed scans in a row, until ${new Date(until).toISOString()}` };
  const seen = opts.seen ?? new Set<string>();
  const listed = await provider.list(source.handle, opts.keywords ?? []);
  const error = listed.error;
  // Keyed boards are left out: a missing or wrong key is the user's to fix, and online the pause would hit every account.
  if (!scanSignal.getStore()?.aborted && !CATALOG.some((c) => c.kind === source.kind && c.needsEnv)) recordOutcome(key, seen, !!error && !listed.jobs.length);
  const all = listed.jobs.map((j) => tidyJob({ ...j, url: canonicalPostingUrl(j.url) }));
  // One offer listed twice (two pages, two keywords, an earlier tier) counts once.
  const jobs = all.filter((j) => !seen.has(j.url) && !!seen.add(j.url));
  const dropped: Record<string, number> = {};
  const decide = (j: NewJob): Decision => {
    if (opts.keepAll) return { keep: true, reasons: [] };
    if (opts.decide) return opts.decide(j);
    if (!matchesProfile(j, profile)) return { keep: false, reasons: ["title"] };
    if (opts.places && !fitsPlaces(j, opts.places)) return { keep: false, reasons: ["location"] };
    return { keep: true, reasons: [] };
  };
  const keep = (j: NewJob) => {
    const d = decide(j);
    if (!d.keep) {
      const b = dropBucket(d.reasons);
      dropped[b] = (dropped[b] ?? 0) + 1;
    }
    return d.keep;
  };
  const matched = jobs.filter(keep);
  const fresh: NewJob[] = [];
  let updated = 0;
  for (const j of matched) {
    if (!opts.isKnown?.(j)) fresh.push(j);
    else if (opts.refresh?.(j)) updated++;
  }

  let out = fresh;
  if (provider.detail && fresh.length) {
    // The budget covers every query of one source run (its keyword tiers share `seen`), and a slow crawl delay
    // gets fewer pages: Job Bank's 5 s pause allows 12, not 20 (100 s).
    const used = detailsUsed.get(seen) ?? 0;
    const cap = Math.max(0, Math.min(opts.maxDetails ?? 20, provider.detailGapMs ? Math.floor(DETAIL_PAUSE_BUDGET_MS / provider.detailGapMs) : Infinity) - used);
    detailsUsed.set(seen, used + Math.min(cap, fresh.length));
    // ponytail: detail pages are fetched 3 at a time with a 400 ms gap; raise only if boards allow it.
    const enriched = await mapLimit(fresh.slice(0, cap), provider.detailGapMs ? 1 : 3, async (j) => {
      const d = await provider.detail!(j).catch(() => null);
      if (!d) return j;
      const n = tidyJob({ ...j, ...Object.fromEntries(Object.entries(d).filter(([, v]) => v !== null && v !== undefined && v !== "")) } as NewJob);
      // Reclassify with the full text; keep a listing-level internship type if the body is vague.
      const t = guessType(n.title, n.description);
      return { ...n, type: t === "emploi" ? j.type : t, tags: extractTags(n.title, n.description) };
    }, provider.detailGapMs ?? 400);
    out = [...enriched, ...fresh.slice(cap)].filter(keep);
  }
  // Employers as listed and as cleaned: saved offers may carry either spelling ("Acme SARL", "Acme").
  const complete = !error && all.length && FULL_BOARDS.has(source.kind) ? { urls: all.map((j) => j.url), companies: [...new Set([...listed.jobs.map((j) => j.company.trim()), ...all.map((j) => j.company)])] } : undefined;
  return { jobs: out, total: jobs.length, matched: matched.length, known: matched.length - fresh.length, updated, dropped, error, listed: complete };
}
