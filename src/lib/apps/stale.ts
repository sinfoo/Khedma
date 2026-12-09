// Which applications the automatic archive would take now (see archive.ts). Server only.
import { kvGet, kvSet, lastEventAt, listApplications } from "../db";
import { allInterviewStarts, localDate, openReminders } from "../repo/apps";
import { staleIds } from "./archive";

const KEPT_KEY = "apps:archive:kept";
const kept = () => kvGet<Record<string, string>>(KEPT_KEY, {});

/** The student undid the archive: these count as touched now, and wait another full period. */
export function markKept(ids: number[], at = new Date().toISOString()): void {
  const k = kept();
  for (const id of ids) k[id] = at;
  kvSet(KEPT_KEY, k);
}

export function staleApplications(now = new Date()): number[] {
  const today = localDate(now);
  const busy = new Set<number>();
  for (const i of allInterviewStarts()) if (i.starts_at.slice(0, 10) >= today) busy.add(i.application_id);
  for (const r of openReminders()) if (r.application_id && r.due_at.slice(0, 10) >= today) busy.add(r.application_id);
  const ev = lastEventAt();
  const k = kept();
  return staleIds(
    listApplications().map((a) => ({ id: a.id, status: a.status, applied_at: a.applied_at, lastEvent: ev.get(a.id) ?? null, keptAt: k[a.id] ?? null, busy: busy.has(a.id) })),
    now,
  );
}
