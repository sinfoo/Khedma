# Khedma hosted on Vercel, with paid access: design

Date: 2026-12-04. Status: approved by the owner on 2026-12-04 with the two changes below.

## Changes at approval

1. **Launch is free.** The "Pricing and payment" section and delivery step 4 are deferred until the owner decides to sell (selling requires the Vercel Pro plan). Until then: no paid state, the private database is created at the first sign-in with a confirmed e-mail address, and when the Turso plan has no database left, sign-up shows a "registrations are full" page.
2. **Accounts use e-mail and password.** Sign-up, sign-in, e-mail confirmation and password reset, each with its own page in the app's design and languages. This replaces the Google and GitHub sign-in described under "Accounts"; those providers may be added later. Consequences:
   - The shared database holds the authentication library's tables (users, sessions, verification tokens). Passwords are stored only as salted hashes by the library, never by Khedma's own code.
   - The tenant key is the library's stable user id. An account opens the app only after its e-mail address is confirmed.
   - Sign-up, sign-in and reset requests are rate-limited per address, and their answers never reveal whether an e-mail address has an account.
3. **No e-mail at all** (owner, 2026-12-04): no confirmation mail, no mail service, the address stays `*.vercel.app`. Consequences:
   - The e-mail address is only a login name; it is never verified.
   - Password reset uses a one-time recovery code shown once at sign-up (and again after each reset). Losing both password and code locks the account; the owner can delete it on request.
   - Accounts and sessions are Khedma's own code on Node's crypto (scrypt, HMAC-signed cookie), not an authentication library: with no providers and no mail, a library adds an adapter and tables for nothing.
   - Without confirmation, bots can sign up freely, so a user's private database is created at their first write, not at sign-up, and sign-up is rate-limited per IP address.
   - `db()` stays synchronous: it reads the session cookie through Next's request store and opens the user's database with the synchronous `libsql` driver as an embedded replica, so the 290 call sites do not change. To be proven on a Vercel preview before relying on it; fallback is the asynchronous rewrite described below.

## Intent

Khedma runs today on one computer, for one person. The owner wants it published and sold: anyone opens a public URL, signs in, pays 20 DT once for lifetime access, and uses the whole app with their own private data. The owner chose Vercel as the host and three payment methods: Flouci, D17 and bank transfer.

## Goals

- A public production URL on Vercel, deployed from `sinfoo/Khedma` on every push to `main`.
- Accounts. Each signed-in person gets their own profile, CV, offers, applications and settings. Nobody can read or change another person's data.
- Paid access: 20 DT, one payment, lifetime access to the online app. Payment by Flouci (confirmed automatically), or by D17 or bank transfer (confirmed by the owner).
- The pages that go with it: pricing, checkout, payment pending, payment done, terms of sale, and an owner page to confirm payments.
- Every feature that works locally works online, or is replaced by an equivalent listed in this document.
- Local mode keeps working from the same code: `npm run dev` on a laptop, one SQLite file, no account, no payment, no network service.

## Non-goals

- Subscriptions, several price tiers, coupons, automatic refunds, generated invoices.
- A catalogue of offers shared between users. Each user scans their own sources, as today.
- Teams, e-mail notifications, passwords. Sign-in is through Google or GitHub only.
- A hosted AI key paid by the owner. Each user enters their own key in Settings, as today. Without a key the offline engines run.
- The browser extension against the online app. At launch it works with local installs only; online support waits for the final production address.
- Automatic removal of idle accounts.

## Anti-goals

- One user's data visible to another, in any form (pages, API, exports, logs).
- Access opened without a verified payment, or a payment received without access being opened.
- A silent data loss: a write that is dropped without an error.
- Breaking local mode or weakening its localhost-only gate.
- Secrets (API keys, tokens) readable in the repository, the logs, or a database dump.

## Constraints found in the code and the services

