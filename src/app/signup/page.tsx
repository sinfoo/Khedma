import type { Metadata } from "next";
import { getDict } from "@/lib/i18n/server";
import { HOSTED } from "@/lib/hosted";
import { authSecret, registrationsFull } from "@/lib/accounts";
import { formStamp } from "@/lib/auth";
import { AuthFrame } from "@/components/auth/auth-frame";
import { AuthForm } from "@/components/auth/auth-form";
import { Waitlist } from "@/components/auth/waitlist";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getDict();
  return { title: t.auth2.signup.meta, robots: { index: false } };
}

/** Online: the account cap reached, or not. A database hiccup shows the form; the action checks the cap again. */
function isFull(): boolean {
  try {
    return HOSTED && registrationsFull();
  } catch {
    return false;
  }
}

/** When the form was served, signed: sign-up refuses a form posted faster than a person types. */
const servedAt = () => (HOSTED ? formStamp(Date.now(), authSecret()) : "");

export default async function Page() {
  const { t } = await getDict();
  const P = t.auth2.signup;
  if (isFull())
    return (
      <AuthFrame title={P.fullTitle} lede={P.fullText}>
        <Waitlist />
      </AuthFrame>
    );
  return (
    <AuthFrame title={P.title} lede={P.lede}>
      <AuthForm mode="signup" stamp={servedAt()} />
    </AuthFrame>
  );
}
