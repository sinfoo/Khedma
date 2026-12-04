"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { Check, Copy } from "lucide-react";
import { useT } from "@/lib/i18n/client";
import { resetPassword, signIn, signUp, type AuthResult } from "@/app/actions/account";

const ACTIONS = { signin: signIn, signup: signUp, reset: resetPassword };

/** Sign-in, sign-up and reset share one form; sign-up and reset end on the recovery code. */
export function AuthForm({ mode }: { mode: keyof typeof ACTIONS }) {
  const { t } = useT();
  const A = t.auth2;
  const [state, action, pending] = useActionState<AuthResult, FormData>(ACTIONS[mode], null);
  // Controlled: React resets a form after its action runs, and a wrong password must not cost the address too.
  const [email, setEmail] = useState("");
  if (state?.recovery) return <RecoveryCode code={state.recovery} />;
  const err = state?.error ? A.errors[state.error] : null;
  const submit = mode === "signin" ? A.signin.submit : mode === "signup" ? A.signup.submit : A.reset.submit;
  return (
    <form action={action} className="space-y-4" noValidate={false}>
      {err && (
        <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          {err}
        </p>
      )}
      <div>
        <label className="label" htmlFor="auth-email">{A.email}</label>
        <input id="auth-email" name="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete={mode === "signup" ? "email" : "username"} className="input" maxLength={254} />
      </div>
      {mode === "reset" && (
        <div>
          <label className="label" htmlFor="auth-code">{A.code}</label>
          <input id="auth-code" name="code" required autoComplete="one-time-code" className="input mono uppercase" aria-describedby="auth-code-hint" maxLength={24} />
          <p id="auth-code-hint" className="hint mt-1">{A.codeHint}</p>
        </div>
      )}
      <div>
        <label className="label" htmlFor="auth-password">{mode === "reset" ? A.newPassword : A.password}</label>
        <input
          id="auth-password"
          name="password"
          type="password"
          required
          minLength={mode === "signin" ? undefined : 10}
          maxLength={256}
          autoComplete={mode === "signin" ? "current-password" : "new-password"}
          className="input"
          aria-describedby={mode === "signin" ? undefined : "auth-password-hint"}
        />
        {mode !== "signin" && <p id="auth-password-hint" className="hint mt-1">{A.passwordHint}</p>}
      </div>
      <button type="submit" className="btn btn-primary btn-lg w-full" disabled={pending} aria-busy={pending}>
        {submit}
      </button>
      <div className="space-y-1 text-center text-sm text-ink-2">
        {mode === "signin" && (
          <>
            <p>
              {A.signin.noAccount} <Link href="/signup" className="font-semibold text-accent-text hover:underline">{A.signin.create}</Link>
            </p>
            <p>
              <Link href="/reset" className="font-semibold text-accent-text hover:underline">{A.signin.forgot}</Link>
            </p>
          </>
        )}
        {mode === "signup" && (
          <p>
            {A.signup.haveAccount} <Link href="/login" className="font-semibold text-accent-text hover:underline">{A.signup.signin}</Link>
          </p>
        )}
        {mode === "reset" && (
          <p>
            <Link href="/login" className="font-semibold text-accent-text hover:underline">{A.reset.back}</Link>
          </p>
        )}
      </div>
    </form>
  );
}

function RecoveryCode({ code }: { code: string }) {
  const { t } = useT();
  const C = t.auth2.code2;
  const [copied, setCopied] = useState(false);
  return (
    <div className="space-y-4" role="status">
      <h2 className="text-xl font-semibold">{C.title}</h2>
      <p className="text-ink-2">{C.text}</p>
      <div className="flex items-center gap-2 rounded-xl border border-line bg-surface-2 p-3">
        <code className="mono flex-1 select-all text-center text-lg tracking-wider">{code}</code>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => navigator.clipboard.writeText(code).then(() => setCopied(true), () => {})}
        >
          {copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />} {copied ? C.copied : C.copy}
        </button>
      </div>
      {/* A full load, so the app renders with the new session cookie. */}
      <a href="/app" className="btn btn-primary btn-lg w-full">{C.saved}</a>
    </div>
  );
}
