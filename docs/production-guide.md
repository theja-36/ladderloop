# LadderLoop: what it takes to run in production

Written 2026-12-04. Nothing in this guide has been bought, signed up for, deployed or switched on. Every setting
named here is listed in `.env.example`, and `external-dependencies.md` ("Where each setting goes") has the same list in
short form.

Each item is one of three kinds:

- **Connect:** the code already has the adapter. You create an account, get a key, and put it in a setting.
- **Build:** an adapter is still missing. It is code work we do, after you choose the provider.
- **Decide:** only you can do it: a contract, a licence, a legal text, a store account.

## 1. The order to do it in

| Step | What                                                   | Kind             | Why this order                                                         |
| ---- | ------------------------------------------------------ | ---------------- | ---------------------------------------------------------------------- |
| 1    | Domain, hosting, database, Redis, file storage         | Connect          | Nothing else works without a server and an address                     |
| 2    | Email (SMTP)                                           | Connect          | Sign-up, password reset, alerts and digests all need it                |
| 3    | AI provider key and spend cap                          | Connect          | Tailoring, letters, coach rewrites and autopilot drafts use it         |
| 4    | First job source (USAJOBS) and the UK sponsor register | Connect + Decide | Discover, alerts and autopilot need real listings                      |
| 5    | Legal pages: privacy policy, terms, AI processing      | Decide           | Required before anyone outside tests uses it                           |
| 6    | Billing (Stripe or another)                            | Build + Decide   | Only when you want to charge                                           |
| 7    | Push notifications (phone and browser)                 | Connect          | Built: generate the browser keys, create an Expo project for the phone |
| 8    | Phone app identity and store accounts                  | Decide + Build   | The app still carries the upstream name and bundle id                  |
| 9    | More job sources                                       | Decide           | Wider coverage, each with its own permission                           |

## 2. Connect: adapters that exist

### Hosting, database, Redis, storage

| Piece        | Choose                                                                                        | Settings                                                                          | Notes                                                                           |
| ------------ | --------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| App server   | Any host that runs a Docker image (a VPS, Fly.io, Render, Railway, a cloud container service) | `APP_URL`, `AUTH_SECRET` (32+ characters), `ENCRYPTION_SECRET`, `TRUSTED_PROXIES` | `Dockerfile` and `compose.yml` exist. One web process; the scheduler runs in it |
| Scheduler    | The built-in one, or an external cron calling the cron route                                  | `CRON_SECRET`                                                                     | Runs job sources, digests, instant alerts and autopilot                         |
| PostgreSQL   | Any managed Postgres (Neon, Supabase, RDS, Cloud SQL)                                         | `DATABASE_URL`, optional `DATABASE_MIGRATION_URL`                                 | Run `pnpm db:migrate` on deploy. Turn on daily backups                          |
| Redis        | Any managed Redis (Upstash, Redis Cloud, ElastiCache)                                         | `REDIS_URL`                                                                       | Rate limits and short-lived state                                               |
| File storage | S3, Cloudflare R2, Vercel Blob, or local disk for one server                                  | `STORAGE_BACKEND` (`s3`, `r2`, `blob`, `local`) and `S3_*` or `BLOB_*`            | Resumes, photos, exports                                                        |
| Domain       | Any registrar; DNS pointing at the host; TLS from the host                                    | (host settings)                                                                   | Also needed for email sending and phone sign-in links                           |

### Email

| Choose                                                  | Settings                                                                       | Notes                                                                                        |
| ------------------------------------------------------- | ------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------- |
| Any SMTP sender (Postmark, Resend, Amazon SES, Mailgun) | `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`, `SMTP_SECURE` | Verify the sending domain (SPF, DKIM, DMARC) with the provider                               |
| Turn on alert and digest email                          | `DIGEST_EMAIL_MODE=smtp`, `INSTANT_ALERTS_PER_HOUR`                            | Off by default. Each person still opts in, with a verified address and one-click unsubscribe |

### AI

