"use client";

import Link from "next/link";
import { useActionState } from "react";
import { useT } from "@/lib/i18n/client";
import { joinWaitlist, type AuthResult } from "@/app/actions/account";

/** Shown instead of the sign-up form when the account cap is reached. */
export function Waitlist() {
  const { t } = useT();
  const A = t.auth2;
  const [state, action, pending] = useActionState<AuthResult, FormData>(joinWaitlist, null);
  if (state?.ok)
    return (
      <p role="status" className="rounded-lg bg-surface-2 px-3 py-2 text-sm">
        {A.signup.waitlistDone}
      </p>
    );
  return (
    <form action={action} className="space-y-4">
      {state?.error && (
        <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          {A.errors[state.error]}
        </p>
      )}
      <div>
        <label className="label" htmlFor="wait-email">{A.email}</label>
        <input id="wait-email" name="email" type="email" required autoComplete="email" className="input" maxLength={254} />
      </div>
      <button type="submit" className="btn btn-primary btn-lg w-full" disabled={pending} aria-busy={pending}>
        {A.signup.waitlistSubmit}
      </button>
      <p className="text-center text-sm text-ink-2">
        {A.signup.haveAccount} <Link href="/login" className="font-semibold text-accent-text hover:underline">{A.signup.signin}</Link>
      </p>
    </form>
  );
}
