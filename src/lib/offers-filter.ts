// Client-safe offer filtering: no database import, so the Offers page can filter instantly in the browser.
import { REGIONS, REMOTE_CODE, countryOf, type RegionKey } from "./geo";
import { compileKeyword, fold as foldPlain } from "./search/filter";
import { JOB_TYPES, type Evaluation, type JobType } from "./types";
import { OFFER_LANGS, fold, type Contract, type OfferLang, type WorkMode } from "./sources/classify";
import type { EvergreenReason } from "./evergreen";

/**
 * How fast an offer goes stale, by contract type (half-life in days). PFE calls come in waves (October to February)
 * and stay open for weeks; job offers are filled faster.
 */
// ponytail: fixed half-lives from how boards behave; fit them to time-to-close once outcomes are recorded.
export const HALF_LIFE: Record<JobType, number> = { pfe: 45, stage: 30, alternance: 30, emploi: 14, freelance: 7 };
/** 1 for an offer posted today, 0.5 after one half-life of its type, towards 0 after. */
export const freshness = (days: number, type: JobType) => Math.pow(0.5, Math.max(0, days) / (HALF_LIFE[type] ?? 21));
export const WORK_MODES: WorkMode[] = ["remote", "hybrid", "onsite"];

export const VERDICTS = ["apply_now", "apply", "maybe", "skip"] as const;

/** How many offers "Score the best matches" scores in one run. */
export const BEST_BATCH = 20;
/**
 * One honest estimate for n scores with the active engine: the online AI reads each posting (about 10 s each),
 * the offline rules are near instant. Units read the same in French and English.
 */
export function scoreTime(n: number, online: boolean): string {
  const s = n * (online ? 10 : 0.2);
  if (s < 60) return "< 1 min";
  const m = Math.round(s / 60);
  return m < 60 ? `≈ ${m} min` : `≈ ${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")}`;
}
export const SORTS = ["newest", "score", "deadline", "company"] as const;
export type Sort = (typeof SORTS)[number];
export type VerdictFilter = Evaluation["verdict"] | "none";
/** "Posted in the last N days" windows. */
export const POSTED_DAYS = [1, 3, 7, 30] as const;
export type PostedDays = (typeof POSTED_DAYS)[number];
const REGION_KEYS = REGIONS.map((r) => r.key);

export interface OfferFilters {
  q: string;
  /** Exclude words: an offer whose title, company, place or tags contain one of them is hidden. */
  not: string[];
  types: JobType[];
  verdicts: VerdictFilter[];
  min: number; // 0 = any, else 1..5
  /** Work mode; "remote" is `remote=1` in the URL, as before the hybrid and on-site choices existed. */
  remote: "" | WorkMode;
  /** Posting languages, detected from the text. */
  langs: OfferLang[];
  /** Only offers abroad whose employer is on a visa sponsor register. */
  visa: boolean;
  /** Only offers whose deadline has passed (the "Expired" tab). */
  expired: boolean;
  countries: string[]; // ISO codes or REMOTE
  /** Region pills; an offer passes when its country is in a picked region or in `countries`. */
  regions: RegionKey[];
  /** Posted in the last N days (the day Khedma first saw it when the board gives no date); 0 = any time. */
  posted: 0 | PostedDays;
  deadline: boolean;
  starred: boolean;
  tracked: "" | "yes" | "no";
  source: string;
  dup: boolean;
  archived: boolean;
  /** Also list expired offers and "skip" verdicts, hidden by default. */
  all: boolean;
  sort: Sort;
}

type Params = URLSearchParams | Record<string, string | string[] | undefined>;
const get = (p: Params, k: string): string => {
  const v = p instanceof URLSearchParams ? p.get(k) : p[k];
  return (Array.isArray(v) ? v[0] : (v ?? "")).trim();
};
const list = <T extends string>(raw: string, allowed: readonly T[]) => raw.split(",").filter((x): x is T => (allowed as readonly string[]).includes(x));

