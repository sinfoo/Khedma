"use client";

import { useActionState } from "react";
import { Download } from "lucide-react";
import { useT } from "@/lib/i18n/client";
import { deleteAccount, type AuthResult } from "@/app/actions/account";

/** What goes, a backup first, then the e-mail typed out and the password. The server checks both. */
export function DeleteAccountForm({ email }: { email: string }) {
  const { t } = useT();
  const A = t.auth2.account;
  const [state, action, pending] = useActionState<AuthResult, FormData>(deleteAccount, null);
  return (
    <form action={action} className="card space-y-3 border-danger/40 p-[18px]" aria-labelledby="delete-h">
      <h2 id="delete-h" className="text-base font-semibold text-danger">{A.deleteTitle}</h2>
      <p className="text-sm text-ink-2">{A.deleteText}</p>
      <ul className="list-disc space-y-0.5 pl-5 text-sm text-ink-2">
        {A.deleteWhat.map((w) => (
          <li key={w}>{w}</li>
        ))}
      </ul>
      <div>
        <a href="/api/backup/export" download className="btn btn-outline btn-sm" aria-describedby="del-export-hint">
          <Download size={14} aria-hidden="true" /> {A.deleteExport}
        </a>
        <p id="del-export-hint" className="mt-1 text-xs text-muted">{A.deleteExportHint}</p>
      </div>
      {state?.error && (
        <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          {t.auth2.errors[state.error]}
        </p>
      )}
      <div className="grid max-w-xl gap-3 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="del-email">{A.deleteEmail}</label>
          {/* Typed by hand: autofill would defeat the point of the check. */}
          <input id="del-email" name="email" type="email" required autoComplete="off" spellCheck={false} className="input" placeholder={email} />
        </div>
        <div>
          <label className="label" htmlFor="del-password">{A.deleteConfirm}</label>
          <input id="del-password" name="password" type="password" required autoComplete="current-password" className="input" />
        </div>
      </div>
      <button type="submit" className="btn btn-danger" disabled={pending} aria-busy={pending}>
        {A.deleteSubmit}
      </button>
    </form>
  );
}
