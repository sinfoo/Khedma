import type { ScanRun } from "../repo/sources";

export interface SourceHealth {
  /** Start of the latest scan that read this source without error, null when none of the runs did. */
  lastOk: string | null;
  /** Failed scans in a row, newest first. */
  streak: number;
}

/**
 * Per saved source id, from past scans (newest first): when it last worked and how many scans failed since.
 * Catalog runs (id 0) are skipped, and so is a run stopped before it started (no error, no time, nothing listed).
 */
export function sourceHealth(runs: ScanRun[]): Record<number, SourceHealth> {
  const out: Record<number, SourceHealth & { done?: boolean }> = {};
  for (const r of runs) {
    for (const d of r.detail) {
      if (!d.id || (!d.error && !d.ms && !d.listed)) continue;
      const h = (out[d.id] ??= { lastOk: null, streak: 0 });
      if (h.done) continue;
      if (d.error) h.streak++;
      else {
        h.lastOk = r.started_at;
        h.done = true;
      }
    }
  }
  return Object.fromEntries(Object.entries(out).map(([id, { lastOk, streak }]) => [id, { lastOk, streak }]));
}
