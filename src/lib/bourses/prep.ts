// Preparing one scholarship file: deadline reminders, referees asked for letters, language tests to pass.
// Pure and client-safe; the store is in prep-store.ts.
import { daysBetween } from "./deadline";

/** Reminders before a deadline, in days. */
export const REMIND_DAYS = [30, 14, 3] as const;

/** The reminder dates still ahead (or today) for a deadline "YYYY-MM-DD", earliest first. */
export function reminderDates(deadline: string, today: string): { days: number; date: string }[] {
  return REMIND_DAYS.map((days) => {
    const d = new Date(`${deadline}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() - days);
    return { days, date: d.toISOString().slice(0, 10) };
  }).filter((r) => daysBetween(today, r.date) >= 0);
}

export interface Referee {
  name: string;
  /** Date the letter was asked for, YYYY-MM-DD, or "". */
  asked: string;
  received: boolean;
}
export interface LangTest {
  test: string;
  /** Score the programme asks for, and the student's current or expected one, as written ("6.5", "B2"). */
  required: string;
  current: string;
  /** Planned exam date, YYYY-MM-DD, or "". */
  date: string;
}
export interface BoursePrep {
  referees: Referee[];
  tests: LangTest[];
}

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const ymd = (v: unknown) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : "");

/** Untrusted input to a stored record: at most 10 rows each, rows without a name or test dropped. */
export function cleanPrep(raw: unknown): BoursePrep {
  const r = (raw ?? {}) as { referees?: unknown; tests?: unknown };
  const list = (v: unknown) => (Array.isArray(v) ? v.slice(0, 10) : []) as Record<string, unknown>[];
  return {
    referees: list(r.referees)
      .map((x) => ({ name: str(x?.name, 120), asked: ymd(x?.asked), received: x?.received === true }))
      .filter((x) => x.name),
    tests: list(r.tests)
      .map((x) => ({ test: str(x?.test, 40), required: str(x?.required, 20), current: str(x?.current, 20), date: ymd(x?.date) }))
      .filter((x) => x.test),
  };
}

/** A score is met when both read as numbers (IELTS 6.5, TOEFL 90) or as CEFR levels (B2 ≥ B1) and current ≥ required. */
export function scoreMet(required: string, current: string): boolean | null {
  const cefr = ["A1", "A2", "B1", "B2", "C1", "C2"];
  const a = required.toUpperCase().replace(",", ".").trim();
  const b = current.toUpperCase().replace(",", ".").trim();
  if (!a || !b) return null;
  if (cefr.includes(a) && cefr.includes(b)) return cefr.indexOf(b) >= cefr.indexOf(a);
  const x = Number(a);
  const y = Number(b);
  return Number.isFinite(x) && Number.isFinite(y) ? y >= x : null;
}
