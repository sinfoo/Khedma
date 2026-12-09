"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { Check, Copy, Download, Eye, EyeOff } from "lucide-react";
import { useT } from "@/lib/i18n/client";
import { resetPassword, signIn, signUp, type AuthResult } from "@/app/actions/account";
import { PasswordMeter } from "./password-meter";

const ACTIONS = { signin: signIn, signup: signUp, reset: resetPassword };

/**
 * Sign-in, sign-up and reset share one form; sign-up and reset end on the recovery code. `stamp` (sign-up) is the
 * signed time the page was served, for the time-to-submit check.
 */
export function AuthForm({ mode, stamp = "" }: { mode: keyof typeof ACTIONS; stamp?: string }) {
  const { t } = useT();
  const A = t.auth2;
  const [state, action, pending] = useActionState<AuthResult, FormData>(ACTIONS[mode], null);
  // Controlled: React resets a form after its action runs, and a wrong password must not cost the address too.
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  // A new account goes on to the welcome wizard; a reset account back to the app.
  if (state?.recovery) return <RecoveryCode code={state.recovery} next={mode === "signup" ? "/app/welcome" : "/app"} />;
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
      {mode === "signup" && <input type="hidden" name="ts" value={stamp} />}
      {mode === "signup" && (
        <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
          <label htmlFor="auth-website">Website</label>
          <input id="auth-website" name="website" tabIndex={-1} autoComplete="off" />
        </div>
      )}
      {mode === "reset" && (
        <div>
          <label className="label" htmlFor="auth-code">{A.code}</label>
          <input id="auth-code" name="code" required autoComplete="one-time-code" className="input mono uppercase" aria-describedby="auth-code-hint" maxLength={24} />
          <p id="auth-code-hint" className="hint mt-1">{A.codeHint}</p>
        </div>
      )}
      <div>
        <label className="label" htmlFor="auth-password">{mode === "reset" ? A.newPassword : A.password}</label>
        <div className="relative">
        <input
          id="auth-password"
          name="password"
          type={show ? "text" : "password"}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          minLength={mode === "signin" ? undefined : 10}
          maxLength={256}
          autoComplete={mode === "signin" ? "current-password" : "new-password"}
          className="input"
          aria-describedby={mode === "signin" ? undefined : "auth-password-hint"}
          style={{ paddingRight: "2.75rem" }}
        />
        <button
          type="button"
          className="absolute inset-y-0 right-0 grid w-11 place-items-center text-muted hover:text-ink"
          onClick={() => setShow((v) => !v)}
          aria-label={show ? A.hidePassword : A.showPassword}
          aria-pressed={show}
        >
          {show ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
        </button>
        </div>
        {mode !== "signin" && (
          <>
            <PasswordMeter value={password} email={email} />
            <p id="auth-password-hint" className="hint mt-1">{A.passwordHint}</p>
          </>
        )}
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

/** The code, shown once. `next` is where the button leads; without it (account page) the button calls `onDone`. */
export function RecoveryCode({ code, next, onDone }: { code: string; next?: string; onDone?: () => void }) {
  const { t } = useT();
  const C = t.auth2.code2;
  const [copied, setCopied] = useState(false);
  const [kept, setKept] = useState(false);
  const download = () => {
    const url = URL.createObjectURL(new Blob([`${C.fileText}

${code}
`], { type: "text/plain" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: "khedma-recovery-code.txt" });
    a.click();
    URL.revokeObjectURL(url);
  };
  return (
    <div className="space-y-4" role="status">
      <h2 className="text-xl font-semibold">{C.title}</h2>
      <p className="text-ink-2">{C.text}</p>
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-surface-2 p-3">
        <code className="mono min-w-[12rem] flex-1 select-all text-center text-lg tracking-wider">{code}</code>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => navigator.clipboard.writeText(code).then(() => setCopied(true), () => {})}
        >
          {copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />} {copied ? C.copied : C.copy}
        </button>
        <button type="button" className="btn btn-secondary btn-sm" onClick={download}>
          <Download size={16} aria-hidden="true" /> {C.download}
        </button>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={kept} onChange={(e) => setKept(e.target.checked)} />
        {C.confirm}
      </label>
      {/* A full load, so the app renders with the new session cookie. Disabled until the code is kept. */}
      {kept && next ? (
        <a href={next} className="btn btn-primary btn-lg w-full">{next === "/app/welcome" ? C.savedSetup : C.saved}</a>
      ) : (
        <button type="button" className="btn btn-primary btn-lg w-full" disabled={!kept} onClick={onDone}>
          {next === "/app/welcome" ? C.savedSetup : next ? C.saved : C.done}
        </button>
      )}
    </div>
  );
}
