"use client";

import { useState, useSyncExternalStore, useTransition } from "react";
import Link from "next/link";
import { CalendarRange, EyeOff, Radar, X } from "lucide-react";
import { useT } from "@/lib/i18n/client";
import { fmt } from "@/lib/i18n/dict";
import { useToast } from "@/components/kit/toast";
import { excludeTitleWord } from "@/app/app/jobs/actions";

const read = (key: string) => {
  try {
    return localStorage.getItem(key) === "1";
  } catch {
    return false;
  }
};
const noop = () => () => {};

/** One dismissible hint above the list; dismissing it is remembered in this browser under `storeKey`. */
function Hint({ storeKey, icon, children }: { storeKey: string; icon: React.ReactNode; children: React.ReactNode }) {
  const { t } = useT();
  const stored = useSyncExternalStore(noop, () => read(storeKey), () => true);
  const [closed, setClosed] = useState(false);
  if (stored || closed) return null;
  return (
    <div className="card mb-3 flex flex-wrap items-center gap-x-3 gap-y-2 px-3.5 py-2.5 text-sm" role="note">
      <span className="text-accent-text" aria-hidden="true">{icon}</span>
      {children}
      <button
        type="button"
        className="btn btn-ghost btn-icon btn-sm ml-auto"
        aria-label={t.offers2.x.dismiss}
        onClick={() => {
          try {
            localStorage.setItem(storeKey, "1");
          } catch {
            /* storage blocked: hide for this visit only */
          }
          setClosed(true);
        }}
      >
        <X size={14} aria-hidden="true" />
      </button>
    </div>
  );
}

/** October to February: PFE calls come out, one click scans for them. */
export function PfeSeason({ year }: { year: number }) {
  const { t } = useT();
  const x = t.offers2.x;
  return (
    <Hint storeKey={`khedma:pfe-season-${year}`} icon={<CalendarRange size={16} />}>
      <span className="min-w-0 flex-1">
        <strong className="font-semibold">{x.pfeTitle}</strong> <span className="text-muted">{x.pfeBody}</span>
      </span>
      <Link href="/app/sources?scan=1&types=pfe" className="btn btn-saffron btn-sm">
        <Radar size={14} aria-hidden="true" /> {x.pfeScan}
      </Link>
    </Hint>
  );
}

/** "You set aside 4 offers with 'commercial'": leave the word out of future scans in one click. */
export function ExcludeSuggestion({ word, n }: { word: string; n: number }) {
  const { t } = useT();
  const x = t.offers2.x;
  const toast = useToast();
  const [pending, start] = useTransition();
  return (
    <Hint storeKey={`khedma:exclude-hint-${word}`} icon={<EyeOff size={16} />}>
      <span className="min-w-0 flex-1">{fmt(x.suggestTitle, { n, w: word })}</span>
      <button
        type="button"
        className="btn btn-outline btn-sm"
        disabled={pending}
        aria-busy={pending}
        onClick={() =>
          start(async () => {
            await excludeTitleWord(word);
            toast.success(fmt(x.suggestDone, { w: word }));
          })
        }
      >
        {fmt(x.suggestAction, { w: word })}
      </button>
    </Hint>
  );
}
