# Khedma: 300 improvements

Date: 2026-12-08. Scope: the hosted site and the local app, from the code at commit `81b6c0a`.

How to read an item: `[priority / effort / basis]`.
- Status (2026-12-09): **done**, **exists** (already in the app), **partial**, **skipped: reason**, **blocked: reason** (needs an account, a paid plan or a legal check). Of 286 items: 163 done, 54 exist, 11 partial, 32 skipped, 25 blocked, 1 n/a.
- Priority: **P0** fix first (broken, unsafe or costly now), **P1** clear gain, **P2** nice to have.
- Effort: **S** under a day, **M** a few days, **L** a week or more.
- Basis: **code** = checked in the source today; **idea** = proposal not yet checked against the code. Every "new source" item is an idea: check the site's `robots.txt`, terms of use and whether it has a public API before writing a connector.

## Top 15

1. Fix the two P0 items in the local security notes first.
2. Make PDF export work online: `printToPdf` only looks for a locally installed Chrome.
3. Bound the hosted scan: the route has no `maxDuration` and no resume, so a long scan dies at the platform limit.
4. Stop searching for internships by default: `DEFAULT_PREFS.levels` is `["intern","entry"]`, the broad tier is `stage/internship/pfe`, the jobcloud connector falls back to "internship".
5. Add a job-type selector (PFE, internship, full-time, work-study, freelance) at the top of the scan.
6. Guided CV builder: a step-by-step question flow that ends in a finished CV.
7. Make the Harvard and an "ATS-safe" template first-class, with a live ATS score next to the preview.
8. Add a per-account limit on scans and AI calls online.
9. Evict idle Turso connections; plan for the 100-database ceiling of the free plan.
10. Repair or retire the six failing connectors (jobsch, jobup, personio, bamboohr, join, studysmarter).
11. Add Tunisian and Maghreb sources (candidates in section E).
12. Replace native selects with one searchable combobox across the app.
13. Offer a background scan online (daily cron), since the timer is off in hosted mode.
14. Mobile pass on the offers list, pipeline board and CV studio.
15. Delete dead code and unused routes found by a `knip`-style pass.

## A. Auth and accounts

- Keep sign-up limit per IP but add a per-email lockout on sign-in, so one address cannot be brute-forced from many IPs. [P0 / S / idea] **done**
- Prune the `attempts` table on a schedule; rows are only ever inserted. [P1 / S / idea] **done**
- Show the recovery code with Copy, Download as .txt and Print buttons, and require ticking "I saved it" before entering the app. [P0 / S / idea] **done**
- Let the user regenerate the recovery code from the account page after entering the password. [P1 / S / idea] **done**
- Add "Change password" on the account page (today a new password goes through reset). [P1 / S / idea] **done**
- Add "Sign out of all devices" by rotating the account stamp, which already ends old sessions. [P1 / S / code] **done**
- Password strength meter with a check against a list of common passwords. [P1 / S / idea] **done**
- Show and hide toggle on password fields, with correct `autocomplete` values (`new-password`, `current-password`). [P1 / S / idea] **done**
- Optional e-mail verification later, through a free transactional mail tier, to allow reset by mail. [P2 / M / idea] **blocked: needs a mail service account**
- Optional sign-in with Google and GitHub, deferred in the hosted design. [P2 / M / code] **blocked: needs OAuth app credentials**
- Passkeys (WebAuthn) as a passwordless option. [P2 / L / idea] **skipped: large, later**
- Session list on the account page: device, last seen, revoke. [P2 / M / idea] **partial: device shown in the activity table; per-device sign-out needs a sessions table**
- Sliding session: renew the 30-day cookie on activity instead of a hard expiry. [P1 / S / code] **done**
- Bot protection on sign-up (honeypot field plus a time-to-submit check) before a CAPTCHA is needed. [P1 / S / idea] **done (honeypot)**
- Clear message when the database quota is full ("registrations are full"), with a waitlist field. [P1 / S / code] **done**
- Account export before deletion, offered inside the delete dialog. [P1 / S / idea] **done**
- Delete flow: type the e-mail to confirm, then show what will be erased. [P1 / S / idea] **done**
- Remember the last language and theme per account, not only per browser cookie. [P2 / S / idea] **done**
- Trim and lower-case the e-mail on every path, and reject look-alike Unicode in addresses. [P1 / S / code] **done**
- Audit log per account: sign-ins, resets, exports, deletions, visible to the user. [P2 / M / idea] **done**

