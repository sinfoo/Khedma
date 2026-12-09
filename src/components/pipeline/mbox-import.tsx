"use client";

import { useState, useTransition } from "react";
import { Inbox, Loader2 } from "lucide-react";
import { useT } from "@/lib/i18n/client";
import { fmt } from "@/lib/i18n/dict";
import { useToast } from "@/components/kit/toast";
import { MAX_MBOX_BYTES, parseMbox } from "@/lib/apps/mail";
import { confirmations, type Confirmation } from "@/lib/apps/mbox-import";
import { importConfirmations } from "@/app/actions/applications";

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ");

/** Past applications from a mailbox export: parsed in the browser, only the ticked confirmations are sent. */
export function MboxImport({ tracked }: { tracked: string[] }) {
  const { t, locale } = useT();
  const m = t.apps2.more.mbox;
  const toast = useToast();
  const [found, setFound] = useState<Confirmation[] | null>(null);
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [reading, setReading] = useState(false);
  const [pending, start] = useTransition();
  const known = new Set(tracked.map(fold));
  const isKnown = (c: Confirmation) => known.has(fold(`${c.company}|${c.title}`));

  const load = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > MAX_MBOX_BYTES) return toast.error(m.tooBig);
    setReading(true);
    try {
      const list = confirmations(await parseMbox(await file.arrayBuffer(), 500));
      setFound(list);
      setPicked(new Set(list.flatMap((c, i) => (isKnown(c) ? [] : [i]))));
    } catch {
      toast.error(m.unreadable);
    } finally {
      setReading(false);
    }
  };

  const submit = () =>
    start(async () => {
      const items = (found ?? []).filter((_, i) => picked.has(i)).map(({ company, title, date }) => ({ company, title, date }));
      const r = await importConfirmations(items);
      if (!r.ok) return toast.error(t.common.error);
      toast.success(fmt(m.added, { n: r.added }));
      setFound(null);
    });

  return (
    <details className="card mb-4 px-4 py-3">
      <summary className="flex cursor-pointer items-center gap-2 text-sm font-semibold">
        <Inbox size={15} aria-hidden="true" className="text-accent-text" /> {m.title}
      </summary>
      <p className="mt-2 max-w-[75ch] text-sm text-muted">{m.lead}</p>
      <label className="btn btn-outline btn-sm mt-3 cursor-pointer">
        {reading ? <Loader2 size={14} className="animate-spin" aria-hidden="true" /> : null} {reading ? m.reading : m.pick}
        <input type="file" accept=".mbox,application/mbox" className="sr-only" onChange={(e) => load(e.target.files?.[0])} disabled={reading} />
      </label>
      {found && (
        <div className="mt-3" aria-live="polite">
          <p className="text-sm">{found.length ? fmt(m.found, { n: found.length }) : m.none}</p>
          {found.length > 0 && (
            <>
              <ul className="mt-2 grid gap-1.5">
                {found.map((c, i) => (
                  <li key={i}>
                    <label className="flex flex-wrap items-baseline gap-x-2 text-sm">
                      <input
                        type="checkbox"
                        checked={picked.has(i)}
                        onChange={(e) => setPicked((p) => { const n = new Set(p); if (e.target.checked) n.add(i); else n.delete(i); return n; })}
                      />
                      <span className="font-semibold">{c.company}</span>
                      <span>{c.title || m.untitled}</span>
                      <span className="text-xs text-muted">{new Date(c.date).toLocaleDateString(locale === "fr" ? "fr-FR" : "en-GB")}</span>
                      {isKnown(c) && <span className="chip !py-0 text-xs">{m.tracked}</span>}
                    </label>
                  </li>
                ))}
              </ul>
              <button type="button" className="btn btn-primary btn-sm mt-3" disabled={pending || picked.size === 0} onClick={submit}>
                {pending && <Loader2 size={14} className="animate-spin" aria-hidden="true" />} {fmt(m.add, { n: picked.size })}
              </button>
            </>
          )}
        </div>
      )}
    </details>
  );
}
