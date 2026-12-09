// LinkedIn "Get a copy of your data" archive → builder answers. Pure: the route unzips, this maps the CSV files.
import type { BuilderState, Story } from "./builder";
import { normalizeExtra } from "./model";

/** RFC 4180 CSV: quoted fields, doubled quotes, newlines inside quotes. Returns rows of header → value. */
export function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const src = text.replace(/^﻿/, "");
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') (cell += '"'), i++;
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") row.push(cell), (cell = "");
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += ch;
  }
  if (cell || row.length) row.push(cell), rows.push(row);
  const [head, ...body] = rows.filter((r) => r.some((c) => c.trim()));
  if (!head) return [];
  return body.map((r) => Object.fromEntries(head.map((h, i) => [h.trim(), (r[i] ?? "").trim()])));
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
/** "Sep 2023" → "09/2023"; a bare year or anything else stays as written. */
const month = (v = "") => {
  const m = /^([A-Za-z]{3})[a-z]*\.?\s+(\d{4})$/.exec(v.trim());
  const i = m ? MONTHS.indexOf(m[1].toLowerCase()) : -1;
  return i >= 0 ? `${String(i + 1).padStart(2, "0")}/${m![2]}` : v.trim();
};
const LEVEL: [RegExp, string][] = [[/native|bilingual/i, "native"], [/full professional/i, "C1"], [/professional working/i, "B2"], [/limited/i, "B1"], [/elementary/i, "A2"]];
let n = 0;
const nextId = () => `li${Date.now().toString(36)}${(n++).toString(36)}`;

/** Files are read by name ("Positions.csv"…); a missing file gives nothing. Descriptions become bullets, never new facts. */
export function fromLinkedin(files: Record<string, string>): Partial<BuilderState> {
  const csv = (name: string) => parseCsv(files[name] ?? "");
  const p = csv("Profile.csv")[0] ?? {};
  const sites = (p["Websites"] ?? "").split(/[,\s]+/).map((x) => x.replace(/^\[|\]$/g, "").replace(/^[A-Z]+:/, "")).filter((x) => /^https?:\/\//.test(x));
  const lines = (v = "") => v.split(/\r?\n|(?:^|\s)[•▪-]\s+/).map((x) => x.trim()).filter((x) => x.length > 3).slice(0, 6);
  const story = (r: Record<string, string>, title: string, org: string): Story => ({
    id: nextId(), title, org, place: r["Location"] ?? "", from: month(r["Started On"]), to: month(r["Finished On"]), current: !!r["Started On"] && !r["Finished On"],
    problem: "", built: "", tools: "", result: "", bullets: lines(r["Description"]),
  });
  return {
    identity: {
      name: [p["First Name"], p["Last Name"]].filter(Boolean).join(" "),
      title: p["Headline"] ?? "",
      city: (p["Geo Location"] ?? "").split(",")[0]?.trim() ?? "",
      phone: csv("PhoneNumbers.csv")[0]?.["Number"] ?? "",
      email: (csv("Email Addresses.csv").find((e) => e["Primary"] === "Yes") ?? csv("Email Addresses.csv")[0])?.["Email Address"] ?? "",
      linkedin: "",
      github: sites.find((u) => /github\.com/i.test(u)) ?? "",
      portfolio: sites.find((u) => !/github\.com|linkedin\.com/i.test(u)) ?? "",
      photo: false,
    },
    experience: csv("Positions.csv").map((r) => story(r, r["Title"] ?? "", r["Company Name"] ?? "")),
    projects: csv("Projects.csv").map((r) => story(r, r["Title"] ?? "", "")),
    education: csv("Education.csv").map((r) => ({
      id: nextId(), school: r["School Name"] ?? "", degree: r["Degree Name"] ?? "", from: month(r["Start Date"]), to: month(r["End Date"]), grade: "", courses: r["Notes"] ?? "", pfe: "",
    })),
    skills: csv("Skills.csv").map((r) => r["Name"] ?? "").filter(Boolean),
    certs: csv("Certifications.csv").map((r) => [r["Name"], r["Authority"]].filter(Boolean).join(", ")).filter(Boolean),
    langs: normalizeExtra({ langs: csv("Languages.csv").map((r) => ({ name: r["Name"] ?? "", level: LEVEL.find(([re]) => re.test(r["Proficiency"] ?? ""))?.[1] ?? "B2" })) }).langs,
  };
}

export const LINKEDIN_FILES = ["Profile.csv", "Positions.csv", "Projects.csv", "Education.csv", "Skills.csv", "Languages.csv", "Certifications.csv", "Email Addresses.csv", "PhoneNumbers.csv"];
