"use server";

import { revalidatePath } from "next/cache";
import { getDict } from "@/lib/i18n/server";
import { fmt } from "@/lib/i18n/dict";
import { addReminder, listReminders } from "@/lib/repo/insights";
import { deadlineInfo, todayYmd } from "@/lib/bourses/deadline";
import { cleanPrep, reminderDates } from "@/lib/bourses/prep";
import { dismissCallAlerts, findBourse, getTracking, setPrep, track } from "@/lib/bourses/store";

type Res<T extends object = object> = ({ ok: true } & T) | { ok: false; error: string };

async function err(): Promise<{ ok: false; error: string }> {
  return { ok: false, error: (await getDict()).t.bourses2.track.failed };
}

/**
 * Reminders 30, 14 and 3 days before the next deadline, on Today, in the calendar and in the ICS file.
 * Asking twice adds nothing; dates already past are skipped. Following the scholarship starts on its own.
 */
export async function remindBourse(id: string): Promise<Res<{ added: number; date: string | null; approximate: boolean }>> {
  const today = todayYmd();
  const b = typeof id === "string" && id.length <= 120 ? findBourse(id, today) : null;
  if (!b) return err();
  const dl = deadlineInfo(b, today);
  if (!dl.date || dl.status === "closed") return { ok: true, added: 0, date: null, approximate: false };
  const { t } = await getDict();
  const have = new Set(listReminders().map((r) => `${r.title}|${r.due_at}`));
  let added = 0;
  for (const r of reminderDates(dl.date, today)) {
    const title = fmt(t.bourses2.more.remindTitle, { n: r.days, name: b.name });
    if (have.has(`${title}|${r.date}`)) continue;
    addReminder({ title, due_at: r.date });
    added++;
  }
  if (!getTracking(id)) track(id);
  revalidatePath("/app", "layout");
  return { ok: true, added, date: dl.date, approximate: dl.approximate };
}

/** Referees and language tests of one scholarship file. */
export async function saveBoursePrep(id: string, raw: unknown): Promise<Res> {
  if (typeof id !== "string" || id.length > 120 || (!findBourse(id) && !getTracking(id))) return err();
  setPrep(id, cleanPrep(raw));
  if (!getTracking(id)) track(id);
  revalidatePath(`/app/bourses/${encodeURIComponent(id)}`);
  return { ok: true };
}

export async function dismissNewCalls(): Promise<void> {
  dismissCallAlerts();
  revalidatePath("/app/bourses");
}