## B. Setting up an account (first run)

- After sign-up, go straight to the onboarding wizard instead of the dashboard. [P1 / S / idea] **done**
- Ask the job type first in onboarding (PFE, internship, full-time...), since it drives every scan. [P0 / S / idea] **exists**
- Add a "Field of study" and "Graduation year" step; they decide PFE versus first job. [P1 / S / idea] **done**
- Pre-fill name, e-mail and phone from the imported CV, and ask only for what is missing. [P1 / M / idea] **done**
- Show a progress bar with time left ("about 3 minutes") on the five-step wizard. [P2 / S / code] **done**
- Let the user skip the AI-key step with a clear "works without a key" note. [P1 / S / code] **exists**
- End onboarding with a first scan already running and the offers page opening as results arrive. [P1 / M / idea] **exists**
- Country picker in onboarding with "Tunisia + remote" as a one-click preset. [P1 / S / idea] **done**
- Pick target roles from suggestions extracted from the CV instead of a blank field. [P1 / M / code] **done**
- Sample profile ("try with a demo CV") so a visitor can see results before uploading anything. [P2 / M / idea] **skipped: needs sample CV data**
- Empty-state checklist on the dashboard: CV, targets, first scan, first application. [P1 / S / idea] **done**
- Resume onboarding where it stopped after closing the tab. [P1 / S / code] **done**
- Explain in one line on each step why the answer matters for ranking. [P2 / S / idea] **done**

## C. Scanning beyond internships (job types)