export function parseFilters(p: Params): OfferFilters {
  const min = Number(get(p, "min"));
  const sort = get(p, "sort") as Sort;
  const tracked = get(p, "tracked");
  const posted = Number(get(p, "posted")) as PostedDays;
  const remote = get(p, "remote");
  return {
    q: get(p, "q").slice(0, 100),
    not: [...new Set(get(p, "not").split(",").map((w) => w.trim().toLowerCase().slice(0, 30)).filter(Boolean))].slice(0, 10),
    types: list(get(p, "type"), JOB_TYPES),
    verdicts: list<VerdictFilter>(get(p, "verdict"), [...VERDICTS, "none"]),
    min: Number.isFinite(min) ? Math.min(5, Math.max(0, Math.round(min * 2) / 2)) : 0,
    remote: remote === "1" ? "remote" : remote === "hybrid" || remote === "onsite" ? remote : "",
    langs: list(get(p, "lang"), OFFER_LANGS),
    visa: get(p, "visa") === "1",
    expired: get(p, "expired") === "1",
    countries: get(p, "country")
      .split(",")
      .map((c) => c.trim().toUpperCase())
      .filter((c) => /^[A-Z]{2}$|^REMOTE$/.test(c))
      .slice(0, 30),
    regions: list(get(p, "region"), REGION_KEYS),
    posted: POSTED_DAYS.includes(posted) ? posted : 0,
    deadline: get(p, "deadline") === "1",
    starred: get(p, "starred") === "1",
    tracked: tracked === "yes" || tracked === "no" ? tracked : "",
    source: get(p, "source").slice(0, 30),
    dup: get(p, "dup") === "1",
    archived: get(p, "archived") === "1",
    all: get(p, "all") === "1",
    sort: SORTS.includes(sort) ? sort : "score",
  };
}

/** Canonical query string (stable key order, defaults omitted). Used for saved views and export links. */
export function filtersToQuery(f: OfferFilters): string {
  const p = new URLSearchParams();
  if (f.q) p.set("q", f.q);
  if (f.not.length) p.set("not", f.not.join(","));
  if (f.types.length) p.set("type", f.types.join(","));
  if (f.verdicts.length) p.set("verdict", f.verdicts.join(","));
  if (f.min) p.set("min", String(f.min));
  if (f.remote) p.set("remote", f.remote === "remote" ? "1" : f.remote);
  if (f.langs.length) p.set("lang", f.langs.join(","));
  if (f.visa) p.set("visa", "1");
  if (f.expired) p.set("expired", "1");
  if (f.countries.length) p.set("country", f.countries.join(","));
  if (f.regions.length) p.set("region", f.regions.join(","));
  if (f.posted) p.set("posted", String(f.posted));
  if (f.deadline) p.set("deadline", "1");
  if (f.starred) p.set("starred", "1");
  if (f.tracked) p.set("tracked", f.tracked);
  if (f.source) p.set("source", f.source);
  if (f.dup) p.set("dup", "1");
  if (f.archived) p.set("archived", "1");
  if (f.all) p.set("all", "1");
  if (f.sort !== "score") p.set("sort", f.sort);
  return p.toString();
}

export interface OfferRow {
  id: number;
  title: string;
  company: string;
  location: string;
  remote: boolean;
  type: JobType;
  source: string;
  url: string;
  tags: string[];
  deadline: string | null;
  /** Posting date from the board (yyyy-mm-dd), when it gives one. */
  posted_at?: string | null;
  created_at: string;
  archived: boolean;
  starred: boolean;
  score: number | null;
  verdict: Evaluation["verdict"] | null;
  engine: string | null;
  appId: number | null;
  status: string | null;
  dup: { id: number; title: string; newer: boolean } | null;
  evergreen: EvergreenReason[];
  // Read-time extras the Offers page adds (absent in the CSV export and older callers).
  contracts?: Contract[];
  lang?: OfferLang | null;
  mode?: WorkMode | null;
  /** Abroad offer whose employer is on the country's visa sponsor register. */
  sponsor?: boolean;
  /** Distinct sites that listed this role (company + title). */
  sites?: number;
  /** The evaluation's dimensions, for the score breakdown on hover. */
  dims?: Pick<Evaluation, "match" | "target" | "growth" | "culture" | "red_flags"> | null;
  /** -1..1: how much this offer looks like the ones marked "more" (+) or "less" (-) like this. */
  lean?: number;
  /** This offer's own "more / less like this" mark. */
  vote?: 1 | -1 | null;
}