- `src/proxy.ts` refuses every request whose Host is not loopback. This stays for local mode.
- `src/lib/db.ts` opens one `node:sqlite` `DatabaseSync` handle through `db()`. About 290 synchronous calls in 27 files use it. Vercel functions have no persistent disk, so a hosted database is reached over the network and every call becomes asynchronous.
- The SQL function `fold` (accent-insensitive search) is registered from JavaScript in `db()`. A remote database cannot run it. It is used in SQL in one place: the search filter in `src/lib/db.ts`.
- Some tables hold data that is the same for every user and large: the course catalogue (about 21,000 rows, rewritten weekly), scholarship calls, and cached public job lists in `kv`. The owner's local database is 52 MB, mostly this data.
- `src/app/api/sources/scan/route.ts` keeps the running scan in memory, one scan for the whole process. `src/instrumentation.ts` starts a 15-minute timer that calls `127.0.0.1`.
- `src/lib/cv/pdf.ts` prints `/print/[id]` with a locally installed Chrome. Two features use it: PDF export, and the PDF check (`checkDocPdf` in `src/app/actions/applications.ts`) that reads the printed text back.
- `src/lib/cv/source.ts` stores the uploaded CV file under `data/cv/`.
- `src/app/api/backup/import/route.ts` accepts restores up to 60 MB.
- `src/lib/provider-keys.ts` stores API keys in the `kv` table and falls back to environment variables.
- `/api/ocr/[...path]` and the Settings page read files from disk at run time.
- Outbound fetches already refuse private hosts (`publicUrlError`, `publicFetch` in `src/lib/sources/http.ts`).
- Vercel: functions stop at 300 seconds; request bodies are capped at 4.5 MB. The Hobby plan allows non-commercial use only and one cron run per day. **Selling access requires the Pro plan.**
- Turso Free: 100 databases, 5 GB, 500 million rows read and 10 million rows written per month. When any limit is reached the databases are blocked until an upgrade (Developer plan, 5.99 USD per month, unlimited databases).
- Flouci has a payment API: the server creates a payment (amount in millimes), the user pays on Flouci's page, Flouci calls a webhook, and the server confirms through a verify endpoint. D17 has no public merchant API. Bank transfers have none.

## Approaches

1. **Vercel + Turso, one database per user (chosen).** Each paying user gets their own SQLite database in Turso. The schema and the SQL stay as they are; isolation is structural because a request only ever opens the signed-in user's database. Cost: every database call becomes asynchronous, and the scan, PDF and file storage are adapted.
2. **Vercel + Postgres, shared tables with a user column.** Same asynchronous conversion, plus a port of the SQL dialect and a `user_id` on every private table, with every query filtered by it. Isolation depends on never forgetting a filter. The largest change.
3. **An always-on server with a disk, one SQLite file per user.** The code stays synchronous and the scan, timer and PDF export work unchanged. Roughly a fifth of the work, about 5 USD per month, and not on Vercel.

The owner asked for Vercel, which rules out 3. Between 1 and 2, approach 1 changes less code and cannot leak across users through a missing filter.

## Design

### Two modes, one code base

An environment variable `KHEDMA_HOSTED=1` selects hosted mode. Without it the app behaves as today.

| Concern | Local mode | Hosted mode |
| --- | --- | --- |
| Request gate | loopback Host only | public; session and paid access required for `/app` and `/api` |
| Private data | `file:data/khedma.db` | the user's own Turso database |
| Shared data | same local file | one shared Turso database |
| Identity and payment | none (single user, free) | Google or GitHub sign-in, 20 DT once |
| CV file | stored in the database | stored in the database |
| PDF export and check | local Chrome | Chromium inside the Vercel function |
| Automatic scan | 15-minute timer | daily Vercel cron |
| Environment API keys | used as a fallback | ignored: only the user's own keys count |

### Databases

Hosted mode has two kinds of database, all in one Turso group so that one group token opens them:

- **The shared database** holds accounts and payments (below) and the data that is the same for every user: course catalogue, scholarship calls, cached public job lists. User requests only read the shared data; a scheduled job refreshes it. The rule for classifying a table: it is shared when its content comes from public sources and does not depend on any user's profile or actions.
- **One private database per paying user** holds everything else.

Data-access layer:

