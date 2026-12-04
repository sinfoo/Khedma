import type { Metadata } from "next";
import { getDict } from "@/lib/i18n/server";
import { AuthFrame } from "@/components/auth/auth-frame";
import { AuthForm } from "@/components/auth/auth-form";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getDict();
  return { title: t.auth2.signup.meta, robots: { index: false } };
}

export default async function Page() {
  const { t } = await getDict();
  const P = t.auth2.signup;
  return (
    <AuthFrame title={P.title} lede={P.lede}>
      <AuthForm mode="signup" />
    </AuthFrame>
  );
}
