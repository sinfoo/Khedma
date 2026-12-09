"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { AlertTriangle, CheckCircle2, ChevronRight, FileSearch, Loader2, XCircle } from "lucide-react";
import { useT } from "@/lib/i18n/client";
import { fmt } from "@/lib/i18n/dict";
import { SECTION_LABELS } from "@/lib/cv/sectionize";
import type { AtsReport } from "@/lib/cv/ats-check";
import { cvQuality } from "@/lib/cv/quality";
import { cvHealth } from "@/lib/cv/health";
import { cvConventionIssues } from "@/lib/cv/conventions";
import type { PdfIssue } from "@/lib/cv/pdf-check";
import { countryName } from "@/lib/geo";
import type { Locale } from "@/lib/types";

const h2 = { fontFamily: "var(--font-sans)", letterSpacing: 0 } as const;

/** ATS score with each failing rule opening its fix. `onFix` holds the fixes the page can apply itself; `inBuilder` drops the link to the builder. */
export function AtsScore({ ats, locale, paper, onFix, inBuilder = false }: { ats: AtsReport; locale: Locale; paper: "a4" | "letter"; onFix: Partial<Record<"ats" | "font", () => void>>; inBuilder?: boolean }) {
  const { t } = useT();
  const s = t.profile2.studio.ats;
  const action = (id: string) =>
    (id === "layout" || id === "images") && onFix.ats ? <button type="button" className="btn btn-secondary btn-sm mt-1.5" onClick={onFix.ats}>{s.useAts}</button>
    : id === "fonts" && onFix.font ? <button type="button" className="btn btn-secondary btn-sm mt-1.5" onClick={onFix.font}>{s.useCarlito}</button>
    : (id === "sections" || id === "text") && !inBuilder ? <Link href="/app/profile/build" className="btn btn-secondary btn-sm mt-1.5">{s.openBuilder}</Link>
    : id === "contact" ? <Link href="/app/profile" className="btn btn-secondary btn-sm mt-1.5">{s.editProfile}</Link>
    : null;
  return (
    <section className="card p-4" aria-labelledby="ats-score-h" aria-live="polite">
      <div className="flex items-center justify-between gap-2">
        <h2 id="ats-score-h" className="text-sm font-semibold" style={h2}>{s.title}</h2>
        <span className={`chip ${ats.grade === "A" ? "chip-success" : ats.grade === "B" ? "chip-accent" : ats.grade === "C" ? "chip-saffron" : "chip-danger"} tabular`}>
          {fmt(s.grade, { g: ats.grade })} · {ats.score}/100
        </span>
      </div>
      <p className="hint mt-1">{s.hint}</p>
      <ul className="mt-3 space-y-1 text-xs">
        {ats.items.map((i) =>
          i.ok ? (
            <li key={i.id} className="flex items-start gap-1.5 text-ink-2">
              <CheckCircle2 size={14} aria-hidden="true" className="mt-px shrink-0 text-success" />
              <span><span className="sr-only">{t.common.yes}: </span>{s.items[i.id]} <span className="text-muted tabular">({i.weight})</span></span>
            </li>
          ) : (
            <li key={i.id}>
              <details className="group text-danger">
                <summary className="flex cursor-pointer list-none items-start gap-1.5 pointer-coarse:py-1.5">
                  <XCircle size={14} aria-hidden="true" className="mt-px shrink-0" />
                  <span className="flex-1"><span className="sr-only">{t.common.no}: </span>{s.items[i.id]} <span className="text-muted tabular">({i.weight})</span></span>
                  <ChevronRight size={14} aria-hidden="true" className="shrink-0 transition-transform group-open:rotate-90" />
                </summary>
                <div className="ml-5 mt-1 text-ink-2">
                  <p>{s.fixes[i.id]}</p>
                  {i.id === "sections" && ats.missing.length > 0 && <p className="mt-0.5">{fmt(s.missing, { list: ats.missing.map((k) => SECTION_LABELS[locale][k]).join(", ") })}</p>}
                  {i.detail?.length && i.id !== "sections" ? <p className="mono mt-0.5">{i.detail.join(", ")}</p> : null}
                  {action(i.id)}
                </div>
              </details>
            </li>
          ),
        )}
      </ul>
      <p className="mt-3 text-xs text-muted tabular">{fmt(s.pages, { n: ats.pages })}</p>
      <p className="text-xs text-muted">{paper === "letter" ? s.paperLetter : s.paperA4}</p>
    </section>
  );
}

