import type { Metadata } from "next";
import Link from "next/link";
import { getDict } from "@/lib/i18n/server";
import { PageHeader } from "@/components/kit";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getDict()).t.coach2.more.negotiate.title };
}

/** A fixed script, no figures: the numbers come from the salary pages. */
export default async function NegotiatePage() {
  const { t } = await getDict();
  const n = t.coach2.more.negotiate;
  const blocks: [string, readonly string[]][] = [
    [n.rulesTitle, n.rules],
    [n.tnTitle, n.tn],
    [n.abroadTitle, n.abroad],
    [n.avoidTitle, n.avoid],
  ];
  return (
    <>
      <PageHeader back={{ href: "/app/coach", label: t.coach2.title }} title={n.title} lead={n.lead} actions={<Link href="/app/salaries" className="btn btn-outline btn-sm">{n.salaries}</Link>} />
      <div className="grid gap-4 md:grid-cols-2">
        {blocks.map(([title, items]) => (
          <section key={title} className="card p-4" aria-label={title}>
            <h2 className="card-title text-[0.95rem]">{title}</h2>
            <ul className="mt-2 grid list-disc gap-1.5 pl-5 text-sm">
              {items.map((x) => <li key={x}>{x}</li>)}
            </ul>
          </section>
        ))}
      </div>
    </>
  );
}
