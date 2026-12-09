import type { Metadata } from "next";
import { getDict } from "@/lib/i18n/server";
import { getProfile, kvGet } from "@/lib/db";
import { getProfileExtra } from "@/lib/cv/profile-extra";
import { getCvSource, sectionizeToMarkdown } from "@/lib/cv/source";
import { conventionFor, normalizeBuilder, type BuilderState } from "@/lib/cv/builder";
import { getVersions } from "@/lib/cv/versions-store";
import { aiStatus } from "@/app/actions/profile";
import { PageHeader } from "@/components/kit";
import { CvBuilder } from "@/components/profile/cv-builder";
import { docFontVars } from "@/app/print/[id]/fonts";
import { paperFor } from "@/lib/cv/export";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getDict()).t.profile2.builder.title };
}

/** "Build my CV": ten steps of questions that end in the profile CV (or a new CV version). */
export default async function BuildPage() {
  const { t } = await getDict();
  const b = t.profile2.builder;
  const saved = kvGet<unknown>("cv:builder", null);
  const p = getProfile();
  const x = getProfileExtra();
  const country = x.places.countries.find((c) => c !== "REMOTE") ?? "TN";
  const mainStyle = getVersions()[0].style;
  // First visit: start from what the profile already knows, so only the missing answers are asked.
  const initial: BuilderState = saved
    ? normalizeBuilder(saved)
    : normalizeBuilder({
        goal: { kind: p.target_types.includes("pfe") ? "pfe" : p.target_types[0] ?? "", field: "", country, lang: conventionFor(country).lang },
        identity: { name: p.name, title: p.headline, email: p.email, phone: x.phone, city: x.city, ...x.links },
        skills: p.skills,
        langs: x.langs,
        template: mainStyle.template,
      });
  const src = getCvSource();
  const profileMd = !src.text.trim() ? "" : src.format === "markdown" ? src.text : sectionizeToMarkdown(src.text);
  return (
    <>
      <PageHeader title={b.title} lead={b.lead} back={{ href: "/app/profile", label: b.back }} />
      <CvBuilder initial={initial} saved={mainStyle} profileMd={profileMd} ai={(await aiStatus()).online} fonts={docFontVars} paper={paperFor(x.places.countries)} />
    </>
  );
}
