"use client";

import { useOptimistic, useTransition } from "react";
import { Check, ClipboardCopy, PlayCircle } from "lucide-react";
import { useT } from "@/lib/i18n/client";
import { useToast } from "@/components/kit/toast";
import { setCourseProgress } from "@/app/app/learn/actions";
import type { CertKind } from "@/lib/learn/model";

type Status = "started" | "done" | null;
type C = { url: string; title: string; provider: string; cert: CertKind };

/** "Started" and "Done" on a course card: pressing the current one clears it. */
export function CourseProgress({ c, status }: { c: C; status: Status }) {
  const { t } = useT();
  const m = t.learn2.mine;
  const toast = useToast();
  const [, start] = useTransition();
  const [cur, setCur] = useOptimistic(status);
  const set = (s: Status) =>
    start(async () => {
      setCur(s);
      const r = await setCourseProgress(c, s);
      if (!r.ok) toast.error(t.common.error);
    });
  return (
    <div className="flex gap-1.5" role="group" aria-label={m.progress}>
      {(["started", "done"] as const).map((s) => (
        <button key={s} type="button" aria-pressed={cur === s} className={`chip min-h-7 !px-2.5 ${cur === s ? (s === "done" ? "chip-success" : "chip-accent") : "hover:border-line-strong"}`} onClick={() => set(cur === s ? null : s)}>
          {s === "done" ? <Check size={12} aria-hidden="true" /> : <PlayCircle size={12} aria-hidden="true" />} {m[s]}
        </button>
      ))}
    </div>
  );
}

/** A finished course with a certificate, as one CV line on the clipboard; the CV editor is one click away. */
export function CopyCvLine({ line }: { line: string }) {
  const { t } = useT();
  const toast = useToast();
  return (
    <button
      type="button"
      className="btn btn-ghost btn-sm"
      onClick={() => navigator.clipboard.writeText(line).then(() => toast.success(t.learn2.mine.copied, line), () => toast.error(t.common.error))}
    >
      <ClipboardCopy size={14} aria-hidden="true" /> {t.learn2.mine.addToCv}
    </button>
  );
}
