// Application confirmations found in a mailbox export: "we received your application for X". Pure, client-safe.
import type { Parsed } from "./mail";

export interface Confirmation {
  company: string;
  title: string;
  /** ISO date of the e-mail: when the student applied. */
  date: string;
  subject: string;
}

const ACK_RE =
  /received your application|thank you for (?:applying|your application)|thanks for applying|application (?:has been )?received|your application (?:for|to)|merci pour votre candidature|merci d['’]avoir postul|nous avons (?:bien )?reçu votre candidature|avons bien reçu votre candidature|accusé de réception|votre candidature (?:au poste|pour|a bien été)|candidature (?:bien )?reçue/i;
const NOISE_RE = /job alert|alerte emploi|newsletter|recommended jobs|offres recommandées|unsubscribe from (?:job|alerts)/i;

// Senders that send on behalf of a company: their domain is not the employer.
const HOSTS = /^(?:gmail|outlook|hotmail|yahoo|workday|myworkdayjobs|myworkday|greenhouse|greenhouse-mail|lever|smartrecruiters|teamtailor|recruitee|workable|jobvite|icims|successfactors|taleo|welcometothejungle|linkedin|indeed|hellowork|tanitjobs|keejob|bamboohr|ashbyhq|personio|jobteaser|join|softgarden|talent-soft|cornerstoneondemand)$/i;
const SENDER_WORDS = /\b(?:careers?|carri[eè]res?|recrutement|recruiting|recruitment|talent(?:s| acquisition)?|team|[ée]quipe|hr|rh|jobs?|emplois?|no-?reply|noreply|do not reply|via \w+|notifications?)\b/gi;

const tidy = (s: string) => s.replace(/\s+/g, " ").replace(/^[\s\-–—:|·,]+|[\s\-–—:|·,!.]+$/g, "").trim();
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** The employer: the sender's display name without "Careers", "Recrutement"...; else the sender's domain. */
export function companyOf(from: Parsed["from"]): string {
  const name = tidy((from?.name ?? "").replace(SENDER_WORDS, " ").replace(/\bat\b|\bchez\b/gi, " "));
  if (name && !/@/.test(name)) return name;
  // "careers.orange.com" -> orange, "vermeg.com.tn" -> vermeg.
  const parts = ((from?.address ?? "").split("@")[1] ?? "").toLowerCase().split(".").filter(Boolean);
  if (parts.length >= 3 && /^(?:com|co|org|net|gov|ac)$/.test(parts[parts.length - 2])) parts.pop();
  const main = parts.length >= 2 ? parts[parts.length - 2] : "";
  return main && !HOSTS.test(main) ? cap(main) : "";
}

/** The role, read from the subject ("Your application for Data analyst intern", "Candidature : Stage PFE"). */
export function titleOf(subject: string): string {
  const s = subject.replace(/^(?:re|tr|fwd?)\s*:\s*/i, "");
  const m =
    /(?:application|candidature)\s*(?:for|to|au poste de|au poste d['’]|pour(?: le poste de)?|:|-|–)\s*(?:the\s+(?:position|role)\s+(?:of\s+)?)?["“«]?\s*(.+?)\s*["”»]?(?:\s+(?:at|chez|@)\s+.+)?$/i.exec(s) ??
    /(?:applying|postulé)\s+(?:for|to|à|au poste de)\s+["“«]?(.+?)["”»]?(?:\s+(?:at|chez)\s+.+)?$/i.exec(s);
  return tidy(m?.[1] ?? "").slice(0, 160);
}

/** Confirmations, newest first, at most one per company and role. */
export function confirmations(msgs: Parsed[]): Confirmation[] {
  const seen = new Set<string>();
  const out: Confirmation[] = [];
  for (const p of msgs) {
    const subject = p.subject ?? "";
    const body = (p.text ?? p.html ?? "").slice(0, 4000);
    if (!ACK_RE.test(`${subject}\n${body}`) || NOISE_RE.test(subject)) continue;
    const t = Date.parse(p.date ?? "");
    const company = companyOf(p.from);
    const title = titleOf(subject);
    const key = `${company}|${title}`.toLowerCase();
    if (!company || !Number.isFinite(t) || seen.has(key)) continue;
    seen.add(key);
    out.push({ company: company.slice(0, 120), title, date: new Date(t).toISOString(), subject: subject.slice(0, 200) });
  }
  return out;
}
