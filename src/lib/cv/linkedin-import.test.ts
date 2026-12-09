import test from "node:test";
import assert from "node:assert/strict";
import { fromLinkedin, parseCsv } from "./linkedin-import";

test("parseCsv handles quotes, doubled quotes and newlines in a field", () => {
  const rows = parseCsv('﻿Name,Description\r\n"Acme, Inc","Line one\nSaid ""hi"""\r\nBeta,plain\r\n');
  assert.deepEqual(rows, [
    { Name: "Acme, Inc", Description: 'Line one\nSaid "hi"' },
    { Name: "Beta", Description: "plain" },
  ]);
});

test("fromLinkedin maps the archive files without adding facts", () => {
  const b = fromLinkedin({
    "Profile.csv": "First Name,Last Name,Headline,Geo Location,Websites\nAmira,Ben Ali,Software engineering student,\"Tunis, Tunisia\",[PERSONAL:https://github.com/amira]",
    "Positions.csv": "Company Name,Title,Description,Location,Started On,Finished On\nSofrecom,Intern,\"Built a ticket dashboard\nCut triage time by 30%\",Tunis,Jul 2024,Aug 2024",
    "Languages.csv": "Name,Proficiency\nEnglish,Full professional proficiency\nArabic,Native or bilingual proficiency",
    "Email Addresses.csv": "Email Address,Confirmed,Primary\nold@x.tn,Yes,No\namira@x.tn,Yes,Yes",
  });
  assert.equal(b.identity?.name, "Amira Ben Ali");
  assert.equal(b.identity?.email, "amira@x.tn");
  assert.equal(b.identity?.city, "Tunis");
  assert.equal(b.identity?.github, "https://github.com/amira");
  const job = b.experience?.[0];
  assert.equal(job?.org, "Sofrecom");
  assert.equal(job?.from, "07/2024");
  assert.equal(job?.current, false);
  assert.deepEqual(job?.bullets, ["Built a ticket dashboard", "Cut triage time by 30%"]);
  assert.deepEqual(b.langs?.map((l) => `${l.name}:${l.level}`), ["English:C1", "Arabic:native"]);
  assert.deepEqual(b.skills, []);
});
