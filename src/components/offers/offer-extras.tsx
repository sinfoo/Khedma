"use client";

import { useState, useTransition } from "react";
import { Flag, Share2 } from "lucide-react";
import { useT } from "@/lib/i18n/client";
import { useToast } from "@/components/kit/toast";
import { Dialog } from "@/components/kit/dialog";
import { JOB_TYPES, type JobType } from "@/lib/types";
import { reportOffer, saveOfferNote, type ReportReason } from "@/app/app/jobs/actions";
import { CopyButton } from "./offer-actions";

/** A private note on the offer, saved when the field loses focus. */
export function NoteCard({ id, note }: { id: number; note: string }) {
  const { t } = useT();
  const x = t.offers2.x;
  const toast = useToast();
  const [text, setText] = useState(note);
  const [saved, setSaved] = useState(note);
  return (
    <section className="card p-4 rise no-print" aria-labelledby="note-h">
      <label htmlFor="offer-note" id="note-h" className="card-title text-[0.9rem]">{x.note}</label>
      <textarea
        id="offer-note"
        rows={3}
        maxLength={4000}
        className="input mt-2.5 w-full text-sm"
        placeholder={x.notePh}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={async () => {
          if (text === saved) return;
          try {
            await saveOfferNote(id, text);
            setSaved(text);
            toast.success(x.noteSaved);
          } catch {
            toast.error(t.common.error);
          }
        }}
      />
    </section>
  );
}

/** Copy the offer as text, or send it on WhatsApp (wa.me opens the app with the text ready). */
export function ShareOffer({ text }: { text: string }) {
  const { t } = useT();
  const x = t.offers2.x;
  return (
    <div className="flex flex-wrap gap-2">
      <a href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer" className="btn btn-secondary btn-sm">
        <Share2 size={14} aria-hidden="true" /> {x.shareWa}
      </a>
      <CopyButton text={text} label={x.shareCopy} done={x.copied} />
    </div>
  );
}

/** Report a bad offer: a scam, an offer that is closed, or one filed under the wrong type. */
export function ReportOffer({ id, type }: { id: number; type: JobType }) {
  const { t } = useT();
  const x = t.offers2.x;
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<ReportReason>("closed");
  const [newType, setNewType] = useState<JobType>(type);
  const [pending, start] = useTransition();
  const choices: [ReportReason, string, string][] = [
    ["scam", x.reportScam, x.reportScamHint],
    ["closed", x.reportClosed, x.reportClosedHint],
    ["type", x.reportType, x.reportTypeHint],
  ];
  return (
    <>
      <button type="button" className="btn btn-ghost btn-sm text-muted" onClick={() => setOpen(true)}>
        <Flag size={14} aria-hidden="true" /> {x.report}
      </button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title={x.reportTitle}
        footer={
          <>
            <button type="button" className="btn btn-ghost" onClick={() => setOpen(false)}>{t.common.cancel}</button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={pending || (reason === "type" && newType === type)}
              aria-busy={pending}
              onClick={() =>
                start(async () => {
                  await reportOffer(id, reason, reason === "type" ? newType : undefined);
                  setOpen(false);
                  toast.success(x.reported);
                })
              }
            >
              {x.report}
            </button>
          </>
        }
      >
        <fieldset className="space-y-2">
          <legend className="sr-only">{x.reportTitle}</legend>
          {choices.map(([k, label, hint]) => (
            <label key={k} className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-line p-2.5 has-[:checked]:border-accent">
              <input type="radio" name="report" className="mt-1 accent-[var(--accent)]" checked={reason === k} onChange={() => setReason(k)} />
              <span>
                <span className="block text-sm font-semibold">{label}</span>
                <span className="block text-[0.78rem] text-muted">{hint}</span>
              </span>
            </label>
          ))}
          {reason === "type" && (
            <select className="input !w-auto text-sm" aria-label={x.reportType} value={newType} onChange={(e) => setNewType(e.target.value as JobType)}>
              {JOB_TYPES.map((ty) => (
                <option key={ty} value={ty}>{t.jobTypes[ty]}</option>
              ))}
            </select>
          )}
        </fieldset>
      </Dialog>
    </>
  );
}
