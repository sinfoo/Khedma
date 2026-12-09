"use client";

import { useT } from "@/lib/i18n/client";
import { passwordScore } from "@/lib/password";

const TONE = ["bg-danger", "bg-saffron", "bg-accent", "bg-success"];

/** Four bars and a word under a new-password field. The server applies the same rule (score 0 is refused). */
export function PasswordMeter({ value, email = "", id }: { value: string; email?: string; id?: string }) {
  const { t } = useT();
  const S = t.auth2.strength;
  if (!value) return null;
  const score = passwordScore(value, email);
  return (
    <div id={id} className="mt-1.5 flex items-center gap-2" aria-live="polite">
      <span className="flex flex-1 gap-1" aria-hidden="true">
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className={`h-1 flex-1 rounded-full ${i <= score ? TONE[score] : "bg-surface-3"}`} />
        ))}
      </span>
      <span className={`text-xs ${score === 0 ? "text-danger" : "text-muted"}`}>
        {S.label}: {S.levels[score]}
      </span>
    </div>
  );
}
