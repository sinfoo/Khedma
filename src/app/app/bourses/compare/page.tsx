import type { Metadata } from "next";
import Link from "next/link";
import { GraduationCap } from "lucide-react";
import { getDict } from "@/lib/i18n/server";
import { fmt } from "@/lib/i18n/dict";
import { getProfile } from "@/lib/db";
import { docsFor } from "@/lib/bourses/checklist";
import { inferCriteria } from "@/lib/bourses/criteria";
import { todayYmd } from "@/lib/bourses/deadline";
import { evaluate } from "@/lib/bourses/rank";
import { findBourse, lastCriteria, listTracking } from "@/lib/bourses/store";
import { EmptyState, PageHeader } from "@/components/kit";
import { MatchRing, hostText } from "@/components/bourses/bourse-card";
import { chipTone, deadlineText, eligibilityText, feeLabel, languageLabel, moneyLabel } from "@/components/bourses/text";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getDict()).t.bourses2.more.compareTitle };
}

/** The scholarships the student follows, one column each: what decides between them on one screen. */
export default async function CompareBourses() {
  const { t, locale } = await getDict();
  const m = t.bourses2;
  const d = m.detail;
  const today = todayYmd();
  const criteria = lastCriteria() ?? inferCriteria(getProfile(), today).criteria;
  const items = listTracking()
    .map((tr) => ({ tr, b: findBourse(tr.item, today) }))
    .filter((x): x is { tr: typeof x.tr; b: NonNullable<typeof x.b> } => !!x.b)
    .map((x) => ({ ...x, v: evaluate(x.b, criteria, today) }))
    .sort((a, c) => c.v.score - a.v.score);
  const back = { href: "/app/bourses?tab=mine", label: m.tabs.mine };

  if (items.length < 2)
    return (
      <>
        <PageHeader back={back} title={m.more.compareTitle} />
        <EmptyState icon={<GraduationCap />} title={m.more.compareEmpty} hint={m.empty.mine.hint}>
          <Link href="/app/bourses" className="btn btn-primary">{m.empty.mine.cta}</Link>
        </EmptyState>
      </>
    );

  const rows: [string, (x: (typeof items)[number]) => React.ReactNode][] = [
    [d.match, (x) => <MatchRing score={x.v.score} label={fmt(m.card.matchLabel, { n: x.v.score })} size={40} />],
    [m.track.status, (x) => m.statuses[x.tr.status]],
    [d.provider, (x) => x.b.provider],
    [d.host, (x) => hostText(t, x.b.hostCountries, locale, 4)],
    [d.levels, (x) => x.b.levels.map((l) => m.levels[l]).join(", ") || d.notStated],
    [d.funding, (x) => (x.b.funding ? <span className={chipTone(x.b.funding === "full" ? "success" : "")}>{m.funding[x.b.funding]}</span> : d.notStated)],
    [d.amount, (x) => moneyLabel(t, x.b, locale) ?? d.notStated],
    [d.fee, (x) => feeLabel(t, x.b) ?? d.notStated],
    [d.languages, (x) => x.b.languages.map((l) => languageLabel(l, locale)).join(", ") || d.notStated],
    [d.tests, (x) => x.b.languageTests?.join(", ") || "—"],
    [d.deadline, (x) => { const dl = deadlineText(t, x.v.deadline, locale, x.b.kind); return <span className={chipTone(dl.tone)}>{dl.label}{dl.detail ? ` · ${dl.detail}` : ""}</span>; }],
    [d.eligibility, (x) => eligibilityText(t, x.v.eligibility, criteria.nationality, locale).label],
    [m.track.docs, (x) => { const docs = docsFor(x.b.levels, x.b.providerType === "government"); return fmt(m.mine.docs, { done: docs.filter((k) => x.tr.checklist[k]).length, n: docs.length }); }],
  ];

  return (
    <>
      <PageHeader back={back} title={m.more.compareTitle} lead={m.more.compareLead} />
      <div className="card overflow-x-auto">
        <table className="table min-w-[640px] text-sm">
          <caption className="sr-only">{m.more.compareTitle}</caption>
          <thead>
            <tr>
              <td />
              {items.map((x) => (
                <th key={x.b.id} scope="col" className="min-w-[180px] align-top">
                  <Link href={`/app/bourses/${x.b.id}`} className="font-semibold text-ink hover:text-accent-text">{x.b.name}</Link>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(([label, cell]) => (
              <tr key={label}>
                <th scope="row" className="whitespace-nowrap text-muted">{label}</th>
                {items.map((x) => <td key={x.b.id} className="align-top">{cell(x)}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
