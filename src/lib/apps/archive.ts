// Applications sent long ago with no reply and nothing planned are archived ("discarded") so the board shows
// what is alive. Pure and client-safe.
import type { AppState } from "../types";
import { parseTs } from "./cadence";

export const ARCHIVE_DAYS = 60;

export interface StaleInput {
  id: number;
  status: AppState;
  applied_at: string | null;
  /** Latest event of any kind (note, follow-up, message). */
  lastEvent: string | null;
  /** When the student last undid an automatic archive of it: counts as activity. */
  keptAt: string | null;
  /** An interview or reminder still ahead: someone is waiting on it. */
  busy: boolean;
}

/** Sent, never answered, untouched for `days` and nothing ahead. */
export function staleIds(apps: StaleInput[], now: Date, days = ARCHIVE_DAYS): number[] {
  const cutoff = now.getTime() - days * 86_400_000;
  return apps
    .filter((a) => {
      if (a.status !== "applied" || a.busy) return false;
      const sent = parseTs(a.applied_at);
      if (!sent) return false;
      const last = Math.max(sent.getTime(), parseTs(a.lastEvent)?.getTime() ?? 0, parseTs(a.keptAt)?.getTime() ?? 0);
      return last < cutoff;
    })
    .map((a) => a.id);
}
