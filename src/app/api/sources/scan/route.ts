import { allowAttempt, tenant, userState } from "@/lib/accounts";
import { HOSTED } from "@/lib/hosted";
import { revalidatePath } from "next/cache";
import { autoScanDue, runScan, scanBusy, type ScanEvent } from "@/lib/repo/sources";
import { isSameOrigin } from "@/lib/sources/http";
import { JOB_TYPES, type JobType } from "@/lib/types";

/**
 * The running scan's events, kept so a page that comes back (navigation, reload) can reattach with GET.
 * Kept per user (userState) so dev reloads of this module keep it. One scan at a time per user, so one log.
 */
interface Live {
  lines: string[];
  subs: Set<(line: string | null) => void>;
  stop: AbortController;
  startedAt: number;
  finishedAt?: number;
}
// `last`: the log of the scan that ended last (one log, replaced each time), for the page that started
// it and comes back after it ended.
const mem = () => userState<{ live: Live | null; last: Live }>("scan-log");
/** Upper bound for one scan request on a host that stops functions (seconds). */
export const maxDuration = 300;
/** Online, stop the scan a little before the host does, so it ends cleanly and the unreached sources can be retried. */
const HOSTED_BUDGET_MS = 280_000;
/** Online, scans per account per day: each one holds a server function for minutes. */
const HOSTED_SCANS_PER_DAY = 30;
const NDJSON = { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store" };
/** The scan's clock travels with the stream, so a page that attaches late shows the real elapsed time. */
const stream = (live: Live) =>
  new Response(follow(live), { headers: { ...NDJSON, "x-scan-started": String(live.startedAt), ...(live.finishedAt && { "x-scan-finished": String(live.finishedAt) }) } });
const enc = new TextEncoder();

/**
 * POST { keywords?, countries?, remote?, types?, negatives?, includeSenior?, ids?, keys? (retry these runs), trigger? }
 * Streams NDJSON events: plan, source running/done/error, job (each kept offer), liveness, sweep, done.
 * 409 when a scan is already running; 204 when an auto scan is not due yet.
 * Leaving the page does not stop the scan: only DELETE does.
 */
export async function POST(req: Request) {
  if (!isSameOrigin(req)) return Response.json({ error: "Cross-origin request refused" }, { status: 403 });
  let body: Record<string, unknown> = {};
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    // empty body = search with the profile's places and keywords
  }
  const strs = (v: unknown, n: number, max: number) => (Array.isArray(v) ? v : []).map((x) => String(x ?? "").trim().slice(0, max)).filter(Boolean).slice(0, n);
  const ids = Array.isArray(body.ids) ? body.ids.map(Number).filter((n) => Number.isInteger(n) && n > 0).slice(0, 200) : undefined;
  const trigger = body.trigger === "auto" ? "auto" : "manual";
  const keywords = strs(body.keywords, 6, 60);
  const countries = strs(body.countries, 12, 8).map((c) => c.toUpperCase()).filter((c) => /^[A-Z]{2}$|^REMOTE$/.test(c));
  const remote = body.remote === "only" || body.remote === "no" || body.remote === "yes" ? body.remote : undefined;
  const types = strs(body.types, 5, 12).filter((t): t is JobType => (JOB_TYPES as string[]).includes(t));
  const negatives = strs(body.negatives, 12, 40);
  const includeSenior = body.includeSenior === true;
  const keys = strs(body.keys, 60, 300);
  if (trigger === "auto" && !autoScanDue()) return new Response(null, { status: 204 });
  const m = mem();
  if (scanBusy() || m.live) return Response.json({ error: "A scan is already running" }, { status: 409 });
  if (HOSTED && !allowAttempt(`user:${tenant()}`, "scan", HOSTED_SCANS_PER_DAY, 86_400_000)) return Response.json({ error: "Daily scan limit reached, try again tomorrow" }, { status: 429 });

  const live: Live = { lines: [], subs: new Set(), stop: new AbortController(), startedAt: Date.now() };
  m.live = live;
  const budget = HOSTED ? setTimeout(() => live.stop.abort(), HOSTED_BUDGET_MS) : undefined;
  const send = (e: ScanEvent | { type: "error"; error: string }) => {
    const line = `${JSON.stringify(e)}\n`;
    live.lines.push(line);
    for (const s of live.subs) s(line);
  };
  void (async () => {
    try {
      const run = await runScan({
        ids,
        trigger,
        onEvent: send,
        keywords: keywords.length ? keywords : undefined,
        countries: countries.length ? countries : undefined,
        remote,
        types: types.length ? types : undefined,
        negatives: negatives.length ? negatives : undefined,
        includeSenior,
        keys: keys.length ? keys : undefined,
        signal: live.stop.signal,
      });
      if (!run) send({ type: "error", error: "A scan is already running" });
      else revalidatePath("/app", "layout");
    } catch (e) {
      console.error("scan failed:", e); // the page only shows a short reason; the host's logs keep the real one
      send({ type: "error", error: (e as Error).message });
    } finally {
      clearTimeout(budget);
      live.finishedAt = Date.now();
      m.last = live;
      m.live = null;
      for (const s of live.subs) s(null);
    }
  })();
  return stream(live);
}

/**
 * Reattach to the running scan: every event so far, then the rest live. 204 when no scan is running.
 * `?status=1` only says whether one is running (the topbar's radar spins during a background scan).
 * `?since=<ms>`: when none is running, replay the last scan if it started at or after that time (the page that
 * started a scan, left, and came back after it ended).
 */
export function GET(req: Request) {
  const live = mem().live;
  const q = new URL(req.url).searchParams;
  if (q.has("status")) return Response.json({ running: !!live }, { headers: { "cache-control": "no-store" } });
  if (live) return stream(live);
  const last = mem().last;
  const since = Number(q.get("since"));
  return last && q.has("since") && Number.isFinite(since) && last.startedAt >= since ? stream(last) : new Response(null, { status: 204 });
}

/** Stop the running scan (the Stop button). It still records what it found so far. */
export function DELETE(req: Request) {
  if (!isSameOrigin(req)) return Response.json({ error: "Cross-origin request refused" }, { status: 403 });
  mem().live?.stop.abort();
  return new Response(null, { status: 204 });
}

/** A stream of the log from the start, closed when the scan ends; a reader going away only unsubscribes. */
function follow(live: Live): ReadableStream<Uint8Array> {
  let sub: ((line: string | null) => void) | null = null;
  return new ReadableStream<Uint8Array>({
    start(controller) {
      sub = (line) => {
        try {
          if (line === null) controller.close();
          else controller.enqueue(enc.encode(line));
        } catch {
          // reader gone
        }
      };
      for (const l of live.lines) controller.enqueue(enc.encode(l));
      if (live.finishedAt) controller.close();
      else live.subs.add(sub);
    },
    cancel() {
      if (sub) live.subs.delete(sub);
    },
  });
}
