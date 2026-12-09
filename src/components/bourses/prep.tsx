"use client";

import { useState, useTransition } from "react";
import { BellPlus, Check, Plus, Trash2 } from "lucide-react";
import { useT } from "@/lib/i18n/client";
import { fmt } from "@/lib/i18n/dict";
import { useToast } from "@/components/kit/toast";
import { scoreMet, type BoursePrep, type LangTest, type Referee } from "@/lib/bourses/prep";
import { remindBourse, saveBoursePrep } from "@/app/app/bourses/actions";

/** Deadline reminders, then the two lists a file waits on: recommendation letters and language scores. */
export function BoursePrepPanel({ id, initial, tests: suggested, hasDeadline }: { id: string; initial: BoursePrep; tests: string[]; hasDeadline: boolean }) {
  const { t, locale } = useT();
  const m = t.bourses2.more;
  const toast = useToast();
  const [pending, start] = useTransition();
  const [refs, setRefs] = useState<Referee[]>(initial.referees);
  const [tests, setTests] = useState<LangTest[]>(initial.tests.length ? initial.tests : suggested.slice(0, 1).map((x) => ({ test: x, required: "", current: "", date: "" })));
  const [dirty, setDirty] = useState(false);
  const edit = <T,>(set: React.Dispatch<React.SetStateAction<T[]>>, i: number, patch: Partial<T>) => {
    set((xs) => xs.map((x, j) => (j === i ? { ...x, ...patch } : x)));
    setDirty(true);
  };

  const remind = () =>
    start(async () => {
      const r = await remindBourse(id);
      if (!r.ok) return toast.error(r.error);
      if (!r.date) return toast.info(m.remindNone);
      const date = new Date(`${r.date}T00:00`).toLocaleDateString(locale === "fr" ? "fr-FR" : "en-GB", { day: "numeric", month: "long", year: "numeric" });
      toast.success(r.added ? fmt(m.remindDone, { n: r.added, date }) : fmt(m.remindAlready, { date }), r.approximate ? m.remindApprox : undefined);
    });

  const save = () =>
    start(async () => {
      const r = await saveBoursePrep(id, { referees: refs, tests });
      if (r.ok) {
        setDirty(false);
        toast.success(m.saved);
      } else toast.error(r.error);
    });

  const cell = "input !h-8 !py-0 text-sm";
  return (
    <div className="grid gap-5 text-sm">
      {hasDeadline && (
        <div>
          <button type="button" className="btn btn-outline btn-sm" disabled={pending} aria-busy={pending} onClick={remind}>
            <BellPlus size={14} aria-hidden="true" /> {m.remind}
          </button>
          <p className="mt-1 text-[0.78rem] text-muted">{m.remindHint}</p>
        </div>
      )}

      <fieldset>
        <legend className="card-title">{m.referees}</legend>
        <p className="mt-1 text-muted">{m.refereesLead}</p>
        <ul className="mt-2 grid gap-2">
          {refs.map((r, i) => (
            <li key={i} className="grid grid-cols-[minmax(0,1fr)_auto_auto_auto] items-center gap-2">
              <input aria-label={m.refName} className={cell} value={r.name} maxLength={120} placeholder={m.refName} onChange={(e) => edit(setRefs, i, { name: e.target.value })} />
              <input aria-label={m.refAsked} type="date" className={`${cell} !w-auto`} value={r.asked} onChange={(e) => edit(setRefs, i, { asked: e.target.value })} />
              <label className="flex items-center gap-1.5 whitespace-nowrap text-[0.78rem]">
                <input type="checkbox" className="size-4 accent-[var(--accent)]" checked={r.received} onChange={(e) => edit(setRefs, i, { received: e.target.checked })} /> {m.refReceived}
              </label>
              <button type="button" className="btn btn-ghost btn-sm !px-2" aria-label={fmt(m.remove, { name: r.name || m.refName })} onClick={() => { setRefs((xs) => xs.filter((_, j) => j !== i)); setDirty(true); }}>
                <Trash2 size={14} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
        {refs.length < 10 && (
          <button type="button" className="btn btn-ghost btn-sm mt-1" onClick={() => setRefs((xs) => [...xs, { name: "", asked: "", received: false }])}>
            <Plus size={14} aria-hidden="true" /> {m.addReferee}
          </button>
        )}
      </fieldset>

      <fieldset>
        <legend className="card-title">{m.tests}</legend>
        <p className="mt-1 text-muted">{m.testsLead}</p>
        <ul className="mt-2 grid gap-2">
          {tests.map((x, i) => {
            const met = scoreMet(x.required, x.current);
            return (
              <li key={i} className="grid grid-cols-[minmax(0,1fr)_4.5rem_4.5rem_auto_auto] items-center gap-2">
                <input aria-label={m.testName} className={cell} value={x.test} maxLength={40} placeholder="IELTS" onChange={(e) => edit(setTests, i, { test: e.target.value })} />
                <input aria-label={m.testRequired} className={cell} value={x.required} maxLength={20} placeholder={m.testRequired} onChange={(e) => edit(setTests, i, { required: e.target.value })} />
                <input aria-label={m.testCurrent} className={cell} value={x.current} maxLength={20} placeholder={m.testCurrent} onChange={(e) => edit(setTests, i, { current: e.target.value })} />
                <input aria-label={m.testDate} type="date" className={`${cell} !w-auto`} value={x.date} onChange={(e) => edit(setTests, i, { date: e.target.value })} />
                <button type="button" className="btn btn-ghost btn-sm !px-2" aria-label={fmt(m.remove, { name: x.test || m.testName })} onClick={() => { setTests((xs) => xs.filter((_, j) => j !== i)); setDirty(true); }}>
                  <Trash2 size={14} aria-hidden="true" />
                </button>
                {met !== null && <p className={`col-span-full -mt-1 text-[0.75rem] ${met ? "text-success" : "text-saffron"}`}>{met ? m.testMet : fmt(m.testGap, { required: x.required })}</p>}
              </li>
            );
          })}
        </ul>
        {tests.length < 10 && (
          <button type="button" className="btn btn-ghost btn-sm mt-1" onClick={() => setTests((xs) => [...xs, { test: "", required: "", current: "", date: "" }])}>
            <Plus size={14} aria-hidden="true" /> {m.addTest}
          </button>
        )}
      </fieldset>

      <div>
        <button type="button" className="btn btn-secondary btn-sm" disabled={pending || !dirty} aria-busy={pending} onClick={save}>
          {!dirty && <Check size={14} aria-hidden="true" />} {m.save}
        </button>
      </div>
    </div>
  );
}
