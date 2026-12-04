import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight, BookOpen } from "lucide-react";
import { getDict } from "@/lib/i18n/server";
import { Wordmark } from "@/components/logo";
import { GITHUB_URL } from "@/components/landing/chrome";
import { Door } from "@/components/landing/door";
import s from "@/components/landing/styles";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getDict();
  return { title: t.landing2.soon.metaTitle, robots: { index: false } };
}

/** Where "Open Khedma" leads on a public server while the online app is not open yet. Same frame as the 404 page. */
export default async function SoonPage() {
  const { t } = await getDict();
  const S = t.landing2.soon;
  return (
    <div className={`${s.night} ${s.sky} relative flex flex-1 flex-col overflow-hidden`}>
      <div className="pattern pattern-fade" aria-hidden="true" />
      <header className="relative mx-auto w-full max-w-6xl px-4 py-5 sm:px-6">
        <Link href="/" aria-label={t.landing2.nav.home} className="inline-block rounded-md">
          <Wordmark />
        </Link>
      </header>
      <main id="main" className="relative grid flex-1 place-items-center px-4 pb-20 pt-6 sm:px-6">
        <div className="grid max-w-3xl grid-cols-1 items-center gap-12 md:grid-cols-[auto_1fr] md:gap-16">
          <Door closed className="mx-auto w-40 sm:w-52" />
          <div className="text-center md:text-left">
            <p className="mono text-sm font-semibold uppercase tracking-[0.2em] text-saffron">{S.kicker}</p>
            <h1 className="mt-3 text-[clamp(2.4rem,6vw,4rem)] leading-[0.98]">{S.title}</h1>
            <p className="mt-4 text-lg text-ink-2">{S.text}</p>
            <div className="mt-8 flex flex-wrap justify-center gap-3 md:justify-start">
              <Link href="/guide" className="btn btn-primary btn-lg">
                <BookOpen size={18} aria-hidden="true" /> {S.guide}
              </Link>
              <a href={GITHUB_URL} className="btn btn-secondary btn-lg">
                {S.github} <ArrowUpRight size={18} aria-hidden="true" />
              </a>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
