"use client";

import { useState } from "react";
import { Check, Copy, ExternalLink } from "lucide-react";
import { useT } from "@/lib/i18n/client";
import { Section } from "@/components/kit";

const HN_HIRING_THREADS = "https://news.ycombinator.com/submitted?id=whoishiring";

/** Ready-to-paste reply for Hacker News' "Who wants to be hired?" thread, editable before copying. */
export function HiredPost({ post }: { post: string }) {
  const { t } = useT();
  const h = t.sources2.hiredPost;
  const [text, setText] = useState(post);
  const [copied, setCopied] = useState(false);
  return (
    <Section id="hired-post" title={h.title} i={4}>
      <p className="text-sm text-ink-2">{h.lead}</p>
      <label htmlFor="hired-post-text" className="sr-only">{h.title}</label>
      <textarea id="hired-post-text" className="input mono mt-3 min-h-40 w-full text-xs" value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} />
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() =>
            navigator.clipboard.writeText(text).then(() => {
              setCopied(true);
              setTimeout(() => setCopied(false), 2000);
            })
          }
        >
          {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />} {copied ? h.copied : h.copy}
        </button>
        <a href={HN_HIRING_THREADS} target="_blank" rel="noopener noreferrer" className="btn btn-ghost btn-sm">
          <ExternalLink size={14} aria-hidden="true" /> {h.open}
        </a>
        <span className="sr-only" aria-live="polite">{copied ? h.copied : ""}</span>
      </div>
      <p className="hint">{h.hint}</p>
    </Section>
  );
}