- Replace `node:sqlite` with `@libsql/client`. Local mode opens `file:` URLs through the same client, with shared and private tables in the one local file, so there is one data-access code path and the unit tests keep running against local files.
- `db()` becomes asynchronous and returns the private database of the current request's user. A second accessor returns the shared database. Every repository function that touches a database becomes `async`, and every caller awaits it.
- Transactions written as `exec("BEGIN") ... exec("COMMIT")` become client transactions or batches.
- Guard against forgotten awaits: add the type-aware lint rule `@typescript-eslint/no-floating-promises` as an error for `src/`. A dropped write must fail lint, not pass silently.
- `fold` in SQL: add a stored, folded search column on `jobs`, filled in JavaScript at write time and by a migration for existing rows, and search that column with `LIKE`.
- Schema and migrations: a private database is created with the schema applied. On first use in a server instance, one query checks the migration version and applies what is missing; the result is remembered per instance and per user.

### Accounts

- Sign-in with Google and GitHub through an authentication library, with a signed session cookie. First choice: Better Auth in its stateless mode. The builder must confirm that it yields a **stable tenant key**: the provider name plus the provider's own account id. If it cannot, use Auth.js with JWT sessions, which exposes that id in its `jwt` callback.
- Acceptance test for the tenant key: the same person signing in from two browsers, a week apart, reaches the same account. A Google account and a GitHub account are two separate accounts, even with the same e-mail address.
- The shared database has an `accounts` table: tenant key, e-mail and name from the provider, creation date, access state (none, pending, paid), payment method, payment reference, date paid.
- The private database name is `u-` followed by a hash of the tenant key. It is created through the Turso Platform API **when access is granted**, not at sign-in, so only paying users consume a database.
- `src/proxy.ts` in hosted mode: no loopback check; public paths are the landing page, `/about`, `/guide`, `/pricing`, the legal pages, the sign-in routes, the payment webhook, icons and the manifest. Everything else redirects to sign-in when there is no session cookie. The proxy is only a fast redirect. The real check is in `db()`: with no valid session, or an account that is not paid, it refuses, so no page, action or route can reach private data.
- The existing same-origin check on `/api` stays; the payment webhook and the cron route are exempt and carry their own secrets.
- Account deletion in Settings deletes the private database and the account row, and signs out. Export stays available before deletion.
- A privacy page states what is stored, where (Turso, Vercel), and how to delete it.

### Pricing and payment

One product: lifetime access to the online app, 20 DT. The price is one constant in the code.

Pages, in the app's existing languages and design:

- `/pricing` (public): what the app does, the price, the three payment methods, a button to start. Linked from the landing page.
- `/checkout` (signed in, not paid): choice of payment method.
- `/checkout/pending`: shown while a D17 or bank transfer payment waits for confirmation, with the owner's contact.
- `/checkout/done`: confirmation, with a button into the app.
- Terms of sale and refund policy.
- `/admin/payments` (owner only): pending payments with approve and reject, the list of paid accounts, and a manual "grant access" for cases that need repair.

Flow after sign-in: a paid account goes to the app; any other account goes to `/checkout`.

- **Flouci (automatic).** The server creates a Flouci payment for 20,000 millimes carrying the account's reference, and sends the user to Flouci. Access is granted only after the server itself calls Flouci's verify endpoint and gets a success, triggered by the webhook and again when the user returns. The redirect's own parameters are never trusted. Granting is idempotent: verifying the same payment twice changes nothing.
- **D17 and bank transfer (confirmed by the owner).** The page shows the owner's D17 number or bank details, the amount, and a short reference code unique to the account to write in the payment note. The user then submits the transaction reference they received. The account becomes pending. The owner checks the money arrived and approves in `/admin/payments`; the next page load opens the app.
- The owner is recognised by a list of tenant keys in an environment variable. `/admin` refuses everyone else.
- Granting access creates the private database. If creation fails (Turso quota), the account stays paid, the user sees a "your space is being prepared" page, and the owner page shows the account as needing attention.
- Paid state lives only in the shared database, which no user action or backup restore can write.

### Secrets

