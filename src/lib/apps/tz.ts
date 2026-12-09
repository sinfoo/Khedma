// Interview times given in the interviewer's time zone, stored as the student's local wall time (what the
// calendar, the ICS file and every date on the board already use). Pure and client-safe.

/** Zones offered next to "my time": the student's region and the usual hiring countries. */
export const INTERVIEW_ZONES = [
  "Africa/Tunis",
  "Africa/Algiers",
  "Africa/Casablanca",
  "Europe/Paris",
  "Europe/London",
  "Europe/Berlin",
  "Europe/Istanbul",
  "Asia/Dubai",
  "Asia/Riyadh",
  "Asia/Qatar",
  "America/Montreal",
  "America/New_York",
  "America/Los_Angeles",
  "Asia/Tokyo",
  "Asia/Shanghai",
] as const;

const pad = (n: number) => String(n).padStart(2, "0");

/** The wall clock of instant `ms` in `tz`, as "YYYY-MM-DDTHH:mm". */
export function wallIn(ms: number, tz: string): string {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(new Date(ms))
      .map((x) => [x.type, x.value]),
  );
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

const asUtc = (wall: string) => Date.parse(`${wall}:00Z`);

/** The instant at which the clocks of `tz` show `wall` ("YYYY-MM-DDTHH:mm"). */
export function instantOf(wall: string, tz: string): number {
  const guess = asUtc(wall);
  // Offset at the guess, then again at the corrected instant: right on both sides of a DST change.
  const first = guess - (asUtc(wallIn(guess, tz)) - guess);
  return guess - (asUtc(wallIn(first, tz)) - first);
}

/** "14:00 in Paris" as the same moment on another clock (the browser's own zone when `to` is left out). */
export function convertWall(wall: string, from: string, to?: string): string {
  const ms = instantOf(wall, from);
  if (to) return wallIn(ms, to);
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
