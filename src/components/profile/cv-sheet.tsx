"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Markdown } from "@/components/markdown";
import { hardBreaks } from "@/lib/ai/placeholders";
import { normalizeForAts, type Paper } from "@/lib/cv/export";
import { docStyleVars, MARGIN_MM, type DocStyle } from "@/lib/cv/doc-style";

/**
 * The CV exactly as the print page renders it (same `.doc-page` / `.doc-sheet tpl-*` CSS and tokens), so the studio,
 * the builder's preview, the browser print and the PDF all match. `fonts` holds the document font variables.
 */
export function CvSheet({ md, style, paper = "a4", fonts = "", id }: { md: string; style: DocStyle; paper?: Paper; fonts?: string; id?: string }) {
  const [mx, my] = MARGIN_MM[style.margins];
  const vars = {
    ...docStyleVars(style),
    "--doc-mx": `${mx}mm`,
    "--doc-my": `${my}mm`,
    width: paper === "letter" ? "215.9mm" : "210mm",
    "--doc-minh": paper === "letter" ? "279.4mm" : "297mm",
  } as CSSProperties;
  return (
    <div id={id} className={`doc-page ${fonts}`} style={vars}>
      <Markdown dates className={`doc-sheet tpl-${style.template}`}>{hardBreaks(normalizeForAts(md))}</Markdown>
    </div>
  );
}

/**
 * Shows a sheet scaled to the width of its column. Only a transform: the sheet keeps its paper size, so the
 * one-page fit measures the real page. `clip` cuts a thumbnail to that height in px.
 */
export function Zoom({ children, clip, className = "" }: { children: ReactNode; clip?: number; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [z, setZ] = useState<{ scale: number; height: number } | null>(null);
  useEffect(() => {
    const el = ref.current;
    const page = el?.firstElementChild as HTMLElement | null;
    if (!el || !page) return;
    const measure = () => {
      if (!page.offsetWidth) return; // hidden (an inactive tab): nothing to measure, and 0/0 would be NaN
      const scale = Math.min(1, el.clientWidth / page.offsetWidth);
      setZ({ scale, height: page.offsetHeight * scale });
    };
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    ro.observe(page);
    return () => ro.disconnect();
  }, []);
  return (
    <div ref={ref} className={`doc-zoom overflow-hidden ${className}`} style={{ height: clip ?? z?.height, ["--zoom" as string]: z?.scale ?? 0.2 }}>
      {children}
    </div>
  );
}
