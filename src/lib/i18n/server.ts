import { cookies } from "next/headers";
import { dicts, type Dict } from "./dict";
import type { Locale } from "../types";
import { HOSTED } from "../hosted";
import { LANDING_ONLINE } from "./messages/landing-online";

export const LOCALE_COOKIE = "enitjobs_locale";
export const THEME_COOKIE = "enitjobs_theme";

export async function getLocale(): Promise<Locale> {
  const c = (await cookies()).get(LOCALE_COOKIE)?.value;
  return c === "en" ? "en" : "fr";
}

export async function getDict(): Promise<{ locale: Locale; t: Dict }> {
  const locale = await getLocale();
  return { locale, t: HOSTED ? online[locale] : dicts[locale] };
}

/** Online, the landing says what is true there: an account, data in Frankfurt. Built once per locale. */
const online = Object.fromEntries(
  (["en", "fr"] as const).map((l) => {
    const t = dicts[l];
    const o = LANDING_ONLINE[l];
    const L = t.landing2;
    const items = [...L.faq.items];
    items[0] = o.faq.free;
    items[2] = o.faq.data;
    const landing2 = {
      ...L,
      hero: { ...L.hero, ...o.hero },
      privacy: { ...L.privacy, ...o.privacy, diagram: { ...L.privacy.diagram, ...o.privacy.diagram } },
      faq: { ...L.faq, items },
      cta: { ...L.cta, ...o.cta },
    };
    return [l, { ...t, landing2 }];
  }),
) as Record<Locale, Dict>;

export async function getTheme(): Promise<"light" | "dark" | "system"> {
  const c = (await cookies()).get(THEME_COOKIE)?.value;
  return c === "light" || c === "dark" ? c : "system";
}

export async function getMotion(): Promise<"auto" | "reduce"> {
  return (await cookies()).get("khedma_motion")?.value === "reduce" ? "reduce" : "auto";
}