const today = () => new Date().toLocaleDateString("sv");
const dkey = (d: string | null) => (!d ? "9" : d.slice(0, 10) < today() ? `8${d}` : `0${d}`);
export const isExpired = (r: Pick<OfferRow, "deadline">) => !!r.deadline && r.deadline.slice(0, 10) < today();
const expired = isExpired;
const ageDays = (r: OfferRow) => Math.max(0, (Date.now() - Date.parse(postedDay(r))) / 86_400_000);

/**
 * Best-first rank: live offers before expired ones, then the fit score. A keyword estimate counts half a point less
 * than a real evaluation, so a 4.2 estimate no longer outranks a 4.0 scored by the AI. Freshness (decaying by
 * contract type) and the "more / less like this" lean move offers within about half a point: never past a real gap.
 */
// ponytail: flat 0.5 discount for estimates and fixed weights for freshness and lean; calibrate against outcomes.
const rank = (r: OfferRow) =>
  (expired(r) ? -10 : 0) + (r.score === null ? -1 : r.score - (r.engine === "heuristic" ? 0.5 : 0)) + 0.3 * freshness(ageDays(r), r.type) + 0.4 * (r.lean ?? 0);

/** Country code of an offer's place (REMOTE for remote-only ones), remembered per location: `countryOf` is regex-heavy. */
const places = new Map<string, string | null>();
export function placeOf(r: Pick<OfferRow, "location" | "remote">): string | null {
  const k = `${r.remote ? 1 : 0}${r.location}`;
  if (!places.has(k)) places.set(k, countryOf(r.location) ?? (r.remote ? REMOTE_CODE : null));
  return places.get(k)!;
}

const dayAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toLocaleDateString("sv");
/** The day an offer was posted; when the board gives no date, the day Khedma first saw it. */
// ponytail: day granularity (boards publish a date, not an hour), so "24 h" means today or yesterday.
export const postedDay = (r: Pick<OfferRow, "posted_at" | "created_at">) => (r.posted_at || r.created_at).slice(0, 10);

/** Remote, hybrid or on-site: what the posting says, else on-site unless the board flagged the offer remote. */
export const modeOf = (r: Pick<OfferRow, "remote" | "mode">): WorkMode => (r.mode === "hybrid" ? "hybrid" : r.remote || r.mode === "remote" ? "remote" : "onsite");

/** One test per filter group. A row is listed when every group passes; facet counts leave one group out at a time. */
function tests(f: OfferFilters) {
  const q = fold(f.q);
  // Same matcher as the scan's "also exclude" list: plain words are substrings, `word:senior` is a whole word.
  const not = f.not.map(compileKeyword);
  const codes = new Set<string>([...f.countries, ...REGIONS.filter((x) => f.regions.includes(x.key)).flatMap((x) => x.codes)]);
  const since = f.posted ? dayAgo(f.posted) : "";
  const text = (r: OfferRow) => `${r.title} ${r.company} ${r.location} ${r.tags.join(" ")}`;
  // Tracked and starred offers, the archive and "show all" are never trimmed.
  const keep = (r: OfferRow) => f.all || f.archived || f.expired || !!r.appId || r.starred;
  return {
    base: (r: OfferRow) => keep(r) || !expired(r),
    expired: (r: OfferRow) => !f.expired || expired(r),
    q: (r: OfferRow) => !q || fold(text(r)).includes(q),
    // ponytail: the description is not sent to the list, so exclude words read the same fields as the search box.
    not: (r: OfferRow) => {
      if (!not.length) return true;
      const t = foldPlain(text(r));
      return !not.some((m) => m(t));
    },
    type: (r: OfferRow) => !f.types.length || f.types.includes(r.type),
    // "Skip" verdicts stay out of the default list, but picking that verdict by name lists them.
    verdict: (r: OfferRow) => (f.verdicts.length ? f.verdicts.includes(r.verdict ?? "none") : keep(r) || r.verdict !== "skip"),
    min: (r: OfferRow) => !f.min || (r.score ?? 0) >= f.min,
    remote: (r: OfferRow) => !f.remote || modeOf(r) === f.remote,
    lang: (r: OfferRow) => !f.langs.length || (!!r.lang && f.langs.includes(r.lang)),
    visa: (r: OfferRow) => !f.visa || !!r.sponsor,
    place: (r: OfferRow) => !codes.size || codes.has(placeOf(r) ?? ""),
    posted: (r: OfferRow) => !since || postedDay(r) >= since,
    deadline: (r: OfferRow) => !f.deadline || !!r.deadline,
    starred: (r: OfferRow) => !f.starred || r.starred,
    tracked: (r: OfferRow) => !f.tracked || (f.tracked === "yes") === !!r.appId,
    source: (r: OfferRow) => !f.source || r.source === f.source,
    dup: (r: OfferRow) => !f.dup || !!r.dup,
  };
}

