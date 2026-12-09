// One clean-up pass over every listed offer, whatever board it came from (applied in readSource): field text,
// the employer's trailing legal form, and Tunisian place names.
import type { NewJob } from "../db";
import { COUNTRIES, TN_CITIES } from "../geo";
import { fold } from "./classify";
import { cleanText } from "./html";

const LEGAL_FORM = /[\s,]+(s\.?a\.?r\.?l\.?|suarl|s\.?a\.?s\.?u?|s\.?a\.?|ltd\.?|limited|llc|inc\.?|gmbh|ag|plc|corp\.?|srl|s\.?p\.?a\.?)$/i;

/** "Acme SARL" -> "Acme", "Globex, Inc." -> "Globex"; a name that is only a legal form stays as it is. */
export function cleanCompany(name: string): string {
  const c = cleanText(name);
  const core = c.replace(LEGAL_FORM, "").replace(/[\s,]+$/, "");
  return core.length >= 2 ? core : c;
}

const TN = COUNTRIES.find((c) => c.code === "TN")!;
const key = (s: string) => fold(s).replace(/[^a-z0-9]+/g, " ").trim();
const CITY_NAMES = new Map(TN_CITIES.flatMap((c) => c.split(" / ").map((n) => [key(n), n] as const)));
const title = (s: string) => s.replace(/\b[a-z]/g, (ch) => ch.toUpperCase());

/**
 * Tunisian places in one form, "City, Tunisia" or "Tunisia": "Grand Tunis", "Tunis, TN", "Sfax - Tunisie", "TN".
 * Only a location made entirely of Tunisian cities and country names changes; "TN" counts only alone or after a
 * Tunisian city, so "Nashville, TN" (Tennessee) is left as it is.
 */
export function normalizePlace(location: string): string {
  const parts = location.split(/\s*[,;·|/]\s*|\s+[-–]\s+/).map((p) => p.trim()).filter(Boolean);
  if (!parts.length) return location;
  const cities: string[] = [];
  let country = false;
  for (const p of parts) {
    const k = key(p);
    if (k === "tn" || TN.aliases.includes(k)) {
      country = true;
      continue;
    }
    const city = k.replace(/^(grand|gouvernorat de|gouvernorat|governorate of|wilaya de)\s+/, "").replace(/\s+(governorate|gouvernorat)$/, "");
    if (!TN.cities.includes(city)) return location;
    const name = CITY_NAMES.get(city) ?? title(city);
    if (!cities.includes(name)) cities.push(name);
  }
  return [...cities, "Tunisia"].join(", ");
}

/** The listed offer with clean one-line fields; the description is the connector's own business. */
export function tidyJob(j: NewJob): NewJob {
  return { ...j, title: cleanText(j.title), company: cleanCompany(j.company), location: normalizePlace(cleanText(j.location)) };
}
