"use client";

import { useActionState } from "react";
import { useT } from "@/lib/i18n/client";
import { deleteAccount, type AuthResult } from "@/app/actions/account";

export function DeleteAccountForm() {
  const { t } = useT();
  const A = t.auth2.account;
  const [state, action, pending] = useActionState<AuthResult, FormData>(deleteAccount, null);
  return (
    <form action={action} className="card space-y-3 border-danger/40 p-[18px]" aria-labelledby="delete-h">
      <h2 id="delete-h" className="text-base font-semibold text-danger">{A.deleteTitle}</h2>
      <p className="text-sm text-ink-2">{A.deleteText}</p>
      {state?.error && (
        <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          {t.auth2.errors[state.error]}
        </p>
      )}
      <div className="max-w-sm">
        <label className="label" htmlFor="del-password">{A.deleteConfirm}</label>
        <input id="del-password" name="password" type="password" required autoComplete="current-password" className="input" />
      </div>
      <button type="submit" className="btn btn-danger" disabled={pending} aria-busy={pending}>
        {A.deleteSubmit}
      </button>
    </form>
  );
}