type Counts = Record<string, number>;
export interface Facets {
  type: Counts;
  verdict: Counts;
  country: Counts;
  region: Counts;
  posted: Counts;
  tracked: Counts;
  source: Counts;
  mode: Counts;
  lang: Counts;
  /** On/off filters: how many offers the list would hold with the flag on. */
  flag: Counts;
}

/**
 * How many offers each filter option would list, the other filters staying as they are: an option's count ignores
 * its own group, so picking "PFE" does not zero the count next to "Stage".
 */
export function facetCounts(rows: OfferRow[], f: OfferFilters): Facets {
  const ts = Object.entries(tests(f));
  const out: Facets = { type: {}, verdict: {}, country: {}, region: {}, posted: {}, tracked: {}, source: {}, mode: {}, lang: {}, flag: {} };
  const inc = (c: Counts, k: string) => (c[k] = (c[k] ?? 0) + 1);
  const days = POSTED_DAYS.map((n) => [String(n), dayAgo(n)] as const);
  for (const r of rows) {
    const failed = ts.filter(([, t]) => !t(r)).map(([k]) => k);
    if (failed.length > 1) continue;
    // The row counts for a group when that group is the only thing (or nothing) keeping it out.
    const open = (g: string) => !failed.length || failed[0] === g;
    if (open("type")) inc(out.type, r.type);
    if (open("verdict")) inc(out.verdict, r.verdict ?? "none");
    if (open("place")) {
      const code = placeOf(r);
      if (code) inc(out.country, code);
      for (const x of REGIONS) if (code && (x.codes as readonly string[]).includes(code)) inc(out.region, x.key);
    }
    if (open("posted")) for (const [n, since] of days) if (postedDay(r) >= since) inc(out.posted, n);
    if (open("tracked")) inc(out.tracked, r.appId ? "yes" : "no");
    if (open("source")) inc(out.source, r.source);
    if (open("remote")) inc(out.mode, modeOf(r));
    if (open("lang") && r.lang) inc(out.lang, r.lang);
    if (open("visa") && r.sponsor) inc(out.flag, "visa");
    // Expired offers are hidden by default: the "Expired" tab counts them anyway.
    if ((open("expired") || failed[0] === "base") && expired(r)) inc(out.flag, "expired");
    if (open("deadline") && r.deadline) inc(out.flag, "deadline");
    if (open("starred") && r.starred) inc(out.flag, "starred");
    if (open("dup") && r.dup) inc(out.flag, "dup");
  }
  return out;
}

export function applyFilters(rows: OfferRow[], f: OfferFilters): OfferRow[] {
  const ts = Object.values(tests(f));
  const out = rows.filter((r) => ts.every((t) => t(r)));
  const by: Record<Sort, (a: OfferRow, b: OfferRow) => number> = {
    newest: (a, b) => postedDay(b).localeCompare(postedDay(a)) || b.created_at.localeCompare(a.created_at) || b.id - a.id,
    score: (a, b) => rank(b) - rank(a) || b.id - a.id,
    // Live deadlines first (soonest on top), then expired ones, then none.
    deadline: (a, b) => dkey(a.deadline).localeCompare(dkey(b.deadline)) || b.id - a.id,
    company: (a, b) => a.company.localeCompare(b.company) || a.title.localeCompare(b.title),
  };
  return out.sort(by[f.sort]);
}
