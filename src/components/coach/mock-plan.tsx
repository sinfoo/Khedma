"use client";

import { useTransition } from "react";
import { CalendarPlus, Loader2 } from "lucide-react";
import { useT } from "@/lib/i18n/client";
import { useToast } from "@/components/kit/toast";
import { scheduleMock } from "@/app/app/coach/actions";

/** Plan a mock interview: one reminder at the chosen time, tied to an application when one is picked. */
export function MockPlan({ apps, planned }: { apps: { id: number; title: string; company: string }[]; planned: { id: number; title: string; due_at: string }[] }) {
  const { t } = useT();
  const m = t.coach2.more.mock;
  const toast = useToast();
  const [pending, start] = useTransition();
  return (
    <section className="card p-4" aria-labelledby="mock-h">
      <h2 id="mock-h" className="card-title text-[0.9rem]">{m.title}</h2>
      <p className="mt-1 text-sm text-muted">{m.lead}</p>
      <form
        className="mt-3 grid gap-2 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:items-end"
        onSubmit={(e) => {
          e.preventDefault();
          const form = e.currentTarget;
          const fd = new FormData(form);
          start(async () => {
            const r = await scheduleMock(String(fd.get("when") ?? ""), Number(fd.get("app")) || null);
            if (r.ok) {
              toast.success(m.added);
              form.reset();
            } else toast.error(t.common.error);
          });
        }}
      >
        <label className="grid gap-1 text-xs font-medium">
          {m.when}
          <input name="when" type="datetime-local" required className="input !h-9 !py-0 text-sm" />
        </label>
        <label className="grid min-w-0 gap-1 text-xs font-medium">
          {m.app}
          <select name="app" className="input !h-9 !py-0 text-sm" defaultValue="">
            <option value="">{m.none}</option>
            {apps.map((a) => (
              <option key={a.id} value={a.id}>{`${a.title} · ${a.company}`}</option>
            ))}
          </select>
        </label>
        <button type="submit" className="btn btn-secondary btn-sm h-9" disabled={pending}>
          {pending ? <Loader2 size={14} className="animate-spin" aria-hidden="true" /> : <CalendarPlus size={14} aria-hidden="true" />} {m.add}
        </button>
      </form>
      <h3 className="mt-4 text-xs font-semibold text-muted">{m.upcoming}</h3>
      {planned.length ? (
        <ul className="mt-1.5 grid gap-1 text-sm">
          {planned.map((r) => (
            <li key={r.id} className="flex gap-2">
              <span className="mono shrink-0 text-muted">{r.due_at.replace("T", " ")}</span>
              <span className="min-w-0 truncate">{r.title}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-1 text-sm text-muted">{m.empty}</p>
      )}
    </section>
  );
}
