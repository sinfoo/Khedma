"use client";

import { useActionState, useState } from "react";
import { useT } from "@/lib/i18n/client";
import { regenerateRecovery, type AuthResult } from "@/app/actions/account";
import { RecoveryCode } from "./auth-form";

/** A new recovery code behind the password; shown once, like at sign-up. */
export function NewRecoveryForm() {
  const { t } = useT();
  const A = t.auth2.account;
  const [state, action, pending] = useActionState<AuthResult, FormData>(regenerateRecovery, null);
  const [closed, setClosed] = useState<string | null>(null);
  const shown = state?.recovery && state.recovery !== closed ? state.recovery : null;
  return (
    <section className="card mb-[18px] space-y-3 p-[18px]" aria-labelledby="recovery-h">
      <h2 id="recovery-h" className="text-base font-semibold">{A.recoveryTitle}</h2>
      {shown ? (
        <RecoveryCode code={shown} onDone={() => setClosed(shown)} />
      ) : (
        <form action={action} className="space-y-3">
          <p className="text-sm text-ink-2">{A.recoveryText}</p>
          {state?.error && (
            <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
              {t.auth2.errors[state.error]}
            </p>
          )}
          <div className="max-w-sm">
            <label className="label" htmlFor="rec-password">{A.current}</label>
            <input id="rec-password" name="password" type="password" required autoComplete="current-password" className="input" />
          </div>
          <button type="submit" className="btn btn-secondary" disabled={pending} aria-busy={pending}>
            {A.recoverySubmit}
          </button>
        </form>
      )}
    </section>
  );
}
