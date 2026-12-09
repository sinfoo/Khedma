"use client";

import { useId, useMemo, useState } from "react";
import { fold } from "@/lib/sources/classify";

/** Options matching `q`, accent- and case-blind: those starting with it first, then those containing it. */
export function rankOptions(options: string[], q: string, max: number): string[] {
  const n = fold(q.trim());
  if (!n) return options.slice(0, max);
  const starts: string[] = [];
  const has: string[] = [];
  for (const o of options) {
    const f = fold(o);
    if (f.startsWith(n)) starts.push(o);
    else if (f.includes(n)) has.push(o);
    if (starts.length >= max) break;
  }
  return [...starts, ...has].slice(0, max);
}

type InputProps = Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "role" | "list">;

/**
 * Text field with a searchable list of suggestions (ARIA 1.2 combobox): typing filters, arrows move, Enter or a
 * click picks, Escape closes. Free text stays allowed; the list only helps. Replaces <datalist>, whose matching and
 * look differ per browser and which phones often hide. The list is positioned against the nearest `relative` parent.
 */
export function Combobox({
  value,
  onChange,
  options,
  onPick,
  max = 8,
  inputRef,
  ...input
}: InputProps & {
  value: string;
  onChange: (v: string) => void;
  options: string[];
  /** Called with the chosen option; defaults to putting it in the field. */
  onPick?: (v: string) => void;
  max?: number;
  inputRef?: React.Ref<HTMLInputElement>;
}) {
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const shown = useMemo(() => rankOptions(options, value, max), [options, value, max]);
  const expanded = open && shown.length > 0;
  const pick = (v: string) => {
    if (onPick) onPick(v);
    else onChange(v);
    setOpen(false);
    setActive(-1);
  };

  return (
    <>
      <input
        {...input}
        ref={inputRef}
        role="combobox"
        aria-expanded={expanded}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={expanded && active >= 0 ? `${listId}-${active}` : undefined}
        autoComplete="off"
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
          setOpen(true);
          setActive(-1);
        }}
        onFocus={(e) => {
          setOpen(true);
          input.onFocus?.(e);
        }}
        onBlur={(e) => {
          setOpen(false);
          input.onBlur?.(e);
        }}
        onKeyDown={(e) => {
          if (!e.nativeEvent.isComposing && expanded) {
            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
              e.preventDefault();
              const step = e.key === "ArrowDown" ? 1 : -1;
              setActive((a) => (step > 0 ? (a + 1) % shown.length : a <= 0 ? shown.length - 1 : a - 1));
              return;
            }
            if (e.key === "Enter" && active >= 0 && active < shown.length) {
              e.preventDefault();
              pick(shown[active]);
              return;
            }
            if (e.key === "Escape") {
              e.preventDefault();
              setOpen(false);
              return;
            }
          } else if (e.key === "ArrowDown" && shown.length) {
            e.preventDefault();
            setOpen(true);
            setActive(0);
            return;
          }
          input.onKeyDown?.(e);
        }}
      />
      {expanded && (
        <ul
          id={listId}
          role="listbox"
          className="absolute left-0 right-0 top-full z-30 mt-1 max-h-64 overflow-auto rounded-xl border border-line bg-surface p-1 shadow-lg"
        >
          {shown.map((o, i) => (
            <li
              key={o}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              // mousedown, not click: the field must not blur (and close the list) before the pick lands.
              onMouseDown={(e) => {
                e.preventDefault();
                pick(o);
              }}
              onMouseEnter={() => setActive(i)}
              className={`cursor-pointer truncate rounded-lg px-2.5 py-1.5 text-sm pointer-coarse:py-2.5 ${i === active ? "bg-accent-soft text-ink" : "text-ink-2"}`}
            >
              {o}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
