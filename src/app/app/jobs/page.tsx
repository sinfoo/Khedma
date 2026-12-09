import { pageTitle } from "@/lib/i18n/title";
import Link from "next/link";
import { Link2, Plus, Radar } from "lucide-react";
import { getDict } from "@/lib/i18n/server";
import { fmt } from "@/lib/i18n/dict";
import { EmptyState, PageHeader } from "@/components/kit";
import { OffersBrowser } from "@/components/offers/offers-browser";
import { ScoreNewButton } from "@/components/offers/score-new-button";
import { defaultKeywords, listSourceRows } from "@/lib/repo/sources";
import { cvForMatching } from "@/lib/repo/offers";
import { loadDemoJobs } from "@/app/actions/jobs";
import { listOfferRows, listSources, listViews, parseFilters, unevaluated } from "@/lib/repo/offers";
import { db, getProfile, kvGet, listOfferFeedback, offerExtras, stats } from "@/lib/db";
import { getEngine } from "@/lib/ai";
import { getProfileExtra } from "@/lib/cv/profile-extra";
import { placeOf, type OfferRow } from "@/lib/offers-filter";
import { dedupeKey, offerTraits } from "@/lib/sources/classify";
import { getSearchPrefs, postingSites } from "@/lib/search/store";
import { sponsorKey } from "@/lib/sponsors";
import { leanScorer, suggestNegatives } from "@/lib/recommend/feedback";
import { ExcludeSuggestion, PfeSeason } from "@/components/offers/list-hints";

export const generateMetadata = pageTitle("offers");

/**
 * Read-time extras for the list: contract chips, language, work mode, visa sponsor, sites, score dimensions and the
 * "more / less like this" lean. Only these small fields go to the browser, never the descriptions.
 */
// ponytail: traits are re-read from 4,000 characters of text on every render (a few ms per hundred offers); store them
// on the row at insert time if the list grows to many thousands.
function enrich(rows: OfferRow[], archived: boolean): OfferRow[] {
  const extras = new Map(offerExtras(archived).map((x) => [x.id, x]));
  const marks = listOfferFeedback();
  const votes = new Map(marks.filter((m) => m.reason === "more" || m.reason === "less").map((m) => [m.job_id, m.vote > 0 ? (1 as const) : (-1 as const)]));
  // Starred and tracked offers are quiet "more like this" signals.
  const kept = rows.filter((r) => r.starred || r.appId).map((r) => ({ title: r.title, company: r.company, vote: 0.5 }));
  const lean = leanScorer([...marks.map((m) => ({ title: m.title, company: m.company, vote: m.vote })), ...kept]);
  const sites = postingSites();
  // Only registers already downloaded (an offer page abroad fetches them): the list never waits on a download.
  const register = (c: "GB" | "NL") => new Set(kvGet<{ keys: string[] } | null>(`sponsors:${c}`, null)?.keys ?? []);
  const sponsors = { GB: register("GB"), NL: register("NL") };
  return rows.map((r) => {
    const x = extras.get(r.id);
    const tr = offerTraits(r.title, x?.text ?? "", r.remote);
    const code = placeOf(r);
    return {
      ...r,
      ...tr,
      sponsor: code === "GB" || code === "NL" ? sponsors[code].has(sponsorKey(r.company)) : false,
      sites: sites.get(dedupeKey(r.company, r.title)) ?? 1,
      dims: x?.dims ?? null,
      lean: Math.round(lean(r) * 100) / 100,
      vote: votes.get(r.id) ?? null,
    };
  });
}

/** One word worth leaving out of scans, read from the offers set aside by hand. */
function exclusionHint(rows: OfferRow[]) {
  const marks = listOfferFeedback();
  const kept = [...rows.filter((r) => r.starred || r.appId).map((r) => r.title), ...marks.filter((m) => m.vote > 0).map((m) => m.title)];
  return suggestNegatives(marks.filter((m) => m.vote < 0).map((m) => m.title), kept, getSearchPrefs().titleBlacklist)[0] ?? null;
}

