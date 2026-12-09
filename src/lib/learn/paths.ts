// Learning paths per target role: the skills to learn in order. Pure and client-safe.

export interface RolePath {
  key: string;
  /** Words in a target role that pick this path ("data analyst", "analyste de données"). */
  match: string[];
  /** In learning order; each is a catalog search. */
  skills: string[];
}

export const ROLE_PATHS: RolePath[] = [
  { key: "data-analyst", match: ["data analyst", "analyste de donnees", "analyste data", "business intelligence", "bi analyst"], skills: ["Excel", "SQL", "Python", "Power BI", "Statistics"] },
  { key: "data-scientist", match: ["data scientist", "data science", "machine learning", "ml engineer", "ia", "ai engineer"], skills: ["Python", "Statistics", "SQL", "Machine learning", "Deep learning"] },
  { key: "data-engineer", match: ["data engineer", "ingenieur data", "big data"], skills: ["SQL", "Python", "Linux", "Spark", "Cloud"] },
  { key: "web-developer", match: ["web", "frontend", "front-end", "full stack", "fullstack", "developpeur web"], skills: ["HTML", "CSS", "JavaScript", "React", "Node.js"] },
  { key: "backend-developer", match: ["backend", "back-end", "java", "spring", "api"], skills: ["Java", "SQL", "Spring", "Docker", "Git"] },
  { key: "mobile-developer", match: ["mobile", "android", "ios", "flutter"], skills: ["Kotlin", "Android", "Flutter", "Firebase", "Git"] },
  { key: "devops", match: ["devops", "cloud", "sre", "site reliability", "infrastructure"], skills: ["Linux", "Git", "Docker", "Kubernetes", "AWS"] },
  { key: "security", match: ["security", "securite", "cyber", "soc", "pentest"], skills: ["Networking", "Linux", "Security", "Ethical hacking", "Cryptography"] },
  { key: "network", match: ["network", "reseau", "telecom", "ccna"], skills: ["Networking", "CCNA", "Linux", "Network security", "Python"] },
  { key: "embedded", match: ["embedded", "embarque", "iot", "firmware", "electronique"], skills: ["C", "Arduino", "Embedded", "RTOS", "IoT"] },
  { key: "mechanical", match: ["mechanical", "mecanique", "conception", "cao"], skills: ["AutoCAD", "SolidWorks", "CATIA", "MATLAB", "Project management"] },
  { key: "project-manager", match: ["project manager", "chef de projet", "product owner", "scrum"], skills: ["Project management", "Agile", "Scrum", "Excel", "Communication"] },
];

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

/** Paths whose words appear in the student's target roles, in the order of the roles. */
export function pathsForRoles(roles: string[]): RolePath[] {
  const out: RolePath[] = [];
  for (const r of roles.map(fold)) for (const p of ROLE_PATHS) if (!out.includes(p) && p.match.some((w) => new RegExp(`(^|[^a-z])${w}([^a-z]|$)`).test(r))) out.push(p);
  return out;
}

/** The skill as a whole word of the title: "C" is not in "Docker" nor "C++", "Git" is not in "Digital". */
export function titleHas(title: string, skill: string): boolean {
  const w = fold(skill).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|[^a-z0-9+#])${w}([^a-z0-9+#]|$)`).test(fold(title));
}

/** The same course listed by several catalogs (or twice in one): the first of each title stays. */
export function dedupeByTitle<T extends { title: string }>(list: T[]): T[] {
  const seen = new Set<string>();
  return list.filter((c) => {
    const k = fold(c.title).replace(/[^a-z0-9+#]+/g, " ").trim();
    return !seen.has(k) && !!seen.add(k);
  });
}
