import { Suspense } from "react";
import Form from "next/form";
import Link from "next/link";
import { after } from "next/server";
import { ArrowUpRight, Search, Sparkles } from "lucide-react";
import { pageTitle } from "@/lib/i18n/title";
import { getDict } from "@/lib/i18n/server";
import { fmt, type Dict } from "@/lib/i18n/dict";
import { getProfile, listJobs } from "@/lib/db";
import { skillMatrix } from "@/lib/repo/insights";
import { getEngine } from "@/lib/ai";
import { catalogCounts, coursesMatching, myCourses, refreshCatalog, refreshState, searchCourses, staleSources } from "@/lib/learn/store";
import { ROLE_PATHS, pathsForRoles } from "@/lib/learn/paths";
import { CopyCvLine } from "@/components/learn/progress";
import { aiRankCourses, learningPaths, recommendCourses } from "@/lib/learn/recommend";
import { FIELD_KEYS, LEVELS, type CourseLevel, type FieldKey } from "@/lib/learn/model";
import { DIRECTORY, SOURCE_NAMES, providerLink } from "@/lib/learn/directory";
import { CourseCard } from "@/components/learn/course-card";
import { FIELD_STYLE, fieldStyle, hueVar } from "@/components/learn/field-style";
import { duration } from "@/components/learn/course-card";
import { ActionButton } from "@/components/action-button";
import { CompanyAvatar, PageHeader } from "@/components/kit";
import { refreshLearn } from "@/app/actions/learn";
import type { Locale } from "@/lib/types";

export const generateMetadata = pageTitle("learn");

const PAGE = 24;
const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");

