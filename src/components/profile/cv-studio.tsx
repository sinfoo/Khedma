"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, Download, FileText, GripVertical, PencilLine, Plus, Printer, RotateCcw, Trash2 } from "lucide-react";
import { useT } from "@/lib/i18n/client";
import { fmt } from "@/lib/i18n/dict";
import { useToast } from "@/components/kit/toast";
import { DocFit } from "@/app/print/[id]/doc-fit";
import { saveCvVersion, removeCvVersion } from "@/app/app/profile/cv/actions";
import { atsVerify } from "@/lib/cv/ats-check";
import { atsPlainText, keywordCoverage, type Paper } from "@/lib/cv/export";
import { DOC_ACCENTS, DOC_FONTS, DOC_TEMPLATES, LEGACY_TEMPLATE, MARGIN_MM, TEMPLATE_INFO, TEMPLATE_TAGS, docFontFamily, fitSteps, type DocStyle, type DocTemplate, type TemplateTag } from "@/lib/cv/doc-style";
import { EMPTY_LAYOUT, layoutSections, type CvLayout } from "@/lib/cv/arrange";
import { MAIN_ID, versionMarkdown, type CvVersion } from "@/lib/cv/versions";
import { FactGate, useFacts } from "@/components/writing-lint";
import { useAutosave, SaveIndicator } from "./autosave";
import { MarkdownEditor } from "./cv-panels";
import { AtsScore, ContentChecks, PdfReadBack } from "./cv-checks";
import { CvSheet, Zoom } from "./cv-sheet";

export interface OfferOption {
  id: number;
  title: string;
  company: string;
  applied: number;
}

/** Templates that print headings in black: the accent only colours links there. */
const BLACK = new Set<DocTemplate>(["ats", "harvard", "engineering", "persian"]);

function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const hash = (s: string) => {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return h;
};

