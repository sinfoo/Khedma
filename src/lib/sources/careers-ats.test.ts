import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { detectAtsInHtml, detectAtsUrl } from "./ats";
import { mapOracle, oracleApiUrl, parseJobviteList } from "./careers-ats";

const fx = (name: string) => readFileSync(path.join(process.cwd(), "src/lib/sources/fixtures", name), "utf8");

test("Jobvite and Oracle Recruiting career URLs are tracked as careers sources", () => {
  assert.deepEqual(detectAtsUrl("https://jobs.jobvite.com/Egnyte/job/oMt8AfwH"), { kind: "careers", handle: "https://jobs.jobvite.com/egnyte/jobs", label: "Egnyte", ats: "Jobvite" });
  assert.deepEqual(detectAtsUrl("https://eeho.fa.us2.oraclecloud.com/hcmUI/CandidateExperience/en/sites/CX_45001/requisitions?keyword=intern"), {
    kind: "careers",
    handle: "https://eeho.fa.us2.oraclecloud.com/hcmUI/CandidateExperience/en/sites/CX_45001",
    label: "Eeho",
    ats: "Oracle Recruiting",
  });
  assert.equal(detectAtsUrl("https://www.oracle.com/careers/"), null);
});

test("Homerun boards are read from their public Atom feed, on the subdomain or a custom domain", () => {
  assert.deepEqual(detectAtsUrl("https://werkenbijcandidgroup.homerun.co/stagiair"), { kind: "rss", handle: "https://feed.homerun.co/werkenbijcandidgroup", label: "Werkenbijcandidgroup", ats: "Homerun" });
  const page = `<head><link href="https://feed.homerun.co/werkenbijcandidgroup" rel="alternate" type="application/atom+xml" title="Candid"></head>`;
  assert.deepEqual(detectAtsInHtml(page), { kind: "rss", handle: "https://feed.homerun.co/werkenbijcandidgroup", label: "", ats: "Homerun" });
});

test("parseJobviteList: one offer per table row, employer from the page title", () => {
  const jobs = parseJobviteList(fx("jobvite-list.html"), "egnyte");
  assert.deepEqual(jobs.map((j) => [j.title, j.company, j.location, j.remote, j.url]), [
    ["Sr Manager, Product Finance", "Egnyte", "Mountain View, California", false, "https://jobs.jobvite.com/egnyte/job/oMt8AfwH"],
    ["Sr. Invoicing Analyst - India", "Egnyte", "Remote, India", true, "https://jobs.jobvite.com/egnyte/job/oVn4AfwG"],
  ]);
});

test("mapOracle: requisitions become offers linked to the candidate site", () => {
  const jobs = mapOracle(JSON.parse(fx("oracle-reqs.json")), "eeho.fa.us2.oraclecloud.com", "CX_45001", "Oracle");
  assert.equal(jobs.length, 2);
  assert.deepEqual([jobs[1].title, jobs[1].company, jobs[1].location, jobs[1].posted_at], ["Senior Core Infrastructure Engineer", "Oracle", "Nashville, TN, United States", "2026-12-09"]);
  assert.equal(jobs[1].url, "https://eeho.fa.us2.oraclecloud.com/hcmUI/CandidateExperience/en/sites/CX_45001/job/352069");
  assert.match(oracleApiUrl("h.oraclecloud.com", "CX_1", "data intern", 25), /finder=findReqs;siteNumber=CX_1,limit=25,offset=25,sortBy=POSTING_DATES_DESC,keyword=%22data%20intern%22$/);
});
