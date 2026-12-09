import { pageTitle } from "@/lib/i18n/title";
import Link from "next/link";
import { FileText, ListChecks } from "lucide-react";
import { getDict } from "@/lib/i18n/server";
import { db, getJob, getProfile } from "@/lib/db";
import { getCvSource, sectionizeToMarkdown } from "@/lib/cv/source";
import { paperFor } from "@/lib/cv/export";
import { getProfileExtra } from "@/lib/cv/profile-extra";
import { getVersions } from "@/lib/cv/versions-store";
import { EmptyState, PageHeader } from "@/components/kit";
import { CvStudio, type OfferOption } from "@/components/profile/cv-studio";
import { docFontVars } from "@/app/print/[id]/fonts";

export const generateMetadata = pageTitle("cv");

/** CV templates page: versions, gallery, live preview and checks. `?job=<id>` compares with that offer. */
export default async function CvPage({ searchParams }: PageProps<"/app/profile/cv">) {
  const { t } = await getDict();
  const s = t.profile2.studio;
  const src = getCvSource();
  const back = { href: "/app/profile", label: s.back };
  if (!src.text.trim()) {
    return (
      <>
        <PageHeader title={s.title} lead={s.lead} back={back} />
        <EmptyState icon={<FileText size={22} aria-hidden="true" />} title={s.emptyTitle} hint={s.emptyHint}>
          <Link href="/app/profile/build" className="btn btn-primary">
            <ListChecks size={16} aria-hidden="true" /> {s.build}
          </Link>
          <Link href="/app/profile" className="btn btn-secondary">
            {s.goProfile}
          </Link>
        </EmptyState>
      </>
    );
  }
  const markdown = src.format === "markdown" ? src.text : sectionizeToMarkdown(src.text);
  const fileBase = (getProfile().name || "CV").normalize("NFKD").replace(/[^\w-]+/g, "_").replace(/^_+|_+$/g, "") || "CV";
  const extra = getProfileExtra();
  const paper = paperFor(extra.places.countries);
  const jobParam = Number((await searchParams).job);
  const job = Number.isInteger(jobParam) && jobParam > 0 ? getJob(jobParam) : null;
  // Offers being applied to first, then the newest: enough to pick from without loading every evaluation.
  const offers = db()
    .prepare(
      `SELECT j.id, j.title, j.company, (a.id IS NOT NULL) AS applied FROM jobs j LEFT JOIN applications a ON a.job_id = j.id
       WHERE j.archived = 0 ORDER BY applied DESC, j.created_at DESC, j.id DESC LIMIT 60`,
    )
    .all()
    // node:sqlite rows have a null prototype, which a client component refuses: copy them into plain objects.
    .map((r) => ({ ...r })) as unknown as OfferOption[];
  if (job && !offers.some((o) => o.id === job.id)) offers.unshift({ id: job.id, title: job.title, company: job.company, applied: 0 });
  return (
    <>
      <div className="no-print">
        <PageHeader
          title={s.title}
          lead={s.lead}
          back={back}
          actions={
            <Link href="/app/profile/build" className="btn btn-secondary btn-sm">
              <ListChecks size={14} aria-hidden="true" /> {s.build}
            </Link>
          }
        />
      </div>
      <CvStudio
        markdown={markdown}
        fromUpload={src.format === "text"}
        fileBase={fileBase}
        paper={paper}
        fonts={docFontVars}
        versions={getVersions()}
        country={extra.places.countries.find((c) => c !== "REMOTE") ?? "TN"}
        offers={offers}
        offer={job ? { id: job.id, title: job.title, company: job.company, text: `${job.title}\n${job.tags.join(", ")}\n${job.description}` } : null}
      />
    </>
  );
}
