// Fetch today's copy of each keyless board's list page into a folder, then check the parsers against it:
//   npx tsx scripts/refresh-fixtures.ts [name…]            -> writes to <tmp>/khedma-fixtures, repo untouched
//   FIXTURES_DIR=<that folder> npx tsx --test src/lib/sources/contract.test.ts
//   npx tsx scripts/refresh-fixtures.ts --write [name…]    -> overwrites src/lib/sources/fixtures (then fix the tests)
// Live fixtures are big: trim a written one to a few offers before committing it.
import { mkdirSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { arbeitnowUrl } from "../src/lib/sources/arbeitnow";
import { builtinUrl } from "../src/lib/sources/builtin";
import { daijobUrl } from "../src/lib/sources/daijob";
import { drjobUrl } from "../src/lib/sources/drjobpro";
import { emploiticUrl } from "../src/lib/sources/emploitic";
import { englishjobsUrl } from "../src/lib/sources/englishjobs";
import { farojobListUrl } from "../src/lib/sources/farojob";
import { getinitUrl } from "../src/lib/sources/getinit";
import { getText } from "../src/lib/sources/http";
import { iamexpatUrl } from "../src/lib/sources/iamexpat";
import { jobbankFeedUrl, jobbankUrl } from "../src/lib/sources/jobbank";
import { jobcloudSearchUrl } from "../src/lib/sources/jobcloud";
import { jobsacukUrl } from "../src/lib/sources/jobsacuk";
import { jobslyUrl } from "../src/lib/sources/jobsly";
import { jobLinksUrl, jobSearchUrl } from "../src/lib/sources/jobtech";
import { justjoinUrl } from "../src/lib/sources/justjoin";
import { karriereUrl } from "../src/lib/sources/karriere";
import { landingjobsUrl } from "../src/lib/sources/landingjobs";
import { mcfUrl } from "../src/lib/sources/mycareersfuture";
import { nofluffUrl } from "../src/lib/sources/nofluff";
import { aijobsUrl, himalayasUrl, jobicyUrl, remoteokUrl, remotiveUrl } from "../src/lib/sources/remote";
import { studysmarterUrl } from "../src/lib/sources/studysmarter";
import { tanitListUrl } from "../src/lib/sources/tanitjobs";
import { wantedlyUrl } from "../src/lib/sources/wantedly";
import { workableJobsUrl } from "../src/lib/sources/workablejobs";

/** Fixture file -> the page its parser reads (keyless boards only; keyed APIs keep their hand-made fixtures). */
const PAGES: Record<string, string> = {
  "aijobs.json": aijobsUrl("intern"),
  "arbeitnow.json": arbeitnowUrl("intern"),
  "berlinstartupjobs.rss": "https://berlinstartupjobs.com/?s=intern&feed=rss2",
  "builtin-list.html": builtinUrl(),
  "daijob-list.html": daijobUrl("engineer"),
  "drjobpro-list.html": drjobUrl("saudi-arabia", "engineer"),
  "emploitic-list.html": emploiticUrl("developpeur"),
  "englishjobs-list.html": englishjobsUrl("englishjobs_de", "developer"),
  "farojob-list.html": farojobListUrl("informatique"),
  "getinit-list.html": getinitUrl(),
  "himalayas.json": himalayasUrl("intern"),
  "iamexpat-list.html": iamexpatUrl("nl", "it-technology"),
  "jobbank-feed.xml": jobbankFeedUrl("developer"),
  "jobbank-list.html": jobbankUrl("developer"),
  "jobicy.json": jobicyUrl("dev"),
  "jobsacuk-list.html": jobsacukUrl("research assistant"),
  "jobsch-search.html": jobcloudSearchUrl("jobsch", "developer"),
  "jobsly.json": jobslyUrl("intern"),
  "jobtech-links.json": jobLinksUrl("utvecklare"),
  "jobtech-search.json": jobSearchUrl("utvecklare"),
  "justjoin-list.html": justjoinUrl(),
  "karriere-list.html": karriereUrl("praktikum"),
  "keejob-llms-full.txt": "https://www.keejob.com/llms-full.txt",
  "landingjobs-list.html": landingjobsUrl(),
  "mycareersfuture.json": mcfUrl("intern"),
  "nofluff-list.html": nofluffUrl(),
  "remoteok.json": remoteokUrl("dev"),
  "remotive.json": remotiveUrl(),
  "studysmarter-search.html": studysmarterUrl("informatik"),
  "tanitjobs-list.html": tanitListUrl("705/informatique-jobs"),
  "wantedly.json": wantedlyUrl("engineer"),
  "workablejobs.json": workableJobsUrl("intern", "Germany"),
};

async function main() {
  const write = process.argv.includes("--write");
  const only = process.argv.slice(2).filter((a) => !a.startsWith("--"));
  const out = write ? path.join(process.cwd(), "src/lib/sources/fixtures") : path.join(os.tmpdir(), "khedma-fixtures");
  mkdirSync(out, { recursive: true });
  const names = Object.keys(PAGES).filter((n) => !only.length || only.some((o) => n.startsWith(o)));
  let failed = 0;
  for (const name of names) {
    const { text, error } = await getText(PAGES[name], undefined, { timeoutMs: 20_000 });
    if (error || !text) {
      failed++;
      console.log(`${name.padEnd(26)} failed: ${error ?? "empty"}`);
      continue;
    }
    writeFileSync(path.join(out, name), text);
    console.log(`${name.padEnd(26)} ${text.length} chars`);
  }
  console.log(`\n${names.length - failed}/${names.length} saved to ${out}`);
  if (!write) console.log(`Check them: FIXTURES_DIR="${out}" npx tsx --test src/lib/sources/contract.test.ts`);
}

main();
