// Password strength, shared by the server check (lib/auth.ts) and the meter on the account forms. No dependency.
// ponytail: a short list of the words people pad with digits, not a 10k breach list; add a bigger list if abuse shows.

/** Words that, once digits and symbols are stripped, make a password guessable in the first thousand tries. */
const COMMON = new Set(
  (
    "password passwort motdepasse azerty azertyuiop qwerty qwertyuiop qwertz abc abcdef abcdefgh abcdefghij " +
    "iloveyou jetaime admin administrator welcome bienvenue letmein monkey dragon football soccer baseball " +
    "sunshine princess shadow master superman batman starwars pokemon soleil doudou chocolat loulou nicolas " +
    "tunisie tunisia tunis sfax sousse bizerte espoir esperance africain club enit khedma internship stage " +
    "changeme secret trustno passw pass test testtest user guest login"
  ).split(" "),
);

/** Runs a keyboard or a counter produces: a password made only of these is not one. */
const RUNS = ["0123456789", "9876543210", "abcdefghijklmnopqrstuvwxyz", "qwertyuiop", "azertyuiop", "asdfghjkl", "qsdfghjklm", "zxcvbnm", "wxcvbn", "1q2w3e4r5t6y7u8i9o0p", "1a2z3e4r5t6y7u8i9o0p"];

/**
 * True for a password an attacker tries first: a common word padded with digits or symbols, a keyboard or digit
 * run, one character repeated, or the e-mail's own name.
 */
export function isCommonPassword(p: string, email = ""): boolean {
  const low = p.toLowerCase();
  const letters = low.replace(/[^a-z]/g, "");
  if (/^\d+$/.test(p) || COMMON.has(letters) || new Set(low).size <= 3) return true;
  const plain = low.replace(/[^a-z0-9]/g, "");
  if (RUNS.some((r) => r.includes(plain))) return true;
  const name = (email.split("@")[0] ?? "").toLowerCase().replace(/[^a-z]/g, "");
  return name.length >= 4 && letters === name;
}

/** 0 too short or common, 1 weak, 2 fair, 3 strong. The server accepts 1 and up (see checkPassword). */
export function passwordScore(p: string, email = ""): 0 | 1 | 2 | 3 {
  if (p.length < 10 || isCommonPassword(p, email)) return 0;
  const classes = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((r) => r.test(p)).length;
  if (p.length >= 16 || (p.length >= 12 && classes >= 3)) return 3;
  return classes >= 2 || p.length >= 13 ? 2 : 1;
}
