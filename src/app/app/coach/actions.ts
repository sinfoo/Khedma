"use server";

import { revalidatePath } from "next/cache";
import { getApplication, getJob } from "@/lib/db";
import { getDict } from "@/lib/i18n/server";
import { fmt } from "@/lib/i18n/dict";
import { addReminder } from "@/lib/repo/insights";

/** A mock interview at a local date and time ("YYYY-MM-DDTHH:MM"), as a reminder on Today, the calendar and the ICS feed. */
export async function scheduleMock(when: string, applicationId: number | null): Promise<{ ok: boolean }> {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(String(when))) return { ok: false };
  const { t } = await getDict();
  const m = t.coach2.more.mock;
  const app = applicationId ? getApplication(Number(applicationId)) : null;
  const job = app && getJob(app.job_id);
  addReminder({
    title: job ? fmt(m.reminder, { title: `${job.title} · ${job.company}` }) : m.reminderGeneral,
    due_at: when,
    application_id: app?.id ?? null,
  });
  revalidatePath("/app", "layout");
  return { ok: true };
}
