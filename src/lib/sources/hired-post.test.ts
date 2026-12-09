import { test } from "node:test";
import assert from "node:assert/strict";
import { EMPTY_EXTRA } from "../cv/model";
import { hiredPost } from "./hired-post";

test("hiredPost: the thread's six lines from the profile, then a short note", () => {
  const post = hiredPost(
    { email: "student@example.com", headline: "", skills: ["TypeScript", "React", "SQL"] },
    { ...EMPTY_EXTRA, city: "Tunis", level: "3rd-year engineering", specialty: "Computer science", places: { countries: ["TN", "FR", "DE"], cities: [], remote: "yes" }, links: { github: "https://github.com/x", linkedin: "", portfolio: "" }, availability: { from: "2027-02-01", to: "" } },
  );
  assert.equal(
    post,
    [
      "Location: Tunis, Tunisia",
      "Remote: Yes",
      "Willing to relocate: Yes (France, Germany)",
      "Technologies: TypeScript, React, SQL",
      "Résumé/CV: https://github.com/x",
      "Email: student@example.com",
      "",
      "3rd-year engineering, Computer science student at ENIT. Available from 2027-02-01.",
    ].join("\n"),
  );
});

test("hiredPost: remote only means no relocation, and empty fields stay empty for the user to fill", () => {
  const post = hiredPost({ email: "", headline: "", skills: [] }, { ...EMPTY_EXTRA, school: "", places: { countries: ["TN", "FR"], cities: [], remote: "only" } });
  assert.equal(post, ["Location: ", "Remote: Yes (remote only)", "Willing to relocate: No", "Technologies: ", "Résumé/CV: ", "Email: "].join("\n"));
});