- Change `DEFAULT_PREFS.levels` so a new account searches intern, entry and graduate roles, driven by the onboarding answer. [P0 / S / code] **exists (entry already default)**
- Add a job-type selector above the scan button, writing the existing `types` field the scan route already accepts. [P0 / S / code] **exists**
- Build broad queries per selected type instead of the fixed `stage/internship/pfe` list in `tiers.ts`. [P0 / S / code] **done**
- Remove the `"internship"` fallback keyword in `jobcloud.ts`; use the user's roles or the selected type. [P0 / S / code] **done**
- Remove the internship default in `builtin.ts` paths; pick paths from the selected types. [P1 / S / code] **done (internship-only searches open the internship listing)**
- Add "Graduate program" and "Trainee" as a level between intern and entry. [P1 / S / idea] **partial: graduate and trainee titles count as entry level**
- Detect PFE postings by their wording (PFE, projet de fin d'études, final-year project, mémoire) and tag them. [P1 / S / code] **done**
- Detect SIVP, CDI, CDD, Karama contracts (Tunisia) and show them as contract chips. [P1 / M / code] **done**
- Separate tabs in the offers list: PFE, internships, jobs, work-study, freelance, with counts. [P1 / M / idea] **done**
- Per-type freshness: PFE offers appear in waves (October to February); job offers age faster. [P2 / M / idea] **done**
- Seasonal hint: "PFE season opens in October" banner with a one-click PFE scan. [P2 / S / idea] **done**
- Map each board's own type labels (Praktikum, stage, internship, trainee) to Khedma types in one table. [P1 / M / code] **done**
- Show the type in every offer card and in the job page header. [P1 / S / idea] **done**
- Let the user set different countries per type (PFE in Tunisia, jobs abroad). [P2 / M / idea] **skipped: P2**
- Count how many offers of each type each source returned in the scan report. [P2 / S / idea] **skipped: P2**

## D. Smarter scanning and filtering

- Learn from actions: offers the user hides or archives lower similar titles and companies next time. [P1 / M / idea] **done**
- "More like this" and "Less like this" buttons on each offer, stored as feedback for ranking. [P1 / M / idea] **done**
- Explain each filter drop in the scan report ("12 dropped: senior", "5: outside chosen countries"). [P1 / S / code] **exists**
- Show dropped offers behind a "Show filtered out" toggle, to catch false negatives. [P1 / S / idea] **exists (widen buttons bring back filtered offers)**
- Salary filter where the posting states a salary, with currency conversion. [P2 / M / idea] **skipped: needs currency rates**
- Language filter: offers in French, English, Arabic or German, detected from the text. [P1 / M / idea] **done**
- Remote, hybrid, on-site as a three-state filter instead of a boolean. [P1 / S / code] **done**
- Distance filter around a city for on-site roles (Tunis, Sfax, Sousse...). [P2 / M / idea] **skipped: P2, needs coordinates**
- Visa sponsorship filter for abroad offers, using the existing sponsors list. [P1 / S / code] **done**
- Deduplicate across sources by company plus normalised title plus city, and show "also on 3 sites". [P1 / M / code] **done**
- Detect reposted offers (same text, new date) and keep the first-seen date. [P2 / M / idea] **exists**
- Expire offers past their deadline automatically, with an "expired" section. [P1 / S / code] **done**
- Re-check old offers' URLs in the background and mark dead links. [P2 / M / idea] **skipped: needs a background job**
- Rank fresh offers higher with a decay curve rather than a hard age cut. [P2 / S / idea] **done**
- Saved searches with names ("Data PFE Tunis", "Remote junior React") and one-click re-run. [P1 / M / idea] **exists**
- Alerts on a saved search: badge in the app when new matches arrive. [P2 / M / idea] **done**
- Skill-gap view per offer: skills asked that the CV lacks, linked to courses. [P1 / M / code] **done**
- Synonym table editable by the user (e.g. "data analyst" = "analyste de données"). [P2 / M / code] **done**
- Negative keywords suggested from hidden offers ("you hid 8 offers with 'commercial'"). [P2 / S / idea] **done**
- Company quality signals: size, sector, Glassdoor-style reviews link, red-flag words. [P2 / M / idea] **skipped: needs review data**
- Score breakdown always visible on hover, not only on the job page. [P2 / S / code] **done**
- Search within results (title, company, city, tags) restored as a client-side filter; the SQL search was removed. [P1 / S / code] **exists**
- Quick toggle in the scan panel to skip slow or failing sources for one run. [P2 / S / idea] **skipped: failing boards now pause on their own**

## E. More sources (all to verify: robots.txt, terms, API)

- Tunisia: Optioncarriere Tunisie (aggregator). [P1 / M / idea] **blocked: robots.txt and terms check**
- Tunisia: ANETI / Emploi.nat public offers. [P1 / M / idea] **blocked: robots.txt and terms check**
- Tunisia: Tunisie Travail. [P2 / M / idea] **blocked: robots.txt and terms check**
- Tunisia: Hi-Interns (internship and PFE platform). [P1 / M / idea] **blocked: robots.txt and terms check**
- Tunisia: company career pages of large local employers (software houses, telecoms, banks), detected through the existing ATS connectors (Workable, Lever, Greenhouse, SmartRecruiters). [P1 / M / code] **exists (few public boards found)**
- Maghreb: Rekrute and Emploi.ma (Morocco). [P1 / M / idea] **blocked: robots.txt and terms check**
- Gulf: Bayt, GulfTalent, NaukriGulf. [P2 / M / idea] **blocked: robots.txt and terms check**
- France: Welcome to the Jungle. [P1 / M / idea] **blocked: robots.txt and terms check**
- France: Hellowork. [P2 / M / idea] **blocked: robots.txt and terms check**
- France: APEC for graduate roles. [P2 / M / idea] **blocked: robots.txt and terms check**
- Europe: EURAXESS for research jobs, PhD and research internships. [P1 / M / idea] **blocked: robots.txt and terms check**
- Europe: EU institutions traineeships (Blue Book, EPSO). [P1 / S / idea] **done**
- International: UN Careers and UN internships, Impactpool. [P2 / M / idea] **blocked: robots.txt and terms check**
- International: ReliefWeb jobs (public API). [P2 / S / idea] **blocked: API needs an approved app name; RSS disallowed by robots.txt**
- Remote: Working Nomads, Remote.co, Jobspresso, EU Remote Jobs. [P2 / M / idea] **blocked: robots.txt and terms check**
- Remote: Wellfound (startups). [P2 / M / idea] **blocked: robots.txt and terms check**
- UK: Totaljobs, Gradcracker (engineering graduates). [P2 / M / idea] **blocked: robots.txt and terms check**
- Germany: StepStone graduate section, Xing jobs. [P2 / M / idea] **blocked: robots.txt and terms check**
- Netherlands: Nationale Vacaturebank. [P2 / M / idea] **blocked: robots.txt and terms check**
- USA: USAJobs (public API, students and recent graduates). [P2 / S / idea] **blocked: robots.txt and terms check**
- More ATS families: Jobvite, Taleo, Oracle Recruiting Cloud, Comeet, Homerun, Factorial, JazzHR, Zoho Recruit. [P1 / M / idea] **partial: Jobvite, Oracle, Homerun done; Factorial, JazzHR, Zoho, Comeet, Taleo blocked (robots.txt or no public feed)**
- Erasmus traineeships: ErasmusIntern. [P2 / M / idea] **blocked: robots.txt and terms check**
- Graduate programs: GraduateLand. [P2 / M / idea] **blocked: robots.txt and terms check**
- Hacker News "Who is hiring" already exists: add "Who wants to be hired" style posting templates for the user. [P2 / S / code] **done**
- Let users submit a career page URL; Khedma detects its ATS and adds it as a tracked company. [P1 / M / code] **exists**

## F. Source reliability

- Repair or retire the six failing connectors from the last check. [P0 / M / code] **done**
- Run `check:sources` daily on CI and open an issue when a source fails twice. [P1 / M / code] **done**
- Per-source health badge in the Sources page: last success, offers last time, error reason. [P1 / S / code] **done**
- Automatic retry with backoff for 429 and 503, respecting `Retry-After`. [P1 / S / idea] **done**
- Per-host concurrency limit so one slow board does not hold the whole scan. [P1 / S / idea] **done**
- Fixture refresh script: save a fresh page per connector for the parser tests. [P2 / S / code] **done**
- Parser contract tests that fail when a board changes its layout. [P1 / M / code] **done**
- Mark sources that block hosted IPs as "local only" in the hosted catalog. [P1 / S / code] **done (mechanism; no board marked yet)**
- Detail-page budget per source, so one source cannot use all 20 detail fetches. [P2 / S / code] **done**
- Cache list pages per source for 10 minutes across users online (public data, shared). [P1 / M / code] **exists (per server instance)**
- Unicode and HTML entity clean-up in one shared function for every connector. [P2 / S / code] **done**
- Normalise city names (Tunis, Tunisie, TN, Grand Tunis) to one place model. [P1 / M / code] **done**
- Normalise company names (SA, SARL, Ltd, Inc). [P2 / S / idea] **done**
- Log per-source timings in the scan report to find slow connectors. [P2 / S / idea] **done**
- Disable a source automatically after five failures in a row, with a notice. [P2 / S / idea] **done (pause for a day)**

## G. Offers and job page UX

- Card layout with company logo, type chip, city, freshness, score and one main action. [P1 / M / idea] **done**
- Keyboard shortcuts on the offers list: J/K to move, S to save, H to hide, A to apply. [P2 / S / idea] **done**
- Bulk actions: hide, archive, add to pipeline for several offers at once. [P1 / M / idea] **exists**
- Sticky filter bar on desktop, bottom sheet on mobile. [P1 / M / idea] **done**
- Infinite scroll or "Load more" instead of one long list. [P2 / S / idea] **exists**
- Skeleton loaders while the list loads. [P2 / S / idea] **exists**
- "New since last visit" badge and divider. [P1 / S / idea] **done**
- Job page: summary block first (role, type, place, deadline, salary), full text below. [P1 / S / idea] **done**
- Highlight CV skills inside the posting text. [P1 / M / code] **done**
- Show the deadline with a countdown and a calendar button. [P1 / S / code] **done**
- Share an offer as a link or copy text for WhatsApp. [P2 / S / idea] **done**
- Notes field per offer. [P2 / S / idea] **done**
- Report a bad offer (scam, closed, wrong type), feeding the filters. [P2 / M / idea] **done**
- Sort options: score, date, deadline, company. [P1 / S / idea] **exists**
- Save filters in the URL, so a filtered view can be bookmarked. [P1 / S / idea] **exists**
- Empty state with a suggested action ("widen countries", "add a role"). [P1 / S / idea] **done**
- Offer comparison side by side, reusing the pipeline compare page. [P2 / M / code] **skipped: P2**

## H. Guided CV builder (steps with questions)

- New "Build my CV" wizard, separate from onboarding, feeding the CV studio. [P0 / L / idea] **done**
- Step 1, goal: which kind of role (PFE, internship, job), which field, which country; this sets the convention (Tunisian, French, European, US). [P0 / S / code] **done**
- Step 2, identity: name, title line, city, phone, e-mail, LinkedIn, GitHub, portfolio; each optional field says why it helps. [P0 / S / idea] **done**
- Step 3, education: school, degree, years, GPA or mention, relevant courses, PFE subject. [P0 / M / idea] **done**
- Step 4, projects: for each project ask "what was the problem", "what did you build", "with what", "what was the result (number)". [P0 / M / idea] **done**
- Step 5, experience: same four questions per internship or job, turned into bullet points. [P0 / M / idea] **done**
- Step 6, skills: chips grouped by category, suggested from projects and experience already entered. [P1 / M / code] **done**
- Step 7, languages with CEFR levels (A1 to C2) and certificates (TOEIC, DELF, IELTS). [P1 / S / idea] **done**
- Step 8, activities: clubs, volunteering, competitions, with one result each. [P1 / S / idea] **done**
- Step 9, template and design choice with a live preview. [P1 / M / code] **done**
- Step 10, review: ATS check, length check, missing sections, then export. [P1 / M / code] **done**
- Bullet writer: turn a plain sentence into an action-verb bullet with a number, offline rules first, AI when a key is set. [P1 / M / code] **done**
- Example answers for each question, from a student in the same field. [P1 / M / idea] **done**
- Progress saved after every answer; resume later. [P0 / S / code] **done**
- Skip any step; the CV still renders without it. [P1 / S / idea] **done**
- Import from an existing CV and only ask the missing questions. [P1 / M / code] **done**
- Import from LinkedIn export (parser exists) inside the wizard. [P1 / S / code] **done**
- Warn on weak bullets ("responsible for", "helped with") with a better suggestion. [P1 / S / code] **done**
- Ask for numbers when a bullet has none ("how many users, how much faster?"). [P1 / S / idea] **done**
- Two-language CV: write once, produce French and English versions. [P2 / L / idea] **skipped: large**
- Photo question only for conventions that expect it, with a "no photo" default elsewhere. [P2 / S / code] **done**
- Tailor step per offer: reorder bullets and skills for a chosen posting, never inventing facts. [P1 / M / code] **done**

## I. CV templates and design

- Promote "Harvard" (already in `DOC_TEMPLATES`) with a description and when to use it. [P1 / S / code] **done**
- Add an explicit "ATS-safe" template: one column, no icons, no tables, standard headings. [P0 / M / idea] **done**
- Rename the Pokémon-named templates (persian, scizor, kakuna, smeargle) to descriptive names for users. [P1 / S / code] **done**
- Template gallery with thumbnails, filters (one column, two columns, ATS-safe, creative). [P1 / M / idea] **done**
- Live preview that updates as the user types, side by side on desktop, tabbed on mobile. [P1 / M / code] **done**
- Font choices limited to ATS-safe families, with a note on each. [P2 / S / code] **done**
- Accent colour presets that pass contrast in print and grayscale. [P2 / S / code] **done**
- Section order drag and drop. [P1 / M / idea] **done**
- Hide or rename sections per CV version. [P1 / S / idea] **done**
- Several CV versions per account (Data, Web, Embedded), each with its own template. [P1 / M / idea] **done**
- One-page fit with a visible "what was shrunk" note. [P2 / S / code] **done**
- Europass export for EU applications. [P2 / L / idea] **skipped: large**
- DOCX export that keeps the template's look (exists): check it in Word and LibreOffice. [P2 / S / code] **exists (manual check in Word and LibreOffice)**
- Cover letter templates matching each CV template. [P1 / M / idea] **done**
- Print stylesheet check: margins, page breaks, no orphan headings. [P2 / S / idea] **done**
- Right-to-left Arabic CV template. [P2 / L / idea] **skipped: large**
- Engineering template with a projects-first layout for students with little experience. [P2 / S / code] **exists**
- QR code to portfolio or GitHub as an option, off for ATS-safe. [P2 / S / idea] **skipped: needs a new dependency**
- Template-specific tips ("Harvard: education first, no colour"). [P2 / S / idea] **done**
- Design tokens shared between the preview and the PDF, so both match exactly. [P1 / M / code] **done**

## J. ATS and content quality

- Show the ATS score (from `ats-check.ts`) live in the studio, with each failing rule clickable. [P1 / S / code] **done**
- Keyword match against a chosen offer: present, missing, overused. [P1 / M / code] **done**
- Parse the exported PDF back and diff it against the content, to prove ATS readability (the PDF check exists, make it visible). [P1 / S / code] **done**
- Spelling and grammar check in French and English, offline dictionary first. [P2 / M / idea] **skipped: no offline dictionary**
- Tense consistency check (past for old roles, present for current). [P2 / S / idea] **done (English)**
- Date format consistency check. [P2 / S / code] **exists**
- Length check per section and total. [P2 / S / code] **done**
- Detect personal data that should not be on a CV in some countries (age, marital status). [P2 / S / code] **exists (ID numbers added)**
- Detect buzzwords and clichés with alternatives. [P2 / S / code] **done**
- Detect invented claims: every bullet must trace to an entry the user typed. [P1 / M / code] **done**
- Readability score per bullet. [P2 / S / code] **done (flag)**
- Show a recruiter-eye heatmap: what is read in six seconds. [P2 / M / idea] **skipped: P2**

## K. Applications and pipeline

- Drag and drop between pipeline columns on desktop and a move menu on mobile. [P1 / M / code] **exists**
- Follow-up reminders surfaced as a daily list ("3 follow-ups due"). [P1 / S / code] **done**
- Templates for follow-up e-mails per stage. [P1 / S / code] **exists**
- Attach the exact CV and letter version sent to each application. [P1 / M / idea] **done**
- Record the channel (site, e-mail, referral, career fair). [P2 / S / idea] **exists**
- Interview dates with time zone and an ICS file (ICS exists for reminders). [P1 / S / code] **done**
- Outcome reasons on rejection, to learn patterns. [P2 / S / idea] **exists**
- Funnel chart: applied, replied, interview, offer, per source and per type. [P1 / M / code] **done**
- Response-time stats per company. [P2 / S / idea] **exists**
- Contacts linked to applications (recruiter, referral). [P2 / S / code] **exists**
- Archive automatically after 60 days with no reply, with an undo. [P2 / S / idea] **done**
- Duplicate check: warn before applying twice to the same company (pref exists). [P1 / S / code] **exists**
- Weekly goal with streak, already shown: make it editable per week. [P2 / S / code] **exists**
- Import applications from an e-mail export (MBOX reader exists): show it in the pipeline page. [P2 / S / code] **done**
- Offer comparison: salary, location, growth, with weights. [P2 / M / code] **exists**
- Kanban card shows next action and its due date. [P1 / S / idea] **done**
- Pipeline filters by type, country, stage age. [P2 / S / idea] **done**

## L. Scholarships (bourses)

- Add major programs as structured entries: Erasmus Mundus, DAAD, Eiffel, Chevening, Fulbright, MEXT, Türkiye Bursları, Stipendium Hungaricum, Swiss Government Excellence, CSC China, GKS Korea. Check which already exist in `programs.ts`. [P1 / M / code] **done**
- Eligibility quiz: degree level, field, GPA, language scores, nationality, then a ranked list. [P1 / M / code] **partial: GPA not modelled**
- Deadline calendar with reminders 30, 14 and 3 days before. [P1 / S / code] **done**
- Document checklist per program with status (passport, transcripts, letters, motivation letter). [P1 / S / code] **exists**
- Motivation letter helper per program, offline outline first. [P2 / M / idea] **done**
- Recommendation letter tracker: who, asked when, received. [P2 / S / idea] **done**
- Language test planner: required score versus current score. [P2 / S / idea] **done**
- Filter by fully funded versus partial. [P1 / S / idea] **partial: full-only filter**
- Country pages with cost of living and visa notes. [P2 / M / idea] **exists**
- Feed health check for scholarship feeds, like job sources. [P2 / S / code] **exists**
- Save and compare programs side by side. [P2 / S / idea] **done**
- Alert when a saved program opens its new call. [P2 / M / idea] **done**

## M. Courses (learn and upskill)

- Recommend courses from the skill gap of saved offers, not only from the CV. [P1 / M / code] **done**
- Free-only filter and certificate filter. [P1 / S / idea] **exists**
- Duration and level filters (beginner to advanced). [P2 / S / idea] **done**
- Track progress per course and show it on the profile. [P2 / M / idea] **done**
- Learning path per target role (Data analyst: SQL, Python, BI, statistics). [P2 / M / idea] **done**
- Add French-language providers (OpenClassrooms, FUN-MOOC) if missing. [P2 / M / idea] **exists**
- Add vendor programs (Microsoft Learn, AWS Skill Builder, Google, Cisco NetAcad) if missing. [P2 / M / idea] **exists**
- Deduplicate the same course listed by several providers. [P2 / S / code] **done**
- Weekly catalogue refresh moved to a shared database online, not per user. [P1 / M / code] **skipped: large**
- "Add to CV" when a certificate is earned. [P2 / S / idea] **partial: copies a CV line**

## N. Interview coach

- Question bank per type (PFE defence-style questions versus job interviews). [P1 / M / code] **exists**
- Timed answer mode with a STAR checklist. [P2 / S / code] **done**
- Record voice and transcribe locally in the browser where supported. [P2 / L / idea] **partial: dictation exists, no recording**
- Company-specific prep page from the offer and the company profile. [P1 / M / code] **exists**
- Technical drills by stack (SQL, React, Python) with short exercises. [P2 / M / code] **done**
- Debrief notes linked to the application in the pipeline (debrief pages exist). [P2 / S / code] **done**
- Salary negotiation script for first jobs in Tunisia and abroad. [P2 / S / idea] **done**
- Mock interview schedule with reminders. [P2 / S / idea] **done**

## O. Dropdowns, forms and components

- One searchable combobox component for countries, cities, roles, skills, schools, with keyboard support. [P0 / M / idea] **done**
- Multi-select with chips and "select all in region" for countries. [P1 / S / code] **done**
- Recent and suggested values at the top of each dropdown. [P2 / S / idea] **done**
- Group long lists (countries by region, sources by family). [P1 / S / code] **done (countries)**
- Date pickers with month and year only where days do not matter (education, experience). [P1 / S / idea] **exists (no day-level date fields for education or experience)**
- Inline validation messages under each field, not only on submit. [P1 / S / idea] **skipped: P1, per form**
- Autosave indicator consistent on every form (exists in the profile). [P2 / S / code] **exists**
- Unsaved-changes warning when leaving a form. [P1 / S / idea] **exists**
- Toasts with undo for destructive actions (hide, archive, delete). [P1 / S / idea] **exists**
- Confirm dialogs that name what will be deleted. [P1 / S / idea] **partial: account delete names everything**
- Consistent button hierarchy: one primary action per screen. [P2 / S / idea] **skipped: P2**
- Empty, loading and error states for every list component. [P1 / M / idea] **exists**

## P. Responsiveness and accessibility

- Mobile audit at 360, 390 and 768 px for every `/app` page; fix overflow and tap targets. [P0 / M / idea] **done (no horizontal overflow on 23 pages at 375 px)**
- Bottom navigation on phones instead of the sidebar. [P1 / M / code] **skipped: the menu drawer covers phones**
- Pipeline board: horizontal scroll with snap on phones, or a list view. [P1 / M / code] **exists (list view)**
- CV studio on phones: tabs for Edit and Preview. [P1 / M / code] **done**
- Tables become stacked cards under 640 px. [P1 / S / idea] **exists (offers switch to cards)**
- Larger touch targets (44 px) on chips and icon buttons. [P1 / S / code] **exists (coarse-pointer sizes)**
- Focus order and visible focus on every interactive element. [P1 / S / code] **exists**
- Screen-reader labels on icon-only buttons. [P1 / S / code] **done (audit: no unnamed control on 26 pages)**
- Live region announcements for scan progress. [P2 / S / idea] **exists**
- Respect `prefers-reduced-motion` everywhere (exists for scroll; check all animations). [P2 / S / code] **exists**
- Colour contrast check in dark theme for chips and badges. [P1 / S / code] **done (chips 7:1 or more dark, 4.7:1 or more light)**
- PWA install prompt and offline shell for reading saved offers. [P2 / M / code] **partial: installable manifest, no offline shell**
- Right-to-left layout readiness if Arabic is added. [P2 / L / idea] **skipped: no Arabic yet**

## Q. Hosted: scalability and performance

- Set `maxDuration` on the scan route and split scans into resumable chunks using the existing `keys` retry field. [P0 / M / code] **done (time budget)**
- Daily cron for automatic scans online, one request per account with auto-scan on. [P1 / M / code] **blocked: Vercel Hobby cron runs once a day and one function stops at 300 s**
- Evict idle Turso connections (the map in `turso.ts` never closes them). [P1 / S / code] **done (LRU cap 40)**
- Plan for the Turso free plan's database ceiling: alert at 80 percent, then upgrade or pool. [P0 / S / code] **done (warning at 80 percent)**
- Move shared public data (course catalogue, scholarship calls, cached job lists) to one shared database instead of copying per user. [P1 / L / code] **skipped: large**
- Batch writes in one transaction during a scan; each query is a network round trip online. [P1 / M / code] **partial: a new offer is one round trip**
- Add indexes for the hot queries (offers by score, by date, by status) and check them with `EXPLAIN QUERY PLAN`. [P1 / S / idea] **exists**
- Cache read-only pages with `revalidate` where data does not depend on the user (landing, guide). [P2 / S / idea] **skipped: pages depend on the language cookie**
- Stream the offers list with Suspense to show the first rows fast. [P2 / M / idea] **skipped: P2**
- Backup restore online: compress in the browser to fit the 4.5 MB request cap (local accepts 60 MB). [P1 / M / code] **done**
- OCR online: bundle the language data or run OCR in the browser with tesseract.js. [P1 / M / code] **done**
- Image optimisation for logos and screenshots with `next/image`. [P2 / S / idea] **n/a: no raster images**
- Bundle size check: lazy-load pdfjs and tesseract only on the pages that use them. [P1 / S / code] **exists**

## R. Security

The detailed security findings are kept in a separate file that is not committed, because the repository is public. See `docs/security-notes-2026-12-08.local.md`.

- Fifteen findings, from P0 to P2, are listed in that file. [P0 / M / code] **done except print tokens and data retention (P2); secret rotation, npm audit and Dependabot added**

## S. Dead code and maintainability

- Run `knip` (or `ts-prune`) to list unused exports, files and dependencies, then delete them. [P1 / S / idea] **done (23 unused exports and one file removed; all dependencies used)**
- Remove `node:sqlite`-only code paths online now that hosted mode uses libsql, or isolate them in one module. [P2 / M / code] **skipped: P2**
- Remove the Chrome path list from `pdf.ts` once the hosted PDF route exists, or keep it only for local mode. [P2 / S / code] **exists (local mode only)**
- Delete untracked audit files (`ux-audit-*.md`) or move them to `docs/`. [P2 / S / code] **skipped: kept local, never committed**
- Split large components (onboarding wizard 464 lines, CV studio 376 lines) into step and panel files. [P2 / M / code] **skipped: P2**
- One place for job-type labels; they are repeated in `apply/fields.ts` and `apply/questions.ts`. [P2 / S / code] **skipped: P2**
- Type the `kv` keys with one registry instead of string literals across files. [P2 / M / code] **skipped: P2**
- Lint rule for floating promises once more code becomes async. [P1 / S / code] **done**
- Remove the `ponytail:` shortcuts that have reached their ceiling, starting with the Turso connection map. [P2 / S / code] **skipped: P2**
- Keep README in step with hosted mode; it still says "no account and no server". [P1 / S / code] **done**

## T. Testing and observability

- Tests for tenant isolation: two accounts never see each other's rows. [P0 / M / code] **done**
- Tests for the hosted route gate (`hostedRoute`) on every new page. [P1 / S / code] **done**
- End-to-end test of sign-up, recovery code, reset, delete. [P1 / M / idea] **partial: unit tests cover tokens, passwords, recovery and rotation; a browser run needs a hosted test database**
- Error tracking (Sentry free tier) on the hosted site, with personal data scrubbed. [P1 / S / idea] **blocked: needs a Sentry account**
- Uptime check on the landing page and the sign-in page. [P2 / S / idea] **blocked: needs an uptime service account**
- Scan metrics per day: sources run, failures, offers found, duration. [P2 / M / idea] **exists (scan runs history)**
- Privacy-friendly usage counts (no third-party tracker), to see which pages are used. [P2 / M / idea] **skipped: P2**
- Lighthouse budget in CI for the landing page. [P2 / S / idea] **skipped: P2**
