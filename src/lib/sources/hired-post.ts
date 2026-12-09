// A reply for Hacker News' monthly "Who wants to be hired?" thread, in the format its opening post asks for,
// filled from the profile. Pure: the Sources page shows it in an editable box with a copy button.
import type { ProfileExtra } from "../cv/model";
import { countryName, countryOf, REMOTE_CODE } from "../geo";
import type { Profile } from "../types";
import { normalizePlace } from "./tidy";

export function hiredPost(p: Pick<Profile, "email" | "headline" | "skills">, x: Pick<ProfileExtra, "city" | "places" | "links" | "school" | "level" | "specialty" | "availability">): string {
  const home = (x.city && countryOf(x.city)) || "";
  const location = x.city ? (home && home !== "TN" ? `${x.city}, ${countryName(home, "en")}` : normalizePlace(x.city)) : "";
  const elsewhere = x.places.countries.filter((c) => c !== home && c !== REMOTE_CODE).map((c) => countryName(c, "en"));
  const remote = x.places.remote === "only" ? "Yes (remote only)" : x.places.remote === "yes" ? "Yes" : "No";
  const study = [x.level, x.specialty].filter(Boolean).join(", ");
  const about = (p.headline.trim() || (study ? `${study} student${x.school ? ` at ${x.school}` : ""}` : "")).replace(/\.$/, "");
  const from = x.availability.from ? `Available from ${x.availability.from}${x.availability.to ? ` to ${x.availability.to}` : ""}.` : "";
  return [
    `Location: ${location}`,
    `Remote: ${remote}`,
    `Willing to relocate: ${x.places.remote === "only" ? "No" : elsewhere.length ? `Yes (${elsewhere.join(", ")})` : "No"}`,
    `Technologies: ${p.skills.slice(0, 15).join(", ")}`,
    `Résumé/CV: ${x.links.portfolio || x.links.linkedin || x.links.github}`,
    `Email: ${p.email}`,
    ...(about || from ? ["", [about && `${about}.`, from].filter(Boolean).join(" ")] : []),
  ].join("\n");
}
