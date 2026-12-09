import { pageTitle } from "@/lib/i18n/title";
import Link from "next/link";
import { getDict } from "@/lib/i18n/server";
import { fmt } from "@/lib/i18n/dict";
import { BANK, STACKS, TRACKS, isStack, type Stack } from "@/lib/coach/bank";
import { isTrack, orderDrill } from "@/lib/coach/logic";
import { drillStates } from "@/lib/repo/coach";
import { PageHeader } from "@/components/kit";
import { CoachTabs } from "@/components/coach/parts";
import { coachCounts } from "@/components/coach/counts";
import { Drill } from "@/components/coach/drill";

export const generateMetadata = pageTitle("drill");

const ROUND = 10;

function buildRound(track: string | null, stack: Stack | null, locale: "fr" | "en") {
  const states = drillStates();
  const now = new Date();
  const pool = stack ? BANK.filter((q) => STACKS[stack](q.id)) : BANK.filter((q) => q.type === "technical" && (!track || q.tracks.some((t) => t === track)));
  const due = pool.filter((q) => {
    const s = states.get(q.id);
    return s && Date.parse(s.due_at) <= now.getTime();
  }).length;
  const cards = orderDrill(pool, states, now, ROUND).map((q) => ({ id: q.id, text: q[locale], hints: q.hints[locale], box: states.get(q.id)?.box ?? 0 }));
  return { cards, due };
}

export default async function DrillPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { t, locale } = await getDict();
  const d = t.coach2.drill;
  const sp = await searchParams;
  const track = isTrack(sp.track) ? sp.track : null;
  const stack = isStack(sp.stack) ? sp.stack : null;
  const { cards, due } = buildRound(track, stack, locale);

  return (
    <>
      <PageHeader eyebrow={t.coach2.title} title={d.heading} lead={d.lead} />
      <CoachTabs t={t} current="drill" counts={coachCounts()} />
      <nav aria-label={d.track} className="mb-6 flex flex-wrap items-center gap-1.5">
        {[null, ...TRACKS].map((tr) => (
          <Link
            key={tr ?? "all"}
            href={tr ? `/app/coach/drill?track=${tr}` : "/app/coach/drill"}
            aria-current={!stack && track === tr ? "page" : undefined}
            className={`chip !px-3 !py-1 text-sm ${!stack && track === tr ? "chip-accent" : "hover:border-line-strong"}`}
          >
            {tr ? t.coach2.tracks[tr] : d.allTracks}
          </Link>
        ))}
        <span className="ml-auto text-xs text-muted">{fmt(d.dueCount, { n: due })}</span>
      </nav>
      {/* Short exercises on one technology, next to the tracks by job family. */}
      <nav aria-label={d.stack} className="-mt-3 mb-6 flex flex-wrap items-center gap-1.5">
        <span className="mr-1 text-xs text-muted">{d.stack}</span>
        {(Object.keys(STACKS) as Stack[]).map((st) => (
          <Link
            key={st}
            href={`/app/coach/drill?stack=${st}`}
            aria-current={stack === st ? "page" : undefined}
            className={`chip !px-3 !py-1 text-sm ${stack === st ? "chip-accent" : "hover:border-line-strong"}`}
          >
            {d.stacks[st]}
          </Link>
        ))}
      </nav>
      <Drill key={`${stack ?? track ?? "all"}-${cards.map((c) => c.id).join(",")}`} cards={cards} />
    </>
  );
}
