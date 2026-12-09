"use server";

import { revalidatePath } from "next/cache";
import { CERT_KINDS, type CertKind } from "@/lib/learn/model";
import { PROGRESS_STATES, setMyCourse, type ProgressState } from "@/lib/learn/store";

/** Mark a course started or done, or clear it (null). The course is kept by URL with its title, so it outlives catalog refreshes. */
export async function setCourseProgress(c: { url: string; title: string; provider: string; cert: string }, status: string | null): Promise<{ ok: boolean }> {
  const url = String(c?.url ?? "").slice(0, 600);
  const title = String(c?.title ?? "").trim().slice(0, 200);
  if (!/^https?:\/\//i.test(url) || !title) return { ok: false };
  if (status !== null && !(PROGRESS_STATES as readonly string[]).includes(status)) return { ok: false };
  const cert: CertKind = (CERT_KINDS as readonly string[]).includes(c.cert) ? (c.cert as CertKind) : "none";
  setMyCourse({ url, title, provider: String(c.provider ?? "").slice(0, 120), cert }, status as ProgressState | null);
  revalidatePath("/app/learn");
  return { ok: true };
}