- API keys that users save in Settings are encrypted in hosted mode before they are written (AES-GCM with a server secret from the environment) and decrypted on read.
- In hosted mode `providerKey` does not fall back to environment variables, so the owner never pays for a user's AI or job-board calls.
- Server secrets live only in Vercel environment variables: session secret, OAuth client ids and secrets, Turso platform token and group token, key-encryption secret, cron secret, Flouci keys, owner list.

### Files, exports and backups

- The uploaded CV moves from `data/cv/` into a table of the private database, in both modes, with a one-time import of an existing local file. Uploads are capped at 4 MB.
- PDF export and the PDF check keep working online: hosted mode prints `/print/[id]` with a Chromium build made for serverless functions. The print page is opened with a short-lived signed token for that one document instead of the user's session cookie. Local mode keeps the installed Chrome.
- Backup export leaves out shared data. Restore in hosted mode: the browser compresses the backup file (the platform's own gzip stream) before upload, and the server accepts up to 4 MB compressed. A larger backup gets a clear message. This is also how a local install moves online.
- Files read from disk at run time (OCR language data, `package.json`) are included in the function bundle or imported at build time.

### Scans

- The in-memory scan record is keyed by user. A lock row with an expiry in the private database enforces one scan at a time across server instances.
- A hosted scan request works for at most about 280 seconds. Sources not reached are reported, and the page continues them in a follow-up request using the route's existing `keys` parameter. Leaving the page ends a hosted scan at the end of the current request.
- Re-attaching to a running scan from another page works when the same instance answers; otherwise the page shows the lock state and refreshes the results when the scan ends.
- `src/instrumentation.ts` starts no timer in hosted mode. A daily Vercel cron calls a route protected by the cron secret; it refreshes the shared data and starts one automatic-scan request per paid account that has automatic scans switched on.
- Before launch, run the existing `check:sources` script from a Vercel preview to see which job boards refuse Vercel's addresses. Boards that refuse are shown in the Sources page as unavailable online.

### Abuse limits

- A Vercel firewall rate limit covers the scan, AI and checkout routes per address.

## Delivery order

Each step ends deployable, with the unit and end-to-end tests green.

1. **Online shell.** Vercel project linked to the repository, `KHEDMA_HOSTED` flag, hosted proxy gate, public pages live at the production URL including `/pricing`. `/app` online shows a short "opening soon, or run Khedma on your computer" page. The site is live after this step.
2. **Asynchronous database layer** on `@libsql/client`, still local files. No behaviour change. This is the largest step.
3. **Accounts.** Sign-in, tenant key, shared database with `accounts`, shared reference data moved, `db()` bound to the session.
4. **Payment.** Checkout pages, Flouci, D17 and bank transfer with owner confirmation, owner page, private database created on grant. The app opens online for paying users after this step.
5. **Hosted equivalents.** CV file in the database, serverless PDF, bounded and resumable scans, compressed restore, bundled run-time files.
6. **Hardening.** Encrypted keys, account deletion, privacy and terms pages, rate limits, daily cron, `check:sources` from a preview.

## Left to the builder

- Module layout, function names and the exact migration mechanics.
- Choice between Better Auth and Auth.js, decided by the tenant-key acceptance test.
- Which tables are shared, by the rule above.
- The exact folded-search column shape and index.
- The serverless Chromium package and its bundling.
- Wording and layout of the new pages. The pricing page follows the app's existing landing design.
- Test strategy details. The existing unit and end-to-end suites must pass in local mode after every step. Hosted mode adds tests for the proxy gate, tenant isolation (two users never see each other's rows), the paid gate (an unpaid account reaches no private data), Flouci verification (a forged return grants nothing; a repeated webhook grants once) and key encryption.

## Owner tasks (cannot be done from the code)

- Upgrade the Vercel account to Pro before payments open.
- Create a Turso account and a group in a European region; provide the platform token and organisation name.
- Create a Google OAuth client and a GitHub OAuth app for the production URL; provide ids and secrets.
- Open a Flouci merchant account and provide its app keys. Provide the D17 number and the bank details to display.
- Decide the production address (the default `*.vercel.app` name or a custom domain).
- Write or approve the terms of sale and the refund policy.
- Check the legal side of selling online and of hosting other people's CVs (business registration, tax, data-protection declaration).
