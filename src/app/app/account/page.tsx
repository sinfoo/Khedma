import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LogOut } from "lucide-react";
import { getDict } from "@/lib/i18n/server";
import { HOSTED } from "@/lib/hosted";
import { accountEmail, signOut } from "@/app/actions/account";
import { DeleteAccountForm } from "@/components/auth/delete-account";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getDict();
  return { title: t.auth2.account.meta };
}

/** Online only: who is signed in, sign out, delete the account. */
export default async function AccountPage() {
  if (!HOSTED) notFound();
  const [{ t }, email] = await Promise.all([getDict(), accountEmail()]);
  const A = t.auth2.account;
  return (
    <>
      <header className="mb-[18px] rise">
        <h1 className="text-[1.75rem] leading-[1.1] tracking-[-0.025em] sm:text-[2rem]">{A.title}</h1>
        <p className="mt-1.5 text-ink-2">
          {A.signedInAs} <strong className="text-ink">{email}</strong>
        </p>
      </header>
      <form action={signOut} className="mb-[18px]">
        <button type="submit" className="btn btn-secondary">
          <LogOut size={16} aria-hidden="true" /> {A.signout}
        </button>
      </form>
      <DeleteAccountForm />
    </>
  );
}