/** Recruiter-side checks: weak openers, numbers, tense, length, ID numbers, clichés, date formats, country rules. */
export function ContentChecks({ md, country }: { md: string; country: string }) {
  const { t, locale } = useT();
  const c = t.profile2.studio.checks;
  const [all, setAll] = useState(false);
  const rows = useMemo(() => {
    const out: { kind: keyof typeof c.items; line: string; hint: string }[] = cvQuality(md).map((f) => ({
      kind: f.id,
      line: f.line,
      hint:
        f.id === "weakStart" ? fmt(c.try, { better: f.better ?? "" })
        : f.id === "tense" ? c.tense[f.better === "present" ? "present" : "past"]
        : f.id === "buzzword" ? f.better ?? ""
        : c[f.id],
    }));
    if (cvHealth(md).findings.some((f) => f.id === "dateFormats")) out.push({ kind: "dateFormats", line: "", hint: c.dateFormats });
    const where = countryName(country, locale);
    for (const i of cvConventionIssues(md, country)) out.push({ kind: "convention", line: "", hint: fmt(c.convention[i], { country: where }) });
    return out;
  }, [md, country, locale, c]);
  const shown = all ? rows : rows.slice(0, 8);
  return (
    <section className="card p-4" aria-labelledby="checks-h">
      <h2 id="checks-h" className="text-sm font-semibold" style={h2}>{c.title}</h2>
      <p className="hint mt-1">{c.lead}</p>
      {rows.length === 0 ? (
        <p className="mt-3 flex items-center gap-1.5 text-xs text-success" role="status"><CheckCircle2 size={14} aria-hidden="true" /> {c.none}</p>
      ) : (
        <ul className="mt-3 space-y-2">
          {shown.map((r, i) => (
            <li key={`${r.kind}-${i}`} className="text-sm">
              <span className={`chip ${r.kind === "idNumber" || r.kind === "convention" ? "chip-danger" : "chip-saffron"}`}>{c.items[r.kind]}</span>
              {r.line && <span className="mono ml-2 text-xs text-ink" title={r.line}>“{r.line.length > 90 ? `${r.line.slice(0, 90)}…` : r.line}”</span>}
              <span className="mt-0.5 block text-xs text-muted">{r.hint}</span>
            </li>
          ))}
        </ul>
      )}
      {rows.length > 8 && !all && (
        <button type="button" className="btn btn-ghost btn-sm mt-1" onClick={() => setAll(true)}>{fmt(c.more, { n: rows.length - 8 })}</button>
      )}
    </section>
  );
}

type PdfResult = { pages: number; issues: PdfIssue[]; missing: string[] };

/** The student picks the PDF they saved; the server reads its text layer back and compares it with the CV. */
export function PdfReadBack({ md }: { md: string }) {
  const { t } = useT();
  const p = t.profile2.studio.pdf;
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<PdfResult | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const text = (i: PdfIssue) =>
    i.kind === "empty-page" ? fmt(p.issues["empty-page"], { n: i.page })
    : i.kind === "garbled" ? fmt(p.issues.garbled, { n: i.count })
    : i.kind === "placeholder" ? fmt(p.issues.placeholder, { t: i.text })
    : i.kind === "missing" ? p.issues.missing[i.what]
    : fmt(p.issues.tooLong, { n: i.pages, max: i.max });
  const check = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    setErr(null);
    setRes(null);
    try {
      const body = new FormData();
      body.set("file", file);
      body.set("md", md);
      const r = (await (await fetch("/app/profile/cv/pdf-check", { method: "POST", body })).json()) as ({ ok: true } & PdfResult) | { ok: false; error: keyof typeof p.errors };
      if (r.ok) setRes(r);
      else setErr(p.errors[r.error] ?? p.errors.network);
    } catch {
      setErr(p.errors.network);
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="card p-4" aria-labelledby="pdf-h" aria-busy={busy}>
      <h2 id="pdf-h" className="text-sm font-semibold" style={h2}>{p.title}</h2>
      <p className="hint mt-1">{p.lead}</p>
      <label className="btn btn-secondary btn-sm mt-2 cursor-pointer has-focus-visible:outline-2 has-focus-visible:outline-[var(--ring)]">
        {busy ? <Loader2 size={14} className="animate-spin" aria-hidden="true" /> : <FileSearch size={14} aria-hidden="true" />} {busy ? p.checking : p.pick}
        <input type="file" accept="application/pdf,.pdf" className="sr-only" disabled={busy} onChange={(e) => { void check(e.target.files?.[0]); e.target.value = ""; }} />
      </label>
      <div role="status" className="mt-2 text-xs">
        {err && <p className="text-danger">{err}</p>}
        {res && res.issues.length === 0 && res.missing.length === 0 && <p className="flex items-start gap-1.5 text-success"><CheckCircle2 size={14} className="mt-px shrink-0" aria-hidden="true" /> {fmt(p.ok, { n: res.pages })}</p>}
        {res && (res.issues.length > 0 || res.missing.length > 0) && (
          <ul className="space-y-1 text-ink-2">
            {res.issues.map((i, k) => <li key={k} className="flex items-start gap-1.5"><AlertTriangle size={14} className="mt-px shrink-0 text-saffron" aria-hidden="true" /> {text(i)}</li>)}
            {res.missing.length > 0 && (
              <li>
                <p className="flex items-start gap-1.5"><AlertTriangle size={14} className="mt-px shrink-0 text-saffron" aria-hidden="true" /> {fmt(p.lost, { n: res.missing.length })}</p>
                <ul className="ml-5 mt-0.5 list-disc pl-3 mono">{res.missing.map((l) => <li key={l}>{l}</li>)}</ul>
              </li>
            )}
          </ul>
        )}
      </div>
    </section>
  );
}
