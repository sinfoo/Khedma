"use server";
// Offers list and offer page: feedback marks, notes, reports and the scan words they feed.
import { revalidatePath } from "next/cache";
import { getJob, setOfferFeedback, setOfferNote, updateJob } from "@/lib/db";
import { getSearchPrefs, setSearchPrefs } from "@/lib/search/store";
import { JOB_TYPES, type JobType } from "@/lib/types";

/** Trust boundary for id lists coming from the client. */
const cleanIds = (ids: unknown): number[] =>
  Array.isArray(ids) ? [...new Set(ids.map(Number).filter((n) => Number.isInteger(n) && n > 0))].slice(0, 500) : [];
const refresh = () => revalidatePath("/app/jobs", "layout");

/** "More like this" (1), "Less like this" (-1), or clear the mark (null). */
export async function markOffers(ids: number[], vote: 1 | -1 | null): Promise<void> {
  setOfferFeedback(cleanIds(ids), vote === 1 || vote === -1 ? vote : null, vote === null ? "" : vote > 0 ? "more" : "less");
  refresh();
}

/** Offers hidden (archived) from the list by hand: a weak "less like this". */
export async function noteHidden(ids: number[]): Promise<void> {
  setOfferFeedback(cleanIds(ids), -0.5, "hide");
}

export async function saveOfferNote(id: number, note: string): Promise<void> {
  if (!getJob(Number(id))) return;
  setOfferNote(Number(id), String(note ?? ""));
}

export type ReportReason = "scam" | "closed" | "type";

/**
 * Report a bad offer. Every report is a "less like this"; a scam also blocks the employer in future scans, a closed
 * offer is archived, and a wrong type is corrected.
 */
export async function reportOffer(id: number, reason: ReportReason, type?: JobType): Promise<void> {
  const job = getJob(Number(id));
  if (!job || !["scam", "closed", "type"].includes(reason)) return;
  if (reason === "type") {
    if (type && JOB_TYPES.includes(type)) updateJob(job.id, { type });
  } else {
    setOfferFeedback([job.id], -1, reason);
    updateJob(job.id, { archived: true });
    if (reason === "scam" && job.company.trim()) {
      const p = getSearchPrefs();
      setSearchPrefs({ companyBlacklist: [...new Set([...p.companyBlacklist, job.company.trim().slice(0, 60)])] });
    }
  }
  refresh();
}

/** Add a suggested word to the title words every scan leaves out. */
export async function excludeTitleWord(word: string): Promise<void> {
  const w = String(word ?? "").trim().toLowerCase().slice(0, 40);
  if (!w) return;
  const p = getSearchPrefs();
  setSearchPrefs({ titleBlacklist: [...new Set([...p.titleBlacklist, `word:${w}`])] });
  refresh();
}

export async function loadSynonyms(): Promise<string[]> {
  return getSearchPrefs().synonyms;
}

/** The user's synonym lines ("data analyst = analyste de données"), used to widen every scan's keywords. */
export async function saveSynonyms(text: string): Promise<string[]> {
  const lines = String(text ?? "").split(/\n+/);
  return setSearchPrefs({ synonyms: lines }).synonyms;
}
