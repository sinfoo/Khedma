"use client";

import { useActionState, useState } from "react";
import { useT } from "@/lib/i18n/client";
import { changePassword, type AuthResult } from "@/app/actions/account";
import { PasswordMeter } from "./password-meter";

export function ChangePasswordForm({ email }: { email: string }) {
  const { t } = useT();
  const A = t.auth2.account;
  const [state, action, pending] = useActionState<AuthResult, FormData>(changePassword, null);
  const [next, setNext] = useState("");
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
      {/* The account's address, so password managers file the new password under the right login. */}
      <input type="email" name="username" value={email} autoComplete="username" readOnly hidden />
      <div className="grid max-w-xl gap-3 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="cur-password">{A.current}</label>
          <input id="cur-password" name="current" type="password" required autoComplete="current-password" className="input" />
        </div>
        <div>
          <label className="label" htmlFor="new-password">{t.auth2.newPassword}</label>
          <input
            id="new-password"
            name="password"
            type="password"
            required
            minLength={10}
            maxLength={256}
            autoComplete="new-password"
            className="input"
            aria-describedby="new-password-hint"
            value={next}
            onChange={(e) => setNext(e.target.value)}
          />
          <PasswordMeter value={next} email={email} />
          <p id="new-password-hint" className="mt-1 text-xs text-muted">{t.auth2.passwordHint}</p>
        </div>
      </div>
      <button type="submit" className="btn btn-primary" disabled={pending} aria-busy={pending}>
        {A.changeSubmit}
      </button>
    </form>
  );
}
