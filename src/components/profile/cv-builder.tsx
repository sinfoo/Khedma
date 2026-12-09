"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Check, CheckCircle2, FileText, Loader2, Plus, SkipForward, Sparkles, Trash2, Upload, Wand2 } from "lucide-react";
import { useT } from "@/lib/i18n/client";
import { fmt } from "@/lib/i18n/dict";
import { useToast } from "@/components/kit/toast";
import { Progress } from "@/components/kit";
import { COUNTRIES } from "@/lib/geo";
import { SKILL_SUGGESTIONS } from "@/lib/cv/model";
import { atsVerify } from "@/lib/cv/ats-check";
import { DOC_TEMPLATES, docFontFamily, type DocStyle } from "@/lib/cv/doc-style";
import type { Paper } from "@/lib/cv/export";
import {
  BUILDER_STEPS, FIELDS, GOAL_KINDS, GROUP_LABELS, answersText, buildCvMarkdown, conventionFor, firstMissing, fromMarkdown, mergeImport,
  needsNumber, skillGroup, stepDone, storyBullets, suggestSkills, weakStart, writeBullets, type Activity, type BuilderState, type Edu, type Story,
} from "@/lib/cv/builder";
import { aiBullets, finishBuilder, saveBuilder } from "@/app/app/profile/build/actions";
import { FactGate, useFacts } from "@/components/writing-lint";
import { useAutosave, SaveIndicator } from "./autosave";
import { ChipInput } from "./chip-input";
import { LangsField } from "./profile-editor";
import { AtsScore, ContentChecks } from "./cv-checks";
import { CvSheet, Zoom } from "./cv-sheet";
import type { Locale } from "@/lib/types";

