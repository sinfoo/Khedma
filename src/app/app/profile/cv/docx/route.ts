import { getJob, getProfile } from "@/lib/db";
import { getCvSource, sectionizeToMarkdown } from "@/lib/cv/source";
import { markdownToDocx } from "@/lib/cv/docx";
import { normalizeForAts, paperFor } from "@/lib/cv/export";
import { getProfileExtra } from "@/lib/cv/profile-extra";
import { getVersions } from "@/lib/cv/versions-store";
import { versionMarkdown } from "@/lib/cv/versions";
import { detectLanguage } from "@/lib/ai/heuristic";
import { getLocale } from "@/lib/i18n/server";

/**
 * One CV version as .docx, as the studio shows it: its text, section order and titles, template font and accent,
 * and with ?job=<id> the offer's matching bullets first. ?v=<version id>&paper=a4|letter
 */
export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  const v = getVersions().find((x) => x.id === sp.get("v")) ?? getVersions()[0];
  const src = getCvSource();
  const profileMd = src.format === "markdown" ? src.text : sectionizeToMarkdown(src.text);
  const jobId = Number(sp.get("job"));
  const job = Number.isInteger(jobId) && jobId > 0 ? getJob(jobId) : null;
  const md = normalizeForAts(versionMarkdown(v, profileMd, await getLocale(), job ? `${job.title}\n${job.tags.join(", ")}\n${job.description}` : ""));
  if (!md.trim()) return Response.json({ ok: false, error: "No CV yet." }, { status: 404 });
  const p = sp.get("paper");
  const paper = p === "a4" || p === "letter" ? p : paperFor(getProfileExtra().places.countries);
  const accent = v.style.template === "ats" || v.style.template === "harvard" ? "#111111" : v.style.accent;
  const bytes = markdownToDocx(md, { title: "CV", author: getProfile().name, accent, font: v.style.font, size: v.style.size, lang: detectLanguage(md), paper });
  const base = `${getProfile().name || "CV"}${v.id === "main" ? "" : `_${v.name}`}`.normalize("NFKD").replace(/[^\w-]+/g, "_").replace(/^_+|_+$/g, "") || "CV";
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "Content-Disposition": `attachment; filename="CV_${base}.docx"`,
      "Cache-Control": "no-store",
    },
  });
}
