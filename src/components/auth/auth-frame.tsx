import Link from "next/link";
import { getDict } from "@/lib/i18n/server";
import { Wordmark } from "@/components/logo";
import { LangToggle } from "@/components/prefs-toggles";
import s from "@/components/landing/styles";

/** The account pages' frame: the landing's night sky, a centred card. */
export async function AuthFrame({ title, lede, children }: { title: string; lede?: string; children: React.ReactNode }) {
  const { t } = await getDict();
  return (
    <div className={`${s.night} ${s.sky} relative flex flex-1 flex-col overflow-hidden`}>
      <div className="pattern pattern-fade" aria-hidden="true" />
      <header className="relative mx-auto flex w-full max-w-6xl items-center px-4 py-5 sm:px-6">
        <Link href="/" aria-label={t.landing2.nav.home} className="inline-block rounded-md">
          <Wordmark />
        </Link>
        <div className="ml-auto">
          <LangToggle />
        </div>
      </header>
      <main id="main" className="relative grid flex-1 place-items-center px-4 pb-20 pt-4 sm:px-6">
        <div className="card w-full max-w-md p-6 sm:p-8">
          <h1 className="text-[clamp(1.6rem,4vw,2rem)] leading-tight">{title}</h1>
          {lede && <p className="mt-2 text-ink-2">{lede}</p>}
          <div className="mt-6">{children}</div>
        </div>
      </main>
    </div>
  );
}
