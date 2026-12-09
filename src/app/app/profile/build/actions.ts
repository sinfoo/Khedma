"use server";

import { getProfile, kvGet, kvSet } from "@/lib/db";
import { aiText } from "@/lib/ai";
import { checkFacts } from "@/lib/cv/facts";
import { buildCvMarkdown, normalizeBuilder, writeBullets, type BuilderState } from "@/lib/cv/builder";
import { EMPTY_LAYOUT } from "@/lib/cv/arrange";
import { getVersions, saveVersion } from "@/lib/cv/versions-store";
import { saveProfileDraft } from "@/app/actions/profile";
import type { Locale } from "@/lib/types";

// Its own key, not the profile: a stale profile tab saving over it would lose the builder's answers.
const KEY = "cv:builder";

export async function loadBuilder(): Promise<BuilderState> {
  return normalizeBuilder(kvGet<unknown>(KEY, null));
}

/** Autosave after every answer. */
export async function saveBuilder(raw: unknown): Promise<{ ok: boolean }> {
  kvSet(KEY, normalizeBuilder(raw));
  return { ok: true };
}

/**
 * Writes the finished CV. "profile": the profile CV and fields (asks first when the profile CV was edited by hand since
 * the builder last wrote it) and the main template. "version": a new CV version, the profile is left alone.
 */
export async function finishBuilder(
  raw: unknown,
  as: "profile" | "version",
  force = false,
): Promise<{ ok: true; state: BuilderState; versionId?: string } | { ok: false; error: "changed" | "full" }> {
  const b = normalizeBuilder(raw);
  const md = buildCvMarkdown(b);
  const main = getVersions()[0];
  if (as === "version") {
    const v = saveVersion({ ...main, id: `v${Date.now().toString(36)}`, name: b.identity.title.slice(0, 40) || "CV", style: { ...main.style, template: b.template }, layout: EMPTY_LAYOUT, md, labels: "asis" });
    return v ? { ok: true, state: b, versionId: v.id } : { ok: false, error: "full" };
  }
  const current = getProfile().cv_md.trim();
  if (!force && current && current !== b.lastMd.trim() && current !== md.trim()) return { ok: false, error: "changed" };
  const i = b.identity;
  // Only what the builder holds: an empty answer never blanks a profile field.
  const extra = {
    ...(i.phone && { phone: i.phone }),
    ...(i.city && { city: i.city }),
    ...((i.linkedin || i.github || i.portfolio) && { links: { linkedin: i.linkedin, github: i.github, portfolio: i.portfolio } }),
    ...(b.langs.length && { langs: b.langs }),
  };
  await saveProfileDraft({
    cv_md: md,
    ...(i.name && { name: i.name }),
    ...(i.email && { email: i.email }),
    ...(i.title && { headline: i.title }),
    ...(b.skills.length && { skills: b.skills }),
    ...(Object.keys(extra).length && { extra }),
  });
  saveVersion({ ...main, style: { ...main.style, template: b.template } });
  const state = { ...b, lastMd: md };
  kvSet(KEY, state);
  return { ok: true, state };
}

const str = (v: unknown) => (typeof v === "string" ? v.trim().slice(0, 400) : "");

/**
 * Bullets from the four answers. The online model only rewords them when an API key is set; when its text carries a number, tool or
 * name the answers do not, the offline bullets are kept and the invented values are returned.
 */
export async function aiBullets(raw: unknown, lang: Locale): Promise<{ bullets: string[]; engine: string; invented: string[] }> {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const a = { problem: str(r.problem), built: str(r.built), tools: str(r.tools), result: str(r.result) };
  const offline = writeBullets(a, lang === "en" ? "en" : "fr");
  if (!a.built) return { bullets: offline, engine: "heuristic", invented: [] };
  const fr = lang !== "en";
  const { text, engine } = await aiText(
    getProfile().settings,
    [
      {
        role: "system",
        content: fr
          ? "Tu écris des puces de CV. Une à deux puces, une par ligne, commençant par « - » puis un verbe d'action au passé (Développé, Conçu…). Moins de 25 mots chacune. Utilise uniquement les faits donnés : aucun chiffre, outil, nom ou résultat nouveau. Pas de « je ». Réponds avec les puces seulement."
          : "You write CV bullets. One or two bullets, one per line, starting with \"- \" then a past-tense action verb (Built, Designed...). Under 25 words each. Use only the facts given: no new number, tool, name or result. No \"I\". Reply with the bullets only.",
      },
      { role: "user", content: `${fr ? "Problème" : "Problem"}: ${a.problem}\n${fr ? "Réalisé" : "Built"}: ${a.built}\n${fr ? "Avec" : "With"}: ${a.tools}\n${fr ? "Résultat" : "Result"}: ${a.result}` },
    ],
    () => offline.map((x) => `- ${x}`).join("\n"),
  );
  if (engine === "heuristic") return { bullets: offline, engine, invented: [] };
  const bullets = text.split("\n").map((l) => l.replace(/^\s*[-*•]\s*/, "").trim()).filter(Boolean).slice(0, 3).map((l) => l.slice(0, 300));
  const invented = checkFacts(Object.values(a).join("\n"), bullets.join("\n")).map((f) => f.value);
  return invented.length || !bullets.length ? { bullets: offline, engine: "heuristic", invented } : { bullets, engine, invented: [] };
}