| Choose                                                                                                    | Settings                                                                                                                      | Notes                                                                                       |
| --------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| One provider: OpenAI, Anthropic, Gemini, Mistral and others, or a gateway (Vercel AI Gateway, OpenRouter) | `AI_PROVIDER`, `AI_MODEL`, `AI_API_KEY`, optional `AI_BASE_URL`                                                               | People can also bring their own key in Settings → AI                                        |
| Spend limits                                                                                              | `AI_MODEL_PRICES` (from the provider's price page), `AI_MONTHLY_COST_CAP_USD`, `AI_REQUESTS_PER_WEEK`, `AI_CREDITS_PER_MONTH` | With no price set, a capped request is refused instead of guessed                           |
| A local model instead (optional)                                                                          | `AI_LOCAL_BASE_URL`, `AI_LOCAL_MODEL`                                                                                         | Needs a machine running Ollama. Check quality first with `tooling/ops/local-model-eval.mjs` |

Before launch, run the AI paths once with the real key: tailoring, a letter, the LinkedIn coach and an autopilot draft.
All of them have only been tested with stand-ins so far.

### Job listings

Approve sources in Settings, Job sources, signed in with an admin account (D-087). Each approval records its scope and,
for licensed sources, the licence relied on. Reading also needs `FLAG_ENABLE_JOB_SOURCE_FETCH=true`.

| Source                                   | Kind             | What you do                                                                                                       | Then                                                                                                                                                                                                   |
| ---------------------------------------- | ---------------- | ----------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| USAJOBS (US federal)                     | Connect          | Read the terms, request the free key under a role email, approve the source in writing                            | `USAJOBS_API_KEY`, `USAJOBS_CONTACT_EMAIL`, `FLAG_ENABLE_JOB_SOURCE_FETCH=true`. Steps: `product-v2/usajobs-activation.md`                                                                             |
| Greenhouse, Lever, Ashby boards          | Connect + Decide | Get written permission from each employer, or from the vendor, to show their listings                             | Approve each board in `packages/schema/src/job-sources.ts`                                                                                                                                             |
| Himalayas (remote jobs)                  | Connect + Decide | Approve it in writing                                                                                             | Expiry closing is built: listings close when Himalayas says they expire                                                                                                                                |
| Reed (UK)                                | Connect + Decide | Get a key and ask Reed in writing about showing its jobs                                                          | `REED_API_KEY`; boards like `data-analyst.leeds`. Field names are not documented: compare one real response with the fixture first                                                                     |
| Arbeitnow (Germany, Europe)              | Connect + Decide | Agree a paid commercial licence with Arbeitnow (no key needed)                                                    | Boards `latest` or `visa`. Built from the documented response, not checked live                                                                                                                        |
| Job Market Finland                       | Decide + Build   | Accept the terms and get credentials from the KEHA Centre                                                         | Adapter not built: the API is POST with newline-delimited JSON; build once credentials exist                                                                                                           |
| Find an apprenticeship (England)         | Connect + Decide | Register for a free DfE developer key; approve the source (OGL v3.0)                                              | `APPRENTICESHIPS_API_KEY`; board `latest`. The list's container name is unverified: compare one real response first                                                                                    |
| Jobicy (remote, UK and Europe)           | Decide           | Approve the source; its terms allow commercial use with credit (no key)                                           | Boards `uk`, `europe`, `emea` or a European country. Field names from a live response                                                                                                                  |
| JobTech (Sweden, Arbetsförmedlingen)     | Decide           | Approve the source; ads are CC0 (no key needed in a test)                                                         | Boards `latest` or a keyword such as `data-analyst`. Field names from a live response                                                                                                                  |
| Recruitee and Workable (employers)       | Decide           | Approve each source; per-employer boards, no key, no reuse terms stated                                           | Board is the employer's subdomain. Built from the reference, not checked live                                                                                                                          |
| SmartRecruiters and Personio (employers) | Decide           | Approve each source; per-employer boards, no key, no reuse terms stated                                           | Board is the company identifier or Personio account. SmartRecruiters makes one detail call per new posting (20 per read); Personio is read as XML                                                      |
| NAV arbeidsplassen (Norway)              | Connect + Decide | Email nav.team.arbeidsplassen@nav.no for a production token, agreeing to the terms in writing; approve the source | `NAV_API_TOKEN`; boards `alle`, a title keyword (`utvikler`) or with a municipality (`utvikler.oslo`); ø/æ/å written o/ae/a. Up to 20 new ads a read get their text; ads NAV marks inactive are closed |
| Le Forem (Wallonia, Belgium)             | Decide           | Approve the source; CC BY-SA 4.0 open data, credit Le Forem (no key)                                              | Boards `latest` or a title keyword. No job text in the data. The portal caps anonymous calls per day: compare one real record with the fixture first                                                   |
| NHS Jobs (England and Wales)             | Decide           | Ask NHSBSA whether a third-party product may show the feed; approve the source (no key)                           | Boards `latest`, `nurse`, `data-analyst.leeds`. 10 vacancies a page; adverts close on their closing date; pay rarely states a period, so it is usually not shown                                       |
| Jooble (UK and Europe)                   | Connect + Decide | Get a key per country site and Jooble's written permission (its site terms forbid republishing)                   | `JOOBLE_API_KEYS` as `uk=KEY,de=KEY`; boards `uk.data-analyst.leeds`. Built from the docs only; 100 requests a day per key                                                                             |
| Careerjet, EURES, France Travail         | Decide           | Partner agreements or paused access                                                                               | In the registry only; Careerjet forbids storing its results as a feed                                                                                                                                  |
| Adzuna                                   | Connect + Decide | Licence needed once the product makes money; get an app id and key                                                | `ADZUNA_APP_ID`, `ADZUNA_APP_KEY`; boards like `gb.data-analyst`. Built from the documented example, not yet checked live                                                                              |
| Sponsor registers (any country)          | Connect          | Download the file from the official page                                                                          | Upload it in Settings, Sponsor registers (admin account): Check file, then Import it (up to 60 MB). Larger files: the command below                                                                    |
| UK sponsor register                      | Connect + Decide | Download the Home Office CSV yourself; confirm its licence                                                        | `pnpm db:import-sponsors <file> --country GB ...` (see `external-dependencies.md`). Repeat when it is republished                                                                                      |
| Netherlands sponsor register             | Connect          | Save the IND "Public register Work" page (ind.nl) as .html; monthly updates                                       | `pnpm db:import-sponsors <page.html> --country NL --date <YYYY-MM-DD>`. Reuse allowed with the source named                                                                                            |
| Ireland permit list                      | Connect          | Download "Employment permits issued to companies" (.xlsx) from enterprise.gov.ie                                  | `pnpm db:import-sponsors <file.xlsx> --country IE --date <YYYY-MM-DD>`. Reuse under Ireland's PSI licence                                                                                              |
| US sponsor data (H-1B)                   | Connect          | Download the DOL LCA disclosure .xlsx from the OFLC performance data page and save it as CSV                      | `pnpm db:import-sponsors <file.csv> --country US --date <YYYY-MM-DD>`. Only certified H-1B, H-1B1 and E-3 rows; only employer name, city and state are read                                            |

### Gmail: sending, follow-ups and reply alerts (D-084 to D-086)

| What you do                                                                                                                             | Settings                                                                                  | Notes                                                                                                                  |
| --------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| In Google Cloud: enable the Gmail API, add the redirect `<APP_URL>/api/mail/google/callback`, request `gmail.send` and `gmail.readonly` | `FLAG_ENABLE_GMAIL=true`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `ENCRYPTION_SECRET` | Works for test users at once; for the public, Google's verification and a yearly security assessment are needed (O-26) |

Each person then connects their own Gmail from Autopilot, signed in. Applications go only to postings that ask for
them by email; everything else waits for the person's approval.

### Push notifications

| Where    | What you do                                                                                                                   | Settings                                                                                   |
| -------- | ----------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| Browsers | Run `node tooling/ops/vapid-keys.mjs` once and keep the private key secret                                                    | `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (a `mailto:` or `https:` contact) |
| Phones   | Create a free Expo project, add your Apple push key and Google (FCM) credentials there, and build the app with its project id | `EXPO_PROJECT_ID` at build time; `EXPO_ACCESS_TOKEN` only with enhanced push security      |

People turn push on per device (Settings → Preferences). A notification says what happened ("An employer replied")
and links into the app; it never carries a job, an employer or a name.

### Sign-in (optional)

| Choose                                                                                    | Settings                                                                                                                              |
| ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Google, GitHub, Apple, LinkedIn (sign-in only, never profile reading) or any OAuth server | `GOOGLE_CLIENT_ID`/`_SECRET`, `GITHUB_CLIENT_ID`/`_SECRET`, `APPLE_CLIENT_ID`/`_SECRET`, `LINKEDIN_CLIENT_ID`/`_SECRET`, or `OAUTH_*` |

Email and password sign-in works without any of them.

## 3. Build: adapters that are missing

| Adapter                    | Recommended provider               | What we build                                                                                                   | What you supply                                                                  |
| -------------------------- | ---------------------------------- | --------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Billing                    | Stripe (test mode first)           | A `BILLING_PROVIDER=stripe` adapter: checkout, webhooks, plan state. Today only `none` and a test fixture exist | Stripe account, plans and prices, tax and refund terms, `BILLING_WEBHOOK_SECRET` |
| Phone app identity         | Expo build service or local builds | Rename the app, new bundle id and icons, remove upstream team and domain, sign-in deep links on your domain     | Name, bundle id, Apple Developer and Google Play accounts, signing keys          |
| Error reporting (optional) | Sentry or similar                  | Server and app error capture, with personal data scrubbed                                                       | An account and a DSN                                                             |

## 4. Decide: only you

- **Legal:** privacy policy and terms covering AI processing, autopilot (scheduled drafting with the person's AI
  allowance), instant-alert email, the LinkedIn coach's pasted text, and sponsor data. Have a lawyer review the
  sponsorship wording.
- **Pricing:** plans, a student price, trial and refunds.
- **Job sources:** written approval for each one (D-020).
- **Phone app:** name, identifiers, store listings, and whether to ship it at all, or to start with the installable
  web app.
- **Release pipeline:** `docker-publish.yml` still names the upstream image and host. Replace both before running it.
  Every publishing workflow is manual-only now.
- **Reviewers:** for team review and expert coaching, who reviews, on what terms.

## 5. Checklist before the first real user

1. Deploy with real secrets, run migrations, and check `/api/health`.
2. Send yourself a sign-up email, a password reset and an alert email.
3. Run one tailoring, one letter, one coach rewrite and one autopilot run with the real AI key. Read the output.
4. Import the UK register. Look up three employers you know are on it and one you know is not.
5. Turn on one job source. Compare one real response with the test fixture.
6. Export and then delete a test account; check that nothing is left.
7. Restore a backup into a scratch database.
8. Publish the privacy policy and terms.

Nothing on this list is done yet.