export default async function LearnPage({ searchParams }: PageProps<"/app/learn">) {
  const sp = await searchParams;
  const { t, locale } = await getDict();
  const m = t.learn2;
  const q = one(sp.q).slice(0, 80);
  const field = FIELD_KEYS.includes(one(sp.field) as FieldKey) ? (one(sp.field) as FieldKey) : null;
  const price = (["free", "cert", "paid"] as const).find((p) => p === one(sp.price)) ?? null;
  const lang = /^[a-z]{2}$/.test(one(sp.lang)) ? one(sp.lang) : null;
  const source = one(sp.source) in SOURCE_NAMES ? one(sp.source) : null;
  const maxHours = ["5", "20", "60"].includes(one(sp.hours)) ? Number(one(sp.hours)) : null;
  const level = LEVELS.includes(one(sp.level) as CourseLevel) ? (one(sp.level) as CourseLevel) : null;
  const mine = myCourses();
  const statusOf = new Map(mine.map((c) => [c.url, c.status]));
  const shown = Math.min(Math.max(Number(one(sp.n)) || PAGE, PAGE), 240);

  const counts = catalogCounts();
  const state = refreshState();
  // The catalogs load on first visit and refresh weekly, after the page is sent so it never waits on them.
  if (!state.running && !process.env.KHEDMA_NO_LEARN_REFRESH && staleSources().length) after(() => refreshCatalog().catch(() => {}));
  const res = searchCourses({ q, field, price, lang, source, maxHours, level, limit: shown });
  const filtered = !!(q || field || price || lang || source || maxHours || level);
  const qs = (patch: Record<string, string | null>) => {
    const p = new URLSearchParams();
    const cur: Record<string, string | null> = { q: q || null, field, price, lang, source, hours: maxHours ? String(maxHours) : null, level, ...patch };
    for (const [k, v] of Object.entries(cur)) if (v) p.set(k, v);
    const s = p.toString();
    return s ? `/app/learn?${s}` : "/app/learn";
  };
  const date = (iso: string) => new Date(iso).toLocaleDateString(locale === "fr" ? "fr-FR" : "en-GB", { day: "numeric", month: "short" });

  return (
    <>
      <PageHeader
        title={m.title}
        lead={m.lead}
        actions={
          <ActionButton action={refreshLearn} pendingLabel={m.refreshing} className="btn btn-outline btn-sm">
            {m.refresh}
          </ActionButton>
        }
      />
      <div className="-mt-2 mb-5 text-[0.78rem] text-muted" role="status">
        {/* The long first load is announced; a routine refresh only shows "Refreshing…" next to the count. */}
        {!counts.total && <p className="mb-1 font-semibold text-accent-text">{m.loading}</p>}
        {counts.total > 0 && (
          <details>
            <summary className="cursor-pointer">
              {fmt(m.catalog, { n: counts.total.toLocaleString(locale), s: Object.keys(counts.sources).length })}
              {state.running && <span className="ml-2 font-semibold text-accent-text">{m.refreshing}</span>}
            </summary>
            <ul className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1">
              {Object.entries(state.sources).map(([k, s]) => (
                <li key={k}>
                  {SOURCE_NAMES[k] ?? k} · {s.n.toLocaleString(locale)} · {s.error && !s.n ? m.failed : fmt(m.updated, { date: date(s.at) })}
                </li>
              ))}
            </ul>
          </details>
        )}
      </div>

      {mine.length > 0 && (
        <section className="mb-8" aria-labelledby="mine-h">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 id="mine-h" className="text-[1.25rem] tracking-[-0.015em]">{m.mine.title}</h2>
              <p className="mt-1 text-sm text-muted">{m.mine.lead}</p>
            </div>
            <Link href="/app/profile/cv" className="btn btn-outline btn-sm">{m.mine.cvLink}</Link>
          </div>
          <ul className="mt-3 grid gap-2">
            {mine.map((c) => (
              <li key={c.url} className="card flex flex-wrap items-center gap-x-3 gap-y-1.5 px-4 py-2.5 text-sm">
                <span className={`chip !py-0 ${c.status === "done" ? "chip-success" : "chip-accent"}`}>{m.mine[c.status]}</span>
                <a href={c.url} target="_blank" rel="noopener noreferrer" className="min-w-0 flex-1 basis-56 font-semibold text-ink hover:text-accent-text">{c.title}</a>
                <span className="text-[0.78rem] text-muted">{c.provider}{c.cert !== "none" ? ` · ${m.cert[c.cert]}` : ""}</span>
                {c.status === "done" && c.cert !== "none" && <CopyCvLine line={`${c.title} — ${c.provider} (${c.at.slice(0, 4)})`} />}
              </li>
            ))}
          </ul>
        </section>
      )}

      <Suspense fallback={<div className="skeleton mb-6 h-48 rounded-[14px]" aria-hidden="true" />}>
        <Recommended t={t} locale={locale} empty={!counts.total} statusOf={statusOf} />
      </Suspense>

      {counts.total > 0 && <RolePaths t={t} role={one(sp.role)} />}

      <section className="mt-8" aria-labelledby="browse-h">
        <h2 id="browse-h" className="mb-3 text-[1.25rem] tracking-[-0.015em]">{m.searchTitle}</h2>
        {/* next/form: the search stays a client navigation (no full reload) and the page stays where the results are. */}
        <Form action="/app/learn" scroll={false} className="card grid gap-3 p-4">
          <div className="flex gap-2">
            <label htmlFor="learn-q" className="sr-only">{m.search}</label>
            <input id="learn-q" name="q" defaultValue={q} placeholder={m.searchPh} className="input !h-10 min-w-0 flex-1" />
            <button type="submit" className="btn btn-primary !h-10">
              <Search size={15} aria-hidden="true" /> <span className="max-sm:sr-only">{m.search}</span>
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
            <Select name="field" label={m.filters.field} value={field ?? ""} any={m.filters.any} options={FIELD_KEYS.map((k) => [k, `${m.fields[k]}${counts.fields[k] ? ` (${counts.fields[k]})` : ""}`])} />
            <Select name="price" label={m.filters.price} value={price ?? ""} any={m.filters.any} options={Object.entries(m.priceOpts)} />
            <Select name="lang" label={m.filters.lang} value={lang ?? ""} any={m.filters.any} options={[["en", "English"], ["fr", "Français"], ["es", "Español"], ["de", "Deutsch"], ["ar", "العربية"]]} />
            <Select name="source" label={m.filters.source} value={source ?? ""} any={m.filters.any} options={Object.keys(counts.sources).map((k) => [k, SOURCE_NAMES[k] ?? k])} />
            <Select name="hours" label={m.filters.hours} value={maxHours ? String(maxHours) : ""} any={m.filters.any} options={Object.entries(m.hoursOpts)} />
            <Select name="level" label={m.filters.level} value={level ?? ""} any={m.filters.any} options={LEVELS.map((l) => [l, m.level[l]])} />
          </div>
        </Form>

        <ul className="mt-3 flex flex-wrap gap-1.5" aria-label={m.filters.field}>
          {FIELD_KEYS.filter((k) => counts.fields[k]).map((k) => {
            const { Icon, hue } = FIELD_STYLE[k];
            return (
              <li key={k}>
                <Link href={qs({ field: field === k ? null : k })} scroll={false} aria-current={field === k ? "page" : undefined} className="chip lc-chip min-h-7" style={hueVar(hue)}>
                  <Icon size={13} aria-hidden="true" /> {m.fields[k]} <span className="mono opacity-70">{counts.fields[k]}</span>
                </Link>
              </li>
            );
          })}
        </ul>

        {counts.total > 0 && (
          <>
            <p className="mt-4 text-sm text-muted" aria-live="polite">{fmt(m.results, { n: res.total })}</p>
            {res.courses.length === 0 ? (
              <p className="card mt-3 p-5 text-sm text-muted">{m.noResults}</p>
            ) : (
              <ul className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {res.courses.map((c) => (
                  <CourseCard key={c.id} c={c} t={t} status={statusOf.get(c.url) ?? null} />
                ))}
              </ul>
            )}
            {res.total > res.courses.length && (
              <p className="mt-4 text-center">
                <Link href={`${qs({})}${qs({}).includes("?") ? "&" : "?"}n=${shown + PAGE}`} scroll={false} className="btn btn-outline btn-sm">{m.more}</Link>
              </p>
            )}
          </>
        )}
        {filtered && <p className="mt-3 text-[0.75rem] text-muted">{m.disclaimer}</p>}
      </section>

      <section className="mt-10" aria-labelledby="dir-h">
        <h2 id="dir-h" className="text-[1.25rem] tracking-[-0.015em]">{m.dirTitle}</h2>
        <p className="mt-1 max-w-[70ch] text-sm text-muted">{m.dirLead}</p>
        <ul className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {DIRECTORY.filter((p) => !field || p.fields.includes(field)).map((p) => (
            <li key={p.name} className="card flex items-start gap-3 p-3.5">
              <CompanyAvatar name={p.name} size={34} />
              <div className="min-w-0 flex-1">
                <a href={providerLink(p, q)} target="_blank" rel="noopener noreferrer" className="font-semibold text-ink hover:text-accent-text">
                  {p.name} <ArrowUpRight size={13} className="inline" aria-hidden="true" />
                </a>
                <p className="mt-0.5 text-[0.75rem] text-muted">
                  {p.cost === "free" ? m.dirFree : p.cost === "paid" ? m.dirPaid : m.dirMixed}
                  {p.cert !== "none" ? ` · ${m.cert[p.cert]}` : ""} · {p.fields.slice(0, 3).map((f) => m.fields[f]).join(", ")}
                </p>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

function Select({ name, label, value, any, options }: { name: string; label: string; value: string; any: string; options: [string, string][] }) {
  return (
    <label className="flex min-w-0 flex-col gap-1 text-[0.72rem] text-muted">
      {label}
      <select name={name} defaultValue={value} className="input !h-9 !py-0 text-sm">
        <option value="">{any}</option>
        {options.map(([v, l]) => (
          <option key={v} value={v}>{l}</option>
        ))}
      </select>
    </label>
  );
}

/** Recommendations: offline ranking from the student's gaps, re-ranked by the AI when a key is set. */
async function Recommended({ t, locale, empty, statusOf }: { t: Dict; locale: Locale; empty: boolean; statusOf: Map<string, "started" | "done"> }) {
  const m = t.learn2;
  const profile = getProfile();
  // The gaps of the offers the student keeps (tracked or starred) once there are a few; every scored offer before that.
  const open = listJobs().filter((j) => !j.evaluation || j.evaluation.verdict !== "skip");
  const kept = open.filter((j) => j.application || j.starred);
  const matrix = skillMatrix(kept.length >= 3 ? kept : open);
  const gaps = matrix.rows.filter((r) => !r.have).map((r) => ({ skill: r.skill, demand: r.total }));
  const input = { gaps, roles: profile.target_roles, have: profile.skills, lang: locale };
  const base = empty ? [] : recommendCourses({ ...input, limit: 24 });
  const ai = base.length > 1 && (await getEngine(profile.settings)).online ? await aiRankCourses(profile.settings, input, base) : null;
  const recs = (ai?.recs ?? base).slice(0, 9);
  const paths = empty ? [] : learningPaths(input);
  return (
    <>
    {paths.length > 0 && (
      <section className="mb-8" aria-labelledby="paths-h">
        <h2 id="paths-h" className="text-[1.25rem] tracking-[-0.015em]">{m.pathsTitle}</h2>
        <p className="mt-1 max-w-[75ch] text-sm text-muted">{m.pathsLead}</p>
        <ul className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-3">
          {paths.map((p) => {
            const { Icon, hue } = fieldStyle(p.steps[0].fields);
            return (
              <li key={p.skill} className="card overflow-hidden" style={hueVar(hue)}>
                <div className="lc-cover flex items-center gap-2.5 px-4 py-3">
                  <Icon size={20} className="lc-cover-icon !opacity-100" aria-hidden="true" />
                  <div className="min-w-0">
                    <h3 className="truncate text-[1rem] font-semibold">{p.skill}</h3>
                    <p className="text-[0.75rem] text-ink-2">{fmt(m.pathAsked, { n: p.demand })}</p>
                  </div>
                </div>
                {/* A real sequence: beginner first, so the steps are numbered. */}
                <ol className="flex flex-col gap-2.5 p-4">
                  {p.steps.map((c, i) => {
                    const d = duration(t, c.duration_min);
                    return (
                      <li key={c.id} className="flex gap-3">
                        <span className="lc-field grid size-6 shrink-0 place-items-center rounded-full text-[0.72rem] font-bold" aria-hidden="true">{i + 1}</span>
                        <div className="min-w-0 text-[0.82rem]">
                          <a href={c.url} target="_blank" rel="noopener noreferrer" className="line-clamp-2 font-semibold text-ink hover:text-accent-text">
                            <span className="sr-only">{fmt(m.step, { n: i + 1 })}: </span>
                            {c.title}
                          </a>
                          <p className="text-[0.72rem] text-muted">{[c.provider, m.level[c.level ?? "intermediate"], m.price[c.price], d].filter(Boolean).join(" · ")}</p>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              </li>
            );
          })}
        </ul>
      </section>
    )}
    <section aria-labelledby="rec-h">
      <h2 id="rec-h" className="flex items-center gap-2 text-[1.25rem] tracking-[-0.015em]">
        <Sparkles size={18} className="text-saffron" aria-hidden="true" /> {m.recTitle}
      </h2>
      <p className="mt-1 max-w-[75ch] text-sm text-muted">{empty ? m.recNoCatalog : !gaps.length ? m.recEmpty : ai ? m.recLeadAi : m.recLeadEstimate}</p>
      {recs.length > 0 && (
        <ul className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {recs.map((r) => (
            <CourseCard key={r.course.id} c={r.course} t={t} reasons={r.reasons} why={r.why} status={statusOf.get(r.course.url) ?? null} />
          ))}
        </ul>
      )}
    </section>
    </>
  );
}

/** One role's skills in learning order, each with the first free (or cheapest) course named after it. */
function RolePaths({ t, role }: { t: Dict; role: string }) {
  const m = t.learn2.roles;
  const path = ROLE_PATHS.find((p) => p.key === role) ?? pathsForRoles(getProfile().target_roles)[0] ?? ROLE_PATHS[0];
  const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const cost = { free: 0, coupon: 1, freemium: 2, paid: 3 } as const;
  const steps = path.skills.map((skill) => {
    const pool = coursesMatching([skill], 30).filter((c) => fold(c.title).includes(fold(skill)));
    return { skill, course: pool.sort((a, b) => cost[a.price] - cost[b.price])[0] ?? null };
  });
  return (
    <section className="mb-8" aria-labelledby="roles-h">
      <h2 id="roles-h" className="text-[1.25rem] tracking-[-0.015em]">{m.title}</h2>
      <p className="mt-1 max-w-[75ch] text-sm text-muted">{m.lead}</p>
      <nav aria-label={m.pick} className="mt-3 flex flex-wrap gap-1.5">
        {ROLE_PATHS.map((p) => (
          <Link key={p.key} href={`/app/learn?role=${p.key}`} scroll={false} aria-current={p.key === path.key ? "page" : undefined} className={`chip min-h-7 !px-3 ${p.key === path.key ? "chip-accent" : "hover:border-line-strong"}`}>
            {(m.names as Record<string, string>)[p.key] ?? p.key}
          </Link>
        ))}
      </nav>
      <ol className="card mt-3 grid gap-2.5 p-4">
        {steps.map(({ skill, course }, i) => (
          <li key={skill} className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 text-sm">
            <span className="grid size-6 shrink-0 place-items-center rounded-full bg-accent-soft text-[0.72rem] font-bold text-accent-text" aria-hidden="true">{i + 1}</span>
            <span className="w-32 shrink-0 font-semibold">{skill}</span>
            {course ? (
              <a href={course.url} target="_blank" rel="noopener noreferrer" className="min-w-0 flex-1 basis-56 text-ink hover:text-accent-text">
                {course.title} <span className="text-[0.75rem] text-muted">· {course.provider} · {t.learn2.price[course.price]}</span>
              </a>
            ) : (
              <span className="flex-1" />
            )}
            <Link href={`/app/learn?q=${encodeURIComponent(skill)}`} className="text-[0.78rem] font-semibold text-accent-text">{m.find}</Link>
          </li>
        ))}
      </ol>
    </section>
  );
}
