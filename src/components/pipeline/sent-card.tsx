// Server-safe: the CV or letter exactly as it was sent, and what changed in it since.
import { Send } from "lucide-react";
import { fmt, type Dict } from "@/lib/i18n/dict";
import type { Locale } from "@/lib/types";
import { diffLines } from "./diff";
import { shortDate } from "./format";

export function SentCard({ sent, current, at, t, locale }: { sent: string; current: string; at: string; t: Dict; locale: Locale }) {
  const m = t.apps2.more.sent;
  const changes = diffLines(sent, current).filter((o) => o.type !== "same");
  return (
    <section className="card p-4 text-sm" aria-labelledby="sent-h">
      <h2 id="sent-h" className="card-title flex items-center gap-2 text-[0.9rem]">
        <Send size={14} aria-hidden="true" /> {fmt(m.title, { date: shortDate(at, locale) })}
      </h2>
      <p className="mt-1 text-muted">{!sent.trim() ? m.none : changes.length ? fmt(m.changed, { n: changes.length }) : m.same}</p>
      {changes.length > 0 && sent.trim() && (
        <details className="mt-2">
          <summary className="cursor-pointer font-semibold text-accent-text">{m.showDiff}</summary>
          <ul className="mt-2 max-h-64 overflow-auto rounded-lg border border-line p-2 font-mono text-[0.72rem] leading-relaxed">
            {changes.slice(0, 80).map((o, i) => (
              <li key={i} className={o.type === "add" ? "text-success" : "text-danger line-through"}>
                <span className="sr-only">{o.type === "add" ? m.added : m.removed}: </span>
                {o.type === "add" ? "+ " : "− "}
                {o.text}
              </li>
            ))}
          </ul>
        </details>
      )}
      {sent.trim() && (
        <details className="mt-2">
          <summary className="cursor-pointer font-semibold text-accent-text">{m.show}</summary>
          <pre className="mt-2 max-h-80 overflow-auto whitespace-pre-wrap rounded-lg bg-surface-2 p-2.5 text-[0.75rem]">{sent}</pre>
        </details>
      )}
    </section>
  );
}
