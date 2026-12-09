"use server";

import { revalidatePath } from "next/cache";
import { deleteVersion, saveVersion } from "@/lib/cv/versions-store";
import type { CvVersion } from "@/lib/cv/versions";

/** Create or replace a CV version (validated in normalizeVersion). The main one also sets the shared document style. */
export async function saveCvVersion(v: unknown): Promise<{ ok: true; version: CvVersion } | { ok: false; error: "full" }> {
  const saved = saveVersion(v);
  if (!saved) return { ok: false, error: "full" };
  // The main style is the look of every sent CV and letter: the pipeline previews follow it.
  if (saved.id === "main") revalidatePath("/app", "layout");
  return { ok: true, version: saved };
}

export async function removeCvVersion(id: string): Promise<{ ok: true }> {
  deleteVersion(String(id));
  return { ok: true };
}
