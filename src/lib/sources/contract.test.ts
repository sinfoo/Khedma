// Contract every list parser keeps with readSource, run over its saved fixture: at least one offer, and each one
// has a title, an employer and an http(s) link. A board that changed its page shows up here when its fixture is
// refreshed (scripts/refresh-fixtures.ts), before users see empty scans.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import type { NewJob } from "../db";
import { mapArbeitnow } from "./arbeitnow";
import { parseBuiltinList } from "./builtin";
import { parseDaijobList } from "./daijob";
import { mapDevbg } from "./devbg";
import { parseDrjobList } from "./drjobpro";
import { parseEmploiticList } from "./emploitic";
import { parseEnglishjobsList } from "./englishjobs";
import { mapEures } from "./eures";
import { parseFarojobList } from "./farojob";
import { parseGetinit } from "./getinit";
import { parseIamExpat } from "./iamexpat";
import { parseJobbankFeed, parseJobbankList } from "./jobbank";
import { parseJobcloudSearch } from "./jobcloud";
import { mapJobRoom } from "./jobroom";
import { parseJobsacukList } from "./jobsacuk";
import { mapJobsly } from "./jobsly";
import { mapJobLinks, mapJobSearch } from "./jobtech";
import { parseJustjoinList } from "./justjoin";
import { parseKarriere } from "./karriere";
import { parseKeejobIndex } from "./keejob";
import { mapAdzuna, mapFindwork, mapFranceTravail, mapInfojobs, mapItjobs, mapJooble, mapReed } from "./keyed";
import { parseLandingjobsList } from "./landingjobs";
import { mapMcf } from "./mycareersfuture";
import { parseNofluffList } from "./nofluff";
import { mapAiJobs, mapHimalayas, mapJobicy, mapRemoteOk, mapRemotive } from "./remote";
import { parseRss } from "./rss";
import { mapSimplify } from "./simplify";
import { parseStudySmarter } from "./studysmarter";
import { parseTanitList } from "./tanitjobs";
import { mapWantedly } from "./wantedly";
import { mapWorkableJobs } from "./workablejobs";

// FIXTURES_DIR points the same checks at a folder of fresh copies from scripts/refresh-fixtures.ts.
const fx = (name: string) => readFileSync(path.join(process.env.FIXTURES_DIR ?? path.join(process.cwd(), "src/lib/sources/fixtures"), name), "utf8");
const js = (name: string) => JSON.parse(fx(name));
const now = new Date("2026-12-09T12:00:00Z");

const PARSERS: Record<string, () => NewJob[] | null> = {
  adzuna: () => mapAdzuna(js("adzuna.json"), "fr"),
  aijobs: () => mapAiJobs(js("aijobs.json")),
  arbeitnow: () => mapArbeitnow(js("arbeitnow.json")),
  arbeitsagentur_eures: () => mapEures(js("eures.json")),
  builtin: () => parseBuiltinList(fx("builtin-list.html")),
  daijob: () => parseDaijobList(fx("daijob-list.html")),
  devbg: () => mapDevbg(js("devbg.json")),
  drjobpro: () => parseDrjobList(fx("drjobpro-list.html"), now),
  emploitic: () => parseEmploiticList(fx("emploitic-list.html")),
  englishjobs: () => parseEnglishjobsList(fx("englishjobs-list.html"), "englishjobs_de", now),
  farojob: () => parseFarojobList(fx("farojob-list.html"), now),
  findwork: () => mapFindwork(js("findwork.json")),
  francetravail: () => mapFranceTravail(js("francetravail.json")),
  getinit: () => parseGetinit(fx("getinit-list.html")),
  himalayas: () => mapHimalayas(js("himalayas.json")),
  iamexpat: () => parseIamExpat(fx("iamexpat-list.html"), "nl"),
  infojobs: () => mapInfojobs(js("infojobs.json")),
  itjobs: () => mapItjobs(js("itjobs.json")),
  jobbank: () => parseJobbankList(fx("jobbank-list.html")),
  jobbank_feed: () => parseJobbankFeed(fx("jobbank-feed.xml")),
  jobicy: () => mapJobicy(js("jobicy.json")),
  jobroom: () => mapJobRoom(js("jobroom.json")),
  jobsacuk: () => parseJobsacukList(fx("jobsacuk-list.html"), now),
  jobsch: () => parseJobcloudSearch(fx("jobsch-search.html"), "jobsch"),
  jobsly: () => mapJobsly(js("jobsly.json")),
  jobtech_links: () => mapJobLinks(js("jobtech-links.json")),
  jobtech_search: () => mapJobSearch(js("jobtech-search.json")),
  jooble: () => mapJooble(js("jooble.json"), "tunisia"),
  justjoin: () => parseJustjoinList(fx("justjoin-list.html")),
  karriere: () => parseKarriere(fx("karriere-list.html"), now),
  keejob: () => parseKeejobIndex(fx("keejob-llms-full.txt")),
  landingjobs: () => parseLandingjobsList(fx("landingjobs-list.html")),
  mycareersfuture: () => mapMcf(js("mycareersfuture.json")),
  nofluff: () => parseNofluffList(fx("nofluff-list.html")),
  reed: () => mapReed(js("reed.json")),
  remoteok: () => mapRemoteOk(js("remoteok.json")),
  remotive: () => mapRemotive(js("remotive.json")),
  rss: () => parseRss(fx("berlinstartupjobs.rss"), "https://berlinstartupjobs.com/?s=intern&feed=rss2"),
  simplify: () => mapSimplify(js("simplify.json"), "intern"),
  studysmarter: () => parseStudySmarter(fx("studysmarter-search.html"), now),
  tanitjobs: () => parseTanitList(fx("tanitjobs-list.html")),
  wantedly: () => mapWantedly(js("wantedly.json")),
  workablejobs: () => mapWorkableJobs(js("workablejobs.json")),
};

for (const [name, parse] of Object.entries(PARSERS)) {
  test(`contract: ${name} lists offers with a title, an employer and a link`, (t) => {
    let jobs: NewJob[] | null;
    try {
      jobs = parse();
    } catch (e) {
      // A folder of fresh copies holds the keyless boards only.
      if (process.env.FIXTURES_DIR && (e as NodeJS.ErrnoException).code === "ENOENT") return t.skip("not refreshed");
      throw e;
    }
    assert.ok(jobs && jobs.length > 0, "no offers read from the fixture");
    for (const j of jobs) {
      assert.ok(j.title.trim(), `empty title: ${j.url}`);
      assert.ok(j.company.trim(), `empty employer: ${j.title}`);
      assert.match(j.url, /^https?:\/\/[^\s/]+\.[^\s]+$/, `bad link for ${j.title}`);
    }
  });
}