type Msg = ReturnType<typeof useT>["t"]["profile2"]["builder"];
const newId = () => `x${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const words = (s: string) => s.split(/\s+/).filter(Boolean).length;

function TextField({ id, label, value, onChange, hint, example, placeholder, optional, multiline, type = "text", optionalLabel }: {
  id: string; label: string; value: string; onChange: (v: string) => void; hint?: string; example?: string; placeholder?: string; optional?: boolean; multiline?: boolean; type?: string; optionalLabel?: string;
}) {
  const desc = hint || example ? `${id}-d` : undefined;
  return (
    <div>
      <label className="label" htmlFor={id}>
        {label} {optional && <span className="font-normal text-muted">({optionalLabel})</span>}
      </label>
      {multiline ? (
        <textarea id={id} className="input min-h-16" rows={2} value={value} placeholder={placeholder} aria-describedby={desc} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <input id={id} type={type} className="input" value={value} placeholder={placeholder} aria-describedby={desc} onChange={(e) => onChange(e.target.value)} />
      )}
      {desc && (
        <p id={desc} className="hint mt-1">
          {hint}
          {hint && example ? " " : ""}
          {example && <span className="italic">{example}</span>}
        </p>
      )}
    </div>
  );
}

/** One bullet with its live checks: weak opener (with a one-click better start), no number, too long. */
function BulletRow({ id, n, value, onChange, onRemove, m }: { id: string; n: number; value: string; onChange: (v: string) => void; onRemove: () => void; m: Msg["story"] }) {
  const weak = weakStart(value);
  return (
    <li>
      <div className="flex items-start gap-1.5">
        <label className="sr-only" htmlFor={id}>{fmt(m.bullet, { n })}</label>
        <textarea id={id} rows={2} className="input min-h-14 flex-1 text-sm" value={value} maxLength={300} onChange={(e) => onChange(e.target.value)} />
        <button type="button" className="btn btn-ghost btn-icon btn-sm" aria-label={m.removeBullet} onClick={onRemove}><Trash2 size={14} aria-hidden="true" /></button>
      </div>
      <div className="mt-0.5 space-y-0.5 text-xs text-saffron" aria-live="polite">
        {weak && (
          <p>
            {fmt(m.weak, { better: weak.better })}{" "}
            <button type="button" className="font-semibold underline" onClick={() => onChange(value.replace(weak.weak, weak.better))}>{m.use}</button>
          </p>
        )}
        {needsNumber(value) && <p>{m.number}</p>}
        {words(value) > 25 && <p>{m.long}</p>}
      </div>
    </li>
  );
}

/** A project or a job: four questions, then the bullets they become. */
function StoryCard({ p, i, kind, onChange, onRemove, lang, ai, m, ex }: {
  p: Story; i: number; kind: "projects" | "experience"; onChange: (p: Story) => void; onRemove: () => void; lang: Locale; ai: boolean; m: Msg; ex: Msg["examples"]["software"];
}) {
  const { t } = useT();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [kept, setKept] = useState<string[]>([]);
  const set = (patch: Partial<Story>) => onChange({ ...p, ...patch });
  const bullets = storyBullets(p, lang);
  const setBullet = (k: number, v: string) => set({ bullets: bullets.map((x, j) => (j === k ? v : x)) });
  const pre = `${kind}-${i}`;
  const s = m.story;
  const rewrite = async () => {
    setBusy(true);
    try {
      const r = await aiBullets(p, lang);
      setKept(r.invented);
      set({ bullets: r.bullets });
    } catch {
      toast.error(t.common.error);
    } finally {
      setBusy(false);
    }
  };
  return (
    <fieldset className="card space-y-3 p-4">
      <legend className="sr-only">{p.title || m[kind].title}</legend>
      <div className="flex items-start gap-2">
        <div className="grid flex-1 gap-3 sm:grid-cols-2">
          <TextField id={`${pre}-title`} label={m[kind].title} value={p.title} onChange={(v) => set({ title: v })} />
          {kind === "experience" && <TextField id={`${pre}-org`} label={s.org} value={p.org} onChange={(v) => set({ org: v })} />}
          {kind === "experience" && <TextField id={`${pre}-place`} label={s.place} value={p.place} onChange={(v) => set({ place: v })} />}
          <div className="grid grid-cols-2 gap-2">
            <TextField id={`${pre}-from`} label={s.from} value={p.from} placeholder={s.datePh} onChange={(v) => set({ from: v })} />
            {!p.current && <TextField id={`${pre}-to`} label={s.to} value={p.to} placeholder={s.datePh} onChange={(v) => set({ to: v })} />}
          </div>
          <label className="flex items-center gap-2 self-end pb-2 text-sm text-ink-2">
            <input type="checkbox" className="size-4 accent-[var(--accent)]" checked={p.current} onChange={(e) => set({ current: e.target.checked })} /> {s.current}
          </label>
        </div>
        <button type="button" className="btn btn-ghost btn-icon btn-sm" aria-label={`${m.remove}: ${p.title || m[kind].title}`} onClick={onRemove}><Trash2 size={15} aria-hidden="true" /></button>
      </div>
      {(["problem", "built", "tools", "result"] as const).map((q) => (
        <TextField key={q} id={`${pre}-${q}`} label={s.q[q]} value={p[q]} multiline={q !== "tools"} example={fmt(m.example, { text: ex[q] })} onChange={(v) => set({ [q]: v })} />
      ))}
      <div className="rounded-lg bg-surface-2 p-3">
        <p className="text-sm font-semibold">{s.bullets}</p>
        <p className="hint">{s.bulletsHint}</p>
        <ul className="mt-2 space-y-2">
          {bullets.map((x, k) => (
            <BulletRow key={k} id={`${pre}-b${k}`} n={k + 1} value={x} m={s} onChange={(v) => setBullet(k, v)} onRemove={() => set({ bullets: bullets.filter((_, j) => j !== k) })} />
          ))}
        </ul>
        {kept.length > 0 && <p className="mt-2 text-xs text-saffron" role="status">{fmt(s.aiKept, { list: kept.join(", ") })}</p>}
        <div className="mt-2 flex flex-wrap gap-2">
          {bullets.length < 6 && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => set({ bullets: [...bullets, ""] })}><Plus size={14} aria-hidden="true" /> {s.addBullet}</button>
          )}
          <button type="button" className="btn btn-secondary btn-sm" disabled={!p.built.trim()} onClick={() => { setKept([]); set({ bullets: writeBullets(p, lang) }); }}>
            <Wand2 size={14} aria-hidden="true" /> {s.write}
          </button>
          {ai && (
            <button type="button" className="btn btn-secondary btn-sm" disabled={busy || !p.built.trim()} onClick={() => void rewrite()}>
              {busy ? <Loader2 size={14} className="animate-spin" aria-hidden="true" /> : <Sparkles size={14} aria-hidden="true" />} {busy ? s.writing : s.writeAi}
            </button>
          )}
        </div>
      </div>
    </fieldset>
  );
}

export function CvBuilder({ initial, saved, profileMd, ai, fonts, paper }: { initial: BuilderState; saved: DocStyle; profileMd: string; ai: boolean; fonts: string; paper: Paper }) {
  const { t, locale } = useT();
  const m = t.profile2.builder;
  const studio = t.profile2.studio;
  const toast = useToast();
  const [b, setB] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ as: "profile" | "version"; id: string } | null>(null);
  const save = useCallback((x: BuilderState) => saveBuilder(x), []);
  const auto = useAutosave(save, 600);
  const heading = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);
  const step = Math.min(Math.max(0, b.step), BUILDER_STEPS.length - 1);
  const key = BUILDER_STEPS[step];
  const lang = b.goal.lang;
  const conv = conventionFor(b.goal.country);
  const ex = m.examples[b.goal.field || "other"];
  const md = useMemo(() => buildCvMarkdown(b), [b]);
  const style: DocStyle = { ...saved, template: b.template };
  const facts = useFacts(answersText(b), key === "review" ? md : "");

  const set = (next: BuilderState) => {
    setB(next);
    setDone(null);
    auto.schedule(next);
  };
  const patch = (p: Partial<BuilderState>) => set({ ...b, ...p });
  const go = (i: number, skip = false) => {
    moved.current = true;
    patch({ step: Math.min(Math.max(0, i), BUILDER_STEPS.length - 1), skipped: skip ? [...new Set([...b.skipped, key])] : b.skipped.filter((k) => k !== key) });
  };
  useEffect(() => {
    if (!moved.current) return;
    heading.current?.focus();
    heading.current?.scrollIntoView({ block: "nearest" });
  }, [step]);

  const importFound = (found: Partial<BuilderState>) => {
    const next = mergeImport(b, found);
    if (JSON.stringify({ ...next, step: 0 }) === JSON.stringify({ ...b, step: 0 })) return toast.info(m.import.none);
    moved.current = true;
    set({ ...next, step: firstMissing(next) });
    toast.success(m.import.done);
  };
  const importLinkedin = async (file: File | undefined) => {
    if (!file) return;
    try {
      const body = new FormData();
      body.set("file", file);
      const r = (await (await fetch("/app/profile/build/linkedin", { method: "POST", body })).json()) as { ok: boolean; found?: Partial<BuilderState> };
      if (r.ok && r.found) importFound(r.found);
      else toast.error(m.import.error);
    } catch {
      toast.error(m.import.error);
    }
  };
  const finish = async (as: "profile" | "version") => {
    await auto.flush();
    setBusy(true);
    try {
      let r = await finishBuilder(b, as);
      if (!r.ok && r.error === "changed" && confirm(m.review.confirmReplace)) r = await finishBuilder(b, as, true);
      if (!r.ok) {
        if (r.error === "full") toast.error(m.review.full);
        return;
      }
      setB(r.state);
      setDone({ as, id: r.versionId ?? "main" });
      toast.success(as === "profile" ? m.review.saved : m.review.savedVersion);
    } catch {
      toast.error(t.common.error);
    } finally {
      setBusy(false);
    }
  };

  const list = <T extends { id: string }>(k: "education" | "projects" | "experience" | "activities", items: T[]) => ({
    update: (i: number, v: T) => patch({ [k]: items.map((x, j) => (j === i ? v : x)) } as Partial<BuilderState>),
    remove: (i: number) => patch({ [k]: items.filter((_, j) => j !== i) } as Partial<BuilderState>),
  });
  const emptyStory = (): Story => ({ id: newId(), title: "", org: "", place: "", from: "", to: "", current: false, problem: "", built: "", tools: "", result: "", bullets: [] });
  const countries = useMemo(() => [...COUNTRIES].filter((c) => c.code !== "REMOTE").sort((x, y) => x[locale].localeCompare(y[locale], locale)), [locale]);
  const opt = { optional: true, optionalLabel: m.optional };

  const body = () => {
    switch (key) {
      case "goal":
        return (
          <div className="space-y-5">
            <section className="rounded-lg border border-dashed border-line-strong p-4" aria-labelledby="imp-h">
              <h3 id="imp-h" className="text-sm font-semibold">{m.import.title}</h3>
              <p className="hint">{m.import.lead}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {profileMd && (
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => importFound(fromMarkdown(profileMd))}>
                    <FileText size={14} aria-hidden="true" /> {m.import.fromCv}
                  </button>
                )}
                <label className="btn btn-secondary btn-sm cursor-pointer has-focus-visible:outline-2 has-focus-visible:outline-[var(--ring)]">
                  <Upload size={14} aria-hidden="true" /> {m.import.fromLinkedin}
                  <input type="file" accept=".zip,application/zip" className="sr-only" aria-describedby="imp-li" onChange={(e) => { void importLinkedin(e.target.files?.[0]); e.target.value = ""; }} />
                </label>
              </div>
              <p id="imp-li" className="hint mt-1">{m.import.linkedinHint}</p>
            </section>
            <fieldset>
              <legend className="label">{m.goal.kind}</legend>
              <div className="flex flex-wrap gap-2">
                {GOAL_KINDS.map((k) => (
                  <label key={k} className="chip cursor-pointer pointer-coarse:min-h-10 has-checked:!border-transparent has-checked:!bg-accent-soft has-checked:!text-accent-text has-focus-visible:outline-2 has-focus-visible:outline-[var(--ring)]">
                    <input type="radio" name="goal-kind" className="sr-only" checked={b.goal.kind === k} onChange={() => patch({ goal: { ...b.goal, kind: k } })} /> {m.goal.kinds[k]}
                  </label>
                ))}
              </div>
            </fieldset>
            <fieldset>
              <legend className="label">{m.goal.field}</legend>
              <div className="flex flex-wrap gap-2" aria-describedby="goal-field-h">
                {FIELDS.map((k) => (
                  <label key={k} className="chip cursor-pointer pointer-coarse:min-h-10 has-checked:!border-transparent has-checked:!bg-accent-soft has-checked:!text-accent-text has-focus-visible:outline-2 has-focus-visible:outline-[var(--ring)]">
                    <input type="radio" name="goal-field" className="sr-only" checked={b.goal.field === k} onChange={() => patch({ goal: { ...b.goal, field: k } })} /> {m.goal.fields[k]}
                  </label>
                ))}
              </div>
              <p id="goal-field-h" className="hint mt-1">{m.goal.fieldHint}</p>
            </fieldset>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="goal-country">{m.goal.country}</label>
                <select id="goal-country" className="input" value={b.goal.country} aria-describedby="goal-conv"
                  onChange={(e) => patch({ goal: { ...b.goal, country: e.target.value, lang: conventionFor(e.target.value).lang } })}>
                  {countries.map((c) => <option key={c.code} value={c.code}>{c[locale]}</option>)}
                </select>
              </div>
              <fieldset>
                <legend className="label">{m.goal.lang}</legend>
                <div className="inline-flex rounded-xl border border-line bg-surface-2 p-0.5">
                  {(["fr", "en"] as const).map((k) => (
                    <label key={k} className="btn btn-sm cursor-pointer !border-0 text-muted has-checked:!bg-surface has-checked:!text-ink has-focus-visible:outline-2 has-focus-visible:outline-[var(--ring)]">
                      <input type="radio" name="goal-lang" className="sr-only" checked={lang === k} onChange={() => patch({ goal: { ...b.goal, lang: k } })} /> {k.toUpperCase()}
                    </label>
                  ))}
                </div>
              </fieldset>
            </div>
            <p id="goal-conv" className="rounded-lg bg-surface-2 p-3 text-sm text-ink-2">{m.goal.conventions[conv.id]}</p>
          </div>
        );
      case "identity": {
        const idn = b.identity;
        const setI = (p: Partial<BuilderState["identity"]>) => patch({ identity: { ...idn, ...p } });
        return (
          <div className="space-y-4">
            <p className="text-sm text-ink-2">{m.identity.intro}</p>
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField id="id-name" label={m.identity.name} value={idn.name} onChange={(v) => setI({ name: v })} />
              <TextField id="id-email" type="email" label={m.identity.email} value={idn.email} onChange={(v) => setI({ email: v })} />
            </div>
            <TextField id="id-title" label={m.identity.title} value={idn.title} hint={m.identity.titleHint} example={fmt(m.example, { text: ex.title })} onChange={(v) => setI({ title: v })} />
            <div className="grid gap-4 sm:grid-cols-2">
              {(["phone", "city", "linkedin", "github", "portfolio"] as const).map((k) => (
                <TextField key={k} id={`id-${k}`} type={k === "phone" ? "tel" : k === "city" ? "text" : "url"} label={m.identity[k]} value={idn[k]} hint={m.identity.why[k]} {...opt} onChange={(v) => setI({ [k]: v })} />
              ))}
            </div>
            {conv.photo !== "no" && (
              <fieldset>
                <legend className="label">{m.identity.photo}</legend>
                <div className="flex flex-wrap gap-2" aria-describedby="id-photo-h">
                  {([true, false] as const).map((v) => (
                    <label key={String(v)} className="chip cursor-pointer pointer-coarse:min-h-10 has-checked:!border-transparent has-checked:!bg-accent-soft has-checked:!text-accent-text has-focus-visible:outline-2 has-focus-visible:outline-[var(--ring)]">
                      <input type="radio" name="id-photo" className="sr-only" checked={idn.photo === v} onChange={() => setI({ photo: v })} /> {v ? m.identity.photoYes : m.identity.photoNo}
                    </label>
                  ))}
                </div>
                <p id="id-photo-h" className="hint mt-1">{m.identity.photoHint}</p>
              </fieldset>
            )}
          </div>
        );
      }
      case "education": {
        const L = list<Edu>("education", b.education);
        const e = m.education;
        return (
          <div className="space-y-4">
            <p className="text-sm text-ink-2">{e.intro}</p>
            {b.education.map((x, i) => {
              const set1 = (p: Partial<Edu>) => L.update(i, { ...x, ...p });
              return (
                <fieldset key={x.id} className="card space-y-3 p-4">
                  <legend className="sr-only">{x.school || e.school}</legend>
                  <div className="flex items-start gap-2">
                    <div className="grid flex-1 gap-3 sm:grid-cols-2">
                      <TextField id={`edu-${i}-school`} label={e.school} value={x.school} onChange={(v) => set1({ school: v })} />
                      <TextField id={`edu-${i}-degree`} label={e.degree} value={x.degree} placeholder={e.degreePh} onChange={(v) => set1({ degree: v })} />
                      <TextField id={`edu-${i}-from`} label={e.from} value={x.from} placeholder={e.datePh} onChange={(v) => set1({ from: v })} />
                      <TextField id={`edu-${i}-to`} label={e.to} value={x.to} placeholder={e.datePh} onChange={(v) => set1({ to: v })} />
                    </div>
                    <button type="button" className="btn btn-ghost btn-icon btn-sm" aria-label={`${m.remove}: ${x.school || e.school}`} onClick={() => L.remove(i)}><Trash2 size={15} aria-hidden="true" /></button>
                  </div>
                  <TextField id={`edu-${i}-grade`} label={e.grade} value={x.grade} hint={e.gradeHint} {...opt} onChange={(v) => set1({ grade: v })} />
                  <TextField id={`edu-${i}-courses`} label={e.courses} value={x.courses} placeholder={e.coursesPh} {...opt} onChange={(v) => set1({ courses: v })} />
                  <TextField id={`edu-${i}-pfe`} label={e.pfe} value={x.pfe} placeholder={e.pfePh} {...opt} onChange={(v) => set1({ pfe: v })} />
                </fieldset>
              );
            })}
            {b.education.length < 6 && (
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => patch({ education: [...b.education, { id: newId(), school: "", degree: "", from: "", to: "", grade: "", courses: "", pfe: "" }] })}>
                <Plus size={14} aria-hidden="true" /> {e.add}
              </button>
            )}
          </div>
        );
      }
      case "projects":
      case "experience": {
        const items = b[key];
        const L = list<Story>(key, items);
        return (
          <div className="space-y-4">
            <p className="text-sm text-ink-2">{m[key].intro}</p>
            {items.length === 0 && <p className="text-sm text-muted">{m[key].empty}</p>}
            {items.map((p, i) => (
              <StoryCard key={p.id} p={p} i={i} kind={key} lang={lang} ai={ai} m={m} ex={ex} onChange={(v) => L.update(i, v)} onRemove={() => L.remove(i)} />
            ))}
            {items.length < 8 && (
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => patch({ [key]: [...items, emptyStory()] })}>
                <Plus size={14} aria-hidden="true" /> {m.story.add}
              </button>
            )}
          </div>
        );
      }
      case "skills": {
        const found = suggestSkills(b).filter((x) => !b.skills.some((y) => y.toLowerCase() === x.toLowerCase()));
        const groups = Object.entries(b.skills.reduce<Record<string, string[]>>((acc, x) => ((acc[skillGroup(x)] ??= []).push(x), acc), {}));
        return (
          <div className="space-y-4">
            <p className="text-sm text-ink-2">{m.skills.intro}</p>
            {found.length > 0 && (
              <div>
                <p className="label">{m.skills.suggested}</p>
                <div className="flex flex-wrap gap-1.5">
                  {found.map((x) => (
                    <button key={x} type="button" className="chip cursor-pointer pointer-coarse:min-h-10" onClick={() => patch({ skills: [...b.skills, x] })}>
                      <Plus size={12} aria-hidden="true" /> {x}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <ChipInput id="b-skills" label={m.skills.label} values={b.skills} placeholder={m.skills.ph} onChange={(v) => patch({ skills: v })} suggestions={SKILL_SUGGESTIONS} max={60} />
            {groups.length > 0 && (
              <dl className="grid gap-1.5 text-sm sm:grid-cols-[max-content_1fr] sm:gap-x-3">
                {groups.map(([g, xs]) => (
                  <div key={g} className="contents">
                    <dt className="font-semibold">{GROUP_LABELS[lang][g as keyof (typeof GROUP_LABELS)["fr"]]}</dt>
                    <dd className="text-ink-2">{xs?.join(", ")}</dd>
                  </div>
                ))}
              </dl>
            )}
          </div>
        );
      }
      case "languages":
        return (
          <div className="space-y-4">
            <p className="text-sm text-ink-2">{m.languages.intro}</p>
            <LangsField value={b.langs} onChange={(v) => patch({ langs: v })} />
            <ChipInput id="b-certs" label={m.languages.certs} hint={m.languages.certsHint} values={b.certs} placeholder={m.languages.certsPh} max={10} onChange={(v) => patch({ certs: v })} />
          </div>
        );
      case "activities": {
        const L = list<Activity>("activities", b.activities);
        const a = m.activities;
        return (
          <div className="space-y-4">
            <p className="text-sm text-ink-2">{a.intro}</p>
            {b.activities.map((x, i) => (
              <fieldset key={x.id} className="card space-y-3 p-4">
                <legend className="sr-only">{x.name || a.name}</legend>
                <div className="flex items-start gap-2">
                  <div className="grid flex-1 gap-3 sm:grid-cols-2">
                    <TextField id={`act-${i}-name`} label={a.name} value={x.name} onChange={(v) => L.update(i, { ...x, name: v })} />
                    <TextField id={`act-${i}-role`} label={a.role} value={x.role} {...opt} onChange={(v) => L.update(i, { ...x, role: v })} />
                  </div>
                  <button type="button" className="btn btn-ghost btn-icon btn-sm" aria-label={`${m.remove}: ${x.name || a.name}`} onClick={() => L.remove(i)}><Trash2 size={15} aria-hidden="true" /></button>
                </div>
                <TextField id={`act-${i}-result`} label={a.result} value={x.result} placeholder={a.resultPh} hint={x.result && needsNumber(x.result) ? m.story.number : undefined} onChange={(v) => L.update(i, { ...x, result: v })} />
              </fieldset>
            ))}
            {b.activities.length < 8 && (
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => patch({ activities: [...b.activities, { id: newId(), name: "", role: "", result: "" }] })}>
                <Plus size={14} aria-hidden="true" /> {a.add}
              </button>
            )}
          </div>
        );
      }
      case "template":
        return (
          <fieldset className="space-y-3">
            <legend className="text-sm text-ink-2">{m.template.intro}</legend>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {DOC_TEMPLATES.map((k) => (
                <label key={k} className="card cursor-pointer overflow-hidden p-1.5 has-checked:!border-accent has-checked:!bg-accent-soft has-focus-visible:outline-2 has-focus-visible:outline-[var(--ring)]">
                  <input type="radio" name="b-tpl" className="sr-only" checked={b.template === k} onChange={() => patch({ template: k })} />
                  <Zoom clip={150} className="pointer-events-none rounded-sm bg-white">
                    <CvSheet md={md} style={{ ...style, template: k, fit: false }} paper={paper} fonts={fonts} />
                  </Zoom>
                  <span className="mt-1 block px-0.5 text-xs font-semibold">{studio.templates[k]}</span>
                </label>
              ))}
            </div>
            <div className="rounded-lg bg-surface-2 p-3 text-sm text-ink-2">
              <p>{studio.templateHints[b.template]}</p>
              <p className="mt-1.5 font-semibold">{studio.whenLabel}</p>
              <p>{studio.when[b.template]}</p>
            </div>
          </fieldset>
        );
      case "review": {
        const ats = atsVerify(md, { columns: 1, fonts: [docFontFamily(style)] });
        const n = words(md);
        const missing = BUILDER_STEPS.filter((st) => st !== "template" && st !== "review" && !stepDone(b, st));
        return (
          <div className="space-y-4">
            <p className="text-sm text-ink-2">{m.review.intro}</p>
            <ul className="space-y-1 text-sm">
              <li className="tabular">{fmt(m.review.length, { words: n, pages: Math.max(1, Math.ceil(n / 450)) })}</li>
              <li className={missing.length ? "text-saffron" : "text-success"}>
                {missing.length ? (
                  <>
                    {fmt(m.review.missing, { list: "" })}
                    {missing.map((st, i) => (
                      <span key={st}>
                        {i > 0 && ", "}
                        <button type="button" className="font-semibold underline" onClick={() => go(BUILDER_STEPS.indexOf(st))}>{m.steps[st]}</button>
                      </span>
                    ))}
                  </>
                ) : (
                  m.review.complete
                )}
              </li>
            </ul>
            <FactGate findings={facts} />
            <div className="grid gap-4 lg:grid-cols-2">
              <AtsScore ats={ats} locale={lang} paper={paper} onFix={{ ats: () => patch({ template: "ats" }) }} inBuilder />
              <ContentChecks md={md} country={b.goal.country} />
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void finish("profile")}>
                {busy ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <Check size={16} aria-hidden="true" />} {m.review.save}
              </button>
              <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => void finish("version")}>
                <Plus size={16} aria-hidden="true" /> {m.review.saveVersion}
              </button>
            </div>
            {done && (
              <div className="rounded-lg bg-success-soft p-3 text-sm" role="status">
                <p className="flex items-center gap-1.5 font-semibold text-success"><CheckCircle2 size={16} aria-hidden="true" /> {done.as === "profile" ? m.review.saved : m.review.savedVersion}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <Link href="/app/profile/cv" className="btn btn-secondary btn-sm">{m.review.studio}</Link>
                  <a href={`/app/profile/cv/docx?v=${encodeURIComponent(done.id)}&paper=${paper}`} className="btn btn-secondary btn-sm" download>
                    <FileText size={14} aria-hidden="true" /> {studio.downloadDocx}
                  </a>
                </div>
                <p className="mt-2 text-ink-2"><span className="font-semibold">{m.review.tailor}</span> · {m.review.tailorHint}</p>
              </div>
            )}
          </div>
        );
      }
    }
  };

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[200px_minmax(0,1fr)] 2xl:grid-cols-[200px_minmax(0,1fr)_340px]">
      <nav aria-label={m.progress} className="lg:sticky lg:top-20">
        <p className="mb-2 text-xs text-muted tabular">{fmt(m.stepOf, { n: step + 1, total: BUILDER_STEPS.length })}</p>
        <Progress value={BUILDER_STEPS.filter((st) => stepDone(b, st)).length} max={BUILDER_STEPS.length - 1} label={m.progress} />
        <ol className="mt-3 flex gap-1 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible">
          {BUILDER_STEPS.map((st, i) => {
            const ok = stepDone(b, st);
            const skipped = b.skipped.includes(st) && !ok;
            return (
              <li key={st} className="shrink-0">
                <button type="button" aria-current={i === step ? "step" : undefined} onClick={() => go(i)}
                  className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm pointer-coarse:py-2.5 ${i === step ? "bg-accent-soft font-semibold text-ink" : "text-ink-2 hover:bg-surface-2"}`}>
                  <span aria-hidden="true" className={`grid size-5 shrink-0 place-items-center rounded-full text-[0.7rem] tabular ${ok ? "bg-success text-white" : "border border-line-strong"}`}>
                    {ok ? <Check size={12} /> : i + 1}
                  </span>
                  {m.steps[st]}
                  {(ok || skipped) && <span className="sr-only">({ok ? m.answered : m.skipped})</span>}
                  {skipped && <span aria-hidden="true" className="ml-auto text-xs font-normal text-muted">{m.skipped}</span>}
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

      <section className="card min-w-0 p-5" aria-labelledby="b-step-h">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 id="b-step-h" ref={heading} tabIndex={-1} className="text-lg font-semibold outline-none" style={{ fontFamily: "var(--font-sans)", letterSpacing: 0 }}>{m.steps[key]}</h2>
          <SaveIndicator status={auto.status} at={auto.at} onRetry={() => void auto.flush()} />
        </div>
        {body()}
        <div className="mt-6 flex flex-wrap items-center gap-2 border-t border-line pt-4">
          {step > 0 && (
            <button type="button" className="btn btn-ghost" onClick={() => go(step - 1)}><ArrowLeft size={16} aria-hidden="true" /> {m.prev}</button>
          )}
          <span className="flex-1" />
          {key !== "review" && (
            <>
              <button type="button" className="btn btn-ghost" onClick={() => go(step + 1, true)}><SkipForward size={16} aria-hidden="true" /> {m.skip}</button>
              <button type="button" className="btn btn-primary" onClick={() => go(step + 1)}>{m.next} <ArrowRight size={16} aria-hidden="true" /></button>
            </>
          )}
        </div>
      </section>

      <aside className="hidden 2xl:block 2xl:sticky 2xl:top-20" aria-label={m.preview}>
        <p className="mb-2 text-xs font-semibold text-muted">{m.preview}</p>
        <Zoom className="rounded-sm">
          <CvSheet md={md} style={{ ...style, fit: false }} paper={paper} fonts={fonts} />
        </Zoom>
      </aside>
    </div>
  );
}