export default async function JobsPage({ searchParams }: PageProps<"/app/jobs">) {
  const { t } = await getDict();
  const o = t.offers2;
  const L = o.list2;
  const sp = await searchParams;
  const f = parseFilters(sp);
  const all = listOfferRows(f.archived);
  const s = stats();
  const pending = unevaluated();

  if (!f.archived && all.length === 0) {
    // Everything archived: the archive must stay one click away.
    const archivedN = (db().prepare("SELECT COUNT(*) AS n FROM jobs WHERE archived = 1").get() as { n: number }).n;
    const kw = defaultKeywords(getProfile(), cvForMatching().text).slice(0, 4).join(" · ");
    const enabled = listSourceRows().filter((x) => x.enabled);
    const names = enabled.slice(0, 5).map((x) => x.label).join(", ");
    const sources = enabled.length > 5 ? `${names}… (${fmt(L.sourcesN, { n: enabled.length })})` : names || fmt(L.sourcesN, { n: 0 });
    return (
      <>
        <PageHeader title={o.title} />
        <EmptyState
          icon={<Radar aria-hidden="true" />}
          title={L.emptyTitle}
          hint={
            kw ? (
              <>
                {L.emptyHint.split("{kw}")[0]}
                <strong className="text-ink">{kw}</strong>
                {fmt(L.emptyHint.split("{kw}")[1] ?? "", { sources })}
              </>
            ) : (
              fmt(L.emptyHintNoKw, { sources })
            )
          }
        >
          <Link href="/app/sources?scan=1" className="btn btn-saffron btn-lg">
            <Radar size={16} aria-hidden="true" /> {L.scanBoards}
          </Link>
          <Link href="/app/jobs/new" className="btn btn-outline btn-lg">
            <Link2 size={16} aria-hidden="true" /> {L.pastePosting}
          </Link>
          {archivedN > 0 && (
            <Link href="/app/jobs?archived=1" className="btn btn-ghost btn-lg">{fmt(L.seeArchived, { n: archivedN })}</Link>
          )}
          <form action={async () => { "use server"; await loadDemoJobs(); }} className="basis-full text-center">
            <p className="text-[0.78rem] text-muted">
              {L.orDemo} <button className="font-semibold text-accent-text hover:underline">{L.loadDemo}</button>
            </p>
          </form>
        </EmptyState>
      </>
    );
  }

  const engine = await getEngine(getProfile().settings);
  const profile = getProfile();
  const month = new Date().getMonth() + 1;
  // October to February, for students who look for a PFE (or have not said).
  const pfeSeason = (month >= 10 || month <= 2) && (!profile.target_types.length || profile.target_types.includes("pfe"));
  const hint = f.archived ? null : exclusionHint(all);
  return (
    <>
      <PageHeader
        title={o.title}
        lead={pending.length ? fmt(o.lead2, { n: s.jobs, e: s.evaluated, u: pending.length }) : fmt(o.lead2None, { n: s.jobs, e: s.evaluated })}
        actions={
          <>
            <ScoreNewButton n={pending.length} online={engine.online} engine={engine.online ? L.engineOnline : L.engineOffline} />
            <Link href="/app/jobs/new" className="btn btn-outline">
              <Plus size={15} aria-hidden="true" /> {o.add}
            </Link>
          </>
        }
      />
      {pfeSeason && <PfeSeason year={new Date().getFullYear() - (month <= 2 ? 1 : 0)} />}
      {hint && <ExcludeSuggestion word={hint.word} n={hint.n} />}
      {/* No key on the filters: the browser follows the URL itself, and a remount would drop the selection and a running evaluation. */}
      <OffersBrowser
        all={enrich(all, f.archived)}
        filters={f}
        views={listViews()}
        sources={listSources()}
        myCountries={getProfileExtra().places.countries}
        pending={pending}
        autoEvaluate={sp.evaluate === "1"}
      />
    </>
  );
}
