"use client";

import { useActionState } from "react";
import { useT } from "@/lib/i18n/client";
import { changePassword, type AuthResult } from "@/app/actions/account";

export function ChangePasswordForm() {
  const { t } = useT();
  const A = t.auth2.account;
  const [state, action, pending] = useActionState<AuthResult, FormData>(changePassword, null);
  return (
    <form action={action} className="card mb-[18px] space-y-3 p-[18px]" aria-labelledby="change-h">
      <h2 id="change-h" className="text-base font-semibold">{A.changeTitle}</h2>
      <p className="text-sm text-ink-2">{A.changeText}</p>
      {state?.error && (
        <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          {t.auth2.errors[state.error]}
        </p>
      )}
      {state?.ok && (
        <p role="status" className="rounded-lg bg-surface-2 px-3 py-2 text-sm">
          {A.changed}
        </p>
      )}
      <div className="grid max-w-xl gap-3 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="cur-password">{A.current}</label>
          <input id="cur-password" name="current" type="password" required autoComplete="current-password" className="input" />
        </div>
        <div>
          <label className="label" htmlFor="new-password">{t.auth2.newPassword}</label>
          <input id="new-password" name="password" type="password" required minLength={10} autoComplete="new-password" className="input" aria-describedby="new-password-hint" />
          <p id="new-password-hint" className="mt-1 text-xs text-muted">{t.auth2.passwordHint}</p>
        </div>
      </div>
      <button type="submit" className="btn btn-primary" disabled={pending} aria-busy={pending}>
        {A.changeSubmit}
      </button>
    </form>
  );
}
