import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LogOut } from "lucide-react";
import { getDict } from "@/lib/i18n/server";
import { HOSTED } from "@/lib/hosted";
import { accountInfo, signOut, signOutEverywhere } from "@/app/actions/account";
import { ChangePasswordForm } from "@/components/auth/change-password";
import { DeleteAccountForm } from "@/components/auth/delete-account";
import { NewRecoveryForm } from "@/components/auth/new-recovery";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getDict();
  return { title: t.auth2.account.meta };
}

/** Online only: who is signed in, recent activity, password and recovery code, sign out, delete the account. */
export default async function AccountPage() {
  if (!HOSTED) notFound();
  const [{ t, locale }, info] = await Promise.all([getDict(), accountInfo()]);
  if (!info) notFound();
  const A = t.auth2.account;
  const when = new Intl.DateTimeFormat(locale === "fr" ? "fr-FR" : "en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Tunis" });
  return (
    <>
      <header className="mb-[18px] rise">
        <h1 className="text-[1.75rem] leading-[1.1] tracking-[-0.025em] sm:text-[2rem]">{A.title}</h1>
        <p className="mt-1.5 text-ink-2">
          {A.signedInAs} <strong className="text-ink">{info.email}</strong>
        </p>
      </header>
      <div className="mb-[18px] flex flex-wrap gap-2">
        <form action={signOut}>
          <button type="submit" className="btn btn-secondary">
            <LogOut size={16} aria-hidden="true" /> {A.signout}
          </button>
        </form>
        <form action={signOutEverywhere}>
          <button type="submit" className="btn btn-ghost">{A.signoutAll}</button>
        </form>
      </div>
      <section className="card mb-[18px] p-[18px]" aria-labelledby="history-h">
        <h2 id="history-h" className="text-base font-semibold">{A.historyTitle}</h2>
        <p className="mt-1 text-sm text-ink-2">{A.historyText}</p>
        {info.history.length === 0 ? (
          <p className="mt-3 text-sm text-muted">{A.historyEmpty}</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs text-muted">
                <tr>
                  <th scope="col" className="py-1.5 pr-3 font-medium">{A.historyWhen}</th>
                  <th scope="col" className="py-1.5 pr-3 font-medium">{A.historyWhat}</th>
                  <th scope="col" className="py-1.5 font-medium">{A.historyDevice}</th>
                </tr>
              </thead>
              <tbody>
                {info.history.map((h, i) => (
                  <tr key={`${h.at}-${i}`} className="border-t border-line">
                    <td className="tabular whitespace-nowrap py-1.5 pr-3">{when.format(h.at)}</td>
                    <td className="py-1.5 pr-3">{A.historyKinds[h.kind] ?? h.kind}</td>
                    <td className="py-1.5 text-muted">{h.device || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <ChangePasswordForm email={info.email} />
      <NewRecoveryForm />
      <DeleteAccountForm email={info.email} />
    </>
  );
}