export function CvStudio({
  markdown,
  fromUpload,
  fileBase,
  paper = "a4",
  fonts,
  versions: initial,
  country,
  offers,
  offer,
}: {
  markdown: string;
  fromUpload: boolean;
  fileBase: string;
  paper?: Paper;
  fonts: string;
  versions: CvVersion[];
  country: string;
  offers: OfferOption[];
  offer: { id: number; title: string; company: string; text: string } | null;
}) {
  const { t, locale } = useT();
  const s = t.profile2.studio;
  const toast = useToast();
  const router = useRouter();
  const [list, setList] = useState(initial);
  const [activeId, setActiveId] = useState(MAIN_ID);
  const [editing, setEditing] = useState(false);
  const [tailor, setTailor] = useState(false);
  const [filter, setFilter] = useState<TemplateTag | "all">("all");
  const [tab, setTab] = useState<"design" | "preview" | "checks">("preview");
  const [fit, setFit] = useState<{ applied: number; pages: number } | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const v = list.find((x) => x.id === activeId) ?? list[0];

  const save = useCallback((x: CvVersion) => saveCvVersion(x), []);
  const auto = useAutosave(save, 500);

  // The last version opened, and the studio's first design choices (kept in this browser), carry over.
  useEffect(() => {
    try {
      const id = localStorage.getItem("khedma:cv-version");
      // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage is only readable after hydration
      if (id && initial.some((x) => x.id === id)) setActiveId(id);
      const legacy = localStorage.getItem("khedma:cv-studio");
      if (!legacy) return;
      localStorage.removeItem("khedma:cv-studio");
      const o = JSON.parse(legacy) as { tpl?: string; labels?: string };
      const tpl = LEGACY_TEMPLATE[o.tpl ?? ""] ?? (DOC_TEMPLATES as readonly string[]).find((k) => k === o.tpl);
      const main = initial[0];
      if (initial.length === 1 && main.style.template === "classic" && tpl && tpl !== "classic") {
        const next = { ...main, style: { ...main.style, template: tpl as DocTemplate }, labels: o.labels === "fr" || o.labels === "en" ? o.labels : main.labels };
        setList([next]);
        void saveCvVersion(next);
      }
    } catch {
      // storage blocked or malformed: keep the stored versions
    }
  }, [initial]);

  const update = (patch: Partial<CvVersion>) => {
    const next = { ...v, ...patch };
    setList((l) => l.map((x) => (x.id === next.id ? next : x)));
    auto.schedule(next);
  };
  const style = (patch: Partial<DocStyle>) => update({ style: { ...v.style, ...patch } });
  const layout = (patch: Partial<CvLayout>) => update({ layout: { ...v.layout, ...patch } });

  const open = async (id: string) => {
    await auto.flush();
    setActiveId(id);
    setEditing(false);
    try {
      localStorage.setItem("khedma:cv-version", id);
    } catch {
      // storage blocked
    }
  };
  const create = async (from: Partial<CvVersion>) => {
    await auto.flush();
    const next: CvVersion = { ...v, id: `v${Date.now().toString(36)}`, name: fmt(s.versions.newName, { name: v.name }), ...from };
    const r = await saveCvVersion(next);
    if (!r.ok) return toast.error(s.versions.full);
    setList((l) => [...l, r.version]);
    await open(r.version.id);
    toast.success(s.versions.saved);
  };
  const remove = async () => {
    if (v.id === MAIN_ID || !confirm(fmt(s.versions.removeConfirm, { name: v.name }))) return;
    await removeCvVersion(v.id);
    setList((l) => l.filter((x) => x.id !== v.id));
    await open(MAIN_ID);
  };

  const base = v.md.trim() ? v.md : markdown;
  const md = useMemo(() => versionMarkdown(v, markdown, locale, tailor && offer ? offer.text : ""), [v, markdown, locale, tailor, offer]);
  const ats = atsVerify(md, { columns: 1, fonts: [docFontFamily(v.style)] });
  const coverage = offer ? keywordCoverage(offer.text, md) : null;
  const facts = useFacts(markdown, v.md.trim() ? md : "");
  const sections = layoutSections(base, v.layout);
  const steps = useMemo(() => (v.style.fit ? fitSteps(v.style) : []), [v.style]);
  const onFit = useCallback((applied: number, pages: number) => setFit({ applied, pages }), []);
  const fitNote = (() => {
    if (!fit) return null;
    if (fit.pages > 1) return fmt(s.fitLong, { n: fit.pages });
    if (!fit.applied) return s.fitOk;
    const used = fitSteps(v.style).slice(0, fit.applied);
    const size = [...used].reverse().find((x) => x["--doc-fs"])?.["--doc-fs"];
    const parts = [used.some((x) => x["--doc-lh"]) && s.fitSteps.lines, used.some((x) => x["--doc-mx"]) && s.fitSteps.margins, size && fmt(s.fitSteps.size, { n: parseFloat(size) })].filter(Boolean);
    return fmt(s.fitted, { list: parts.join(", ") });
  })();
  const moveTo = (id: string, to: number) => {
    const ids = sections.map((x) => x.id).filter((x) => x !== id);
    ids.splice(Math.max(0, Math.min(ids.length, to)), 0, id);
    layout({ order: ids });
  };
  const docxHref = `/app/profile/cv/docx?v=${encodeURIComponent(v.id)}&paper=${paper}${tailor && offer ? `&job=${offer.id}` : ""}`;
  const pane = (k: typeof tab) => (tab === k ? "" : "max-xl:hidden");

  return (
    <div className="space-y-4">
      <style id="doc-page-css">{`@page { size: ${paper === "letter" ? "Letter" : "A4"}; margin: ${MARGIN_MM[v.style.margins][1]}mm ${MARGIN_MM[v.style.margins][0]}mm; }`}</style>
      <style>{`@media print { main#main { padding: 0 !important; max-width: none !important; } }`}</style>

      {/* Version bar */}
      <section className="card flex flex-wrap items-end gap-3 p-4 no-print" aria-label={s.versions.label}>
        <div className="min-w-44 flex-1">
          <label className="label" htmlFor="cv-version">{s.versions.label}</label>
          <select id="cv-version" className="input" value={v.id} onChange={(e) => void open(e.target.value)}>
            {list.map((x) => (
              <option key={x.id} value={x.id}>{x.id === MAIN_ID ? `${x.name} · ${s.versions.main}` : x.name}</option>
            ))}
          </select>
        </div>
        <div className="min-w-44 flex-1">
          <label className="label" htmlFor="cv-version-name">{s.versions.name}</label>
          <input id="cv-version-name" className="input" maxLength={40} value={v.name} onChange={(e) => update({ name: e.target.value })} />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => void create({})}>
            <Plus size={14} aria-hidden="true" /> {s.versions.add}
          </button>
          {v.id !== MAIN_ID && (
            <button type="button" className="btn btn-ghost btn-sm text-danger" onClick={() => void remove()}>
              <Trash2 size={14} aria-hidden="true" /> {s.versions.remove}
            </button>
          )}
          <SaveIndicator status={auto.status} at={auto.at} onRetry={() => void auto.flush()} />
        </div>
        <p className="basis-full text-xs text-muted">
          {s.versions.hint}{" "}
          {v.id === MAIN_ID ? s.versions.follows : v.md.trim() ? s.versions.own : s.versions.follows}
          {v.id !== MAIN_ID && (
            <>
              {" "}
              <button type="button" className="font-semibold text-accent-text hover:underline" onClick={() => {
                if (!editing && !v.md.trim()) update({ md: markdown });
                setEditing((e) => !e);
              }}>
                <PencilLine size={12} aria-hidden="true" className="inline" /> {editing ? s.versions.done : s.versions.edit}
              </button>
              {v.md.trim() && (
                <>
                  {" · "}
                  <button type="button" className="font-semibold text-accent-text hover:underline" onClick={() => { update({ md: "" }); setEditing(false); }}>
                    <RotateCcw size={12} aria-hidden="true" className="inline" /> {s.versions.reset}
                  </button>
                </>
              )}
            </>
          )}
        </p>
        {editing && v.id !== MAIN_ID && (
          <div className="basis-full">
            <MarkdownEditor id="cv-version-md" label={s.versions.editor} value={v.md} onChange={(x) => update({ md: x })} />
          </div>
        )}
      </section>

      {/* Phone: one pane at a time. Desktop: design, preview and checks side by side. */}
      <div role="tablist" aria-label={s.title} className="seg w-full no-print xl:hidden">
        {(["design", "preview", "checks"] as const).map((k) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} className="seg-btn flex-1" onClick={() => setTab(k)}>{s.tabs[k]}</button>
        ))}
      </div>

      <div className="grid items-start gap-5 xl:grid-cols-[300px_minmax(0,1fr)_300px]">
        {/* Design */}
        <aside className={`space-y-5 no-print xl:sticky xl:top-20 ${pane("design")}`}>
          <fieldset>
            <legend className="label">{s.template}</legend>
            <div role="group" aria-label={s.filter} className="mb-2 flex flex-wrap gap-1.5">
              {(["all", ...TEMPLATE_TAGS] as const).map((k) => (
                <button key={k} type="button" aria-pressed={filter === k} className={`chip cursor-pointer pointer-coarse:min-h-10 ${filter === k ? "chip-accent" : ""}`} onClick={() => setFilter(k)}>{s.filters[k]}</button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2">
              {DOC_TEMPLATES.filter((k) => filter === "all" || TEMPLATE_INFO[k].includes(filter)).map((k) => (
                <label key={k} className="card cursor-pointer overflow-hidden p-1.5 has-checked:!border-accent has-checked:!bg-accent-soft has-focus-visible:outline-2 has-focus-visible:outline-[var(--ring)]">
                  <input type="radio" name="tpl" className="sr-only" checked={v.style.template === k} onChange={() => style({ template: k })} />
                  <Zoom clip={110} className="pointer-events-none rounded-sm bg-white">
                    <CvSheet md={base} style={{ ...v.style, template: k, fit: false }} paper={paper} fonts={fonts} />
                  </Zoom>
                  <span className="mt-1 block px-0.5 text-xs font-semibold">{s.templates[k]}</span>
                </label>
              ))}
            </div>
            <div className="mt-2 rounded-lg bg-surface-2 p-3 text-xs text-ink-2">
              <p>{s.templateHints[v.style.template]}</p>
              <p className="mt-1.5 font-semibold">{s.whenLabel}</p>
              <p>{s.when[v.style.template]}</p>
              <p className="mt-1.5 font-semibold">{s.tipLabel}</p>
              <p>{s.tips[v.style.template]}</p>
            </div>
          </fieldset>

          <fieldset>
            <legend className="label">{s.accent}</legend>
            {BLACK.has(v.style.template) ? (
              <p className="hint">{s.noAccent}</p>
            ) : (
              <>
                <div className="flex flex-wrap gap-2">
                  {DOC_ACCENTS.map((c, i) => (
                    <label key={c} className="relative -m-1 cursor-pointer p-1" title={s.accentNames[i]}>
                      <input type="radio" name="accent" className="peer sr-only" checked={v.style.accent === c} onChange={() => style({ accent: c })} />
                      <span className="sr-only">{s.accentNames[i]}</span>
                      <span aria-hidden="true" className="block size-7 rounded-full ring-offset-2 ring-offset-[var(--surface)] peer-checked:ring-2 peer-checked:ring-[var(--ink)] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-4 peer-focus-visible:outline-[var(--ring)]" style={{ background: c }} />
                    </label>
                  ))}
                </div>
                <p className="hint mt-1">{s.accentNote}</p>
              </>
            )}
          </fieldset>

          <div>
            <label className="label" htmlFor="cv-font">{s.font}</label>
            <select id="cv-font" className="input" value={v.style.font} disabled={v.style.template === "ats"} aria-describedby="cv-font-note" onChange={(e) => style({ font: e.target.value as DocStyle["font"] })}>
              {DOC_FONTS.map((f) => <option key={f} value={f}>{s.fonts[f]}</option>)}
            </select>
            <p id="cv-font-note" className="hint mt-1">{v.style.template === "ats" ? s.fontAts : s.fontNotes[v.style.font]}</p>
          </div>

          <fieldset>
            <legend className="label">{s.labels}</legend>
            <div className="inline-flex rounded-xl border border-line bg-surface-2 p-0.5">
              {(["fr", "en", "asis"] as const).map((k) => (
                <label key={k} className="btn btn-sm cursor-pointer !border-0 has-checked:!bg-surface has-checked:!text-ink has-checked:!shadow-[var(--shadow-sm)] text-muted has-focus-visible:outline-2 has-focus-visible:outline-[var(--ring)]">
                  <input type="radio" name="labels" className="sr-only" checked={v.labels === k} onChange={() => update({ labels: k })} />
                  {k === "asis" ? s.asIs : k.toUpperCase()}
                </label>
              ))}
            </div>
          </fieldset>

          <fieldset>
            <legend className="label">{s.sections.title}</legend>
            <p className="hint mb-2">{s.sections.hint}</p>
            <ol className="space-y-1.5">
              {sections.map((sec, i) => {
                const hidden = v.layout.hidden.includes(sec.id);
                return (
                  <li
                    key={sec.id}
                    draggable
                    onDragStart={(e) => {
                      setDragging(sec.id);
                      e.dataTransfer.effectAllowed = "move";
                    }}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      if (dragging && dragging !== sec.id) moveTo(dragging, i);
                      setDragging(null);
                    }}
                    onDragEnd={() => setDragging(null)}
                    className={`flex items-center gap-1 rounded-lg border border-line bg-surface p-1 ${dragging === sec.id ? "opacity-50" : ""} ${hidden ? "opacity-60" : ""}`}
                  >
                    <GripVertical size={14} aria-hidden="true" className="shrink-0 cursor-grab text-muted" />
                    <input type="checkbox" className="size-4 shrink-0 accent-[var(--accent)]" checked={!hidden} aria-label={fmt(s.sections.hide, { s: sec.title })}
                      onChange={(e) => layout({ hidden: e.target.checked ? v.layout.hidden.filter((x) => x !== sec.id) : [...v.layout.hidden, sec.id] })} />
                    <input className="input !h-8 min-w-0 flex-1 !px-2 text-sm" value={v.layout.rename[sec.id] ?? ""} placeholder={sec.title} aria-label={fmt(s.sections.rename, { s: sec.title })} maxLength={60}
                      onChange={(e) => {
                        const rename = { ...v.layout.rename };
                        if (e.target.value.trim()) rename[sec.id] = e.target.value;
                        else delete rename[sec.id];
                        layout({ rename });
                      }} />
                    <button type="button" className="btn btn-ghost btn-icon btn-sm" disabled={i === 0} aria-label={fmt(s.sections.up, { s: sec.title })} onClick={() => moveTo(sec.id, i - 1)}><ArrowUp size={14} aria-hidden="true" /></button>
                    <button type="button" className="btn btn-ghost btn-icon btn-sm" disabled={i === sections.length - 1} aria-label={fmt(s.sections.down, { s: sec.title })} onClick={() => moveTo(sec.id, i + 1)}><ArrowDown size={14} aria-hidden="true" /></button>
                  </li>
                );
              })}
            </ol>
            {(v.layout.order.length > 0 || v.layout.hidden.length > 0 || Object.keys(v.layout.rename).length > 0) && (
              <button type="button" className="btn btn-ghost btn-sm mt-1" onClick={() => update({ layout: EMPTY_LAYOUT })}><RotateCcw size={13} aria-hidden="true" /> {s.sections.reset}</button>
            )}
          </fieldset>

          <label className="flex items-start gap-2 text-sm text-ink-2">
            <input type="checkbox" className="mt-0.5 size-4 accent-[var(--accent)]" checked={v.style.fit} onChange={(e) => style({ fit: e.target.checked })} />
            {s.fit}
          </label>

          <div className="space-y-2">
            <button type="button" className="btn btn-primary w-full" onClick={() => void auto.flush().then(() => window.print())}>
              <Printer size={16} aria-hidden="true" /> {s.print}
            </button>
            <p className="hint">{s.printTip}</p>
            <div className="grid gap-1.5 pt-1">
              <a className="btn btn-secondary btn-sm" href={docxHref} download onClick={(e) => {
                if (auto.status !== "pending" && auto.status !== "saving") return;
                e.preventDefault();
                void auto.flush().then(() => (window.location.href = docxHref));
              }}>
                <FileText size={14} aria-hidden="true" /> {s.downloadDocx}
              </a>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => download(`CV_${fileBase}.md`, md, "text/markdown;charset=utf-8")}>
                <Download size={14} aria-hidden="true" /> {s.downloadMd}
              </button>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => download(`CV_${fileBase}.txt`, atsPlainText(md, locale), "text/plain;charset=utf-8")}>
                <Download size={14} aria-hidden="true" /> {s.ats.downloadTxt}
              </button>
            </div>
          </div>
          {fromUpload && <p className="rounded-lg bg-saffron-soft p-3 text-sm text-saffron">{s.fromUpload}</p>}
        </aside>

        {/* Preview: the same sheet the PDF prints */}
        <div className={`min-w-0 print:!block ${pane("preview")}`}>
          {fitNote && <p className="mb-2 text-xs text-muted no-print" role="status">{fitNote}</p>}
          <Zoom key={`${hash(md)}|${JSON.stringify(v.style)}`} className="mx-auto max-w-[210mm]">
            <CvSheet id="cv-main-page" md={md} style={v.style} paper={paper} fonts={fonts} />
          </Zoom>
          {v.style.fit && <DocFit key={`${hash(md)}|${JSON.stringify(v.style)}`} steps={steps} paper={paper === "letter" ? "Letter" : "A4"} pageHeightMm={paper === "letter" ? 279.4 : 297} page="#cv-main-page" onFit={onFit} />}
        </div>

        {/* Checks */}
        <aside className={`space-y-4 no-print ${pane("checks")}`}>
          <AtsScore ats={ats} locale={locale} paper={paper} onFix={{ ats: () => style({ template: "ats" }), font: () => style({ font: "carlito" }) }} />

          <section className="card p-4" aria-labelledby="offer-h">
            <h2 id="offer-h" className="text-sm font-semibold" style={{ fontFamily: "var(--font-sans)", letterSpacing: 0 }}>{s.offer.title}</h2>
            <label className="sr-only" htmlFor="cv-offer">{s.offer.pick}</label>
            <select id="cv-offer" className="input mt-2" value={offer?.id ?? ""} onChange={(e) => router.push(e.target.value ? `/app/profile/cv?job=${e.target.value}` : "/app/profile/cv", { scroll: false })}>
              <option value="">{s.offer.none}</option>
              {[1, 0].map((applied) => {
                const group = offers.filter((o) => !!o.applied === !!applied);
                return group.length ? (
                  <optgroup key={applied} label={applied ? s.offer.applied : s.offer.recent}>
                    {group.map((o) => <option key={o.id} value={o.id}>{`${o.title} · ${o.company}`.slice(0, 80)}</option>)}
                  </optgroup>
                ) : null;
              })}
            </select>
            {coverage && (
              <div className="mt-3 text-xs">
                {coverage.pct === null ? (
                  <p className="hint">{s.ats.coverageNone}</p>
                ) : (
                  <>
                    <p className={`text-sm font-semibold tabular ${coverage.pct >= 70 ? "text-success" : coverage.pct >= 40 ? "text-saffron" : "text-danger"}`}>{fmt(s.ats.coveragePct, { n: coverage.pct })}</p>
                    <div role="progressbar" aria-label={s.offer.title} aria-valuenow={coverage.pct} aria-valuemin={0} aria-valuemax={100} className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-surface-3">
                      <div className={`h-full rounded-full ${coverage.pct >= 70 ? "bg-success" : coverage.pct >= 40 ? "bg-saffron" : "bg-danger"}`} style={{ width: `${coverage.pct}%` }} />
                    </div>
                    {coverage.present.length > 0 && <p className="mt-2 text-ink-2">{fmt(s.offer.present, { list: coverage.present.join(", ") })}</p>}
                    {coverage.missing.length > 0 && <p className="mt-1 text-ink-2">{fmt(s.ats.coverageMissing, { list: coverage.missing.join(", ") })}</p>}
                    {coverage.overused.length > 0 && <p className="mt-1 text-saffron">{fmt(s.offer.overused, { list: coverage.overused.join(", ") })}</p>}
                    {coverage.missing.length > 0 && <p className="hint mt-1">{s.ats.coverageHint}</p>}
                  </>
                )}
                <label className="mt-3 flex items-start gap-2 text-sm text-ink-2">
                  <input type="checkbox" className="mt-0.5 size-4 accent-[var(--accent)]" checked={tailor} onChange={(e) => setTailor(e.target.checked)} />
                  <span>{s.offer.tailor}<span className="hint block">{s.offer.tailorHint}</span></span>
                </label>
                {tailor && offer && (
                  <button type="button" className="btn btn-secondary btn-sm mt-2" onClick={() => void create({ name: offer.company.slice(0, 40) || offer.title.slice(0, 40), md, layout: EMPTY_LAYOUT, labels: "asis" })}>
                    <Plus size={14} aria-hidden="true" /> {s.offer.saveVersion}
                  </button>
                )}
              </div>
            )}
          </section>

          {v.md.trim() && <FactGate findings={facts} />}
          <ContentChecks md={md} country={country} />
          <PdfReadBack md={md} />
        </aside>
      </div>
    </div>
  );
}
