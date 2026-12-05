# Progress Log

## 2026-12-05: Audit log screen (D-091)

- Settings, Audit log: every operator action newest first, one sentence each with the operator's own reason, note,
  scope or file after it, filterable (everything, operator roles, bans, job sources, boards, sponsor registers), with
  Show older. `operators.audit` endpoint, operators only.
- New `operator_action` table (migration `20261205101857_operator_action`) for actions that had no record: board
  add, change, pause, resume, stop, remove and read now, and sponsor register removal. Written after the action
  succeeds; a refused action records nothing.
- Checked in tests: all kinds combined in order, each filter, and paging 110 entries recorded in the same
  microsecond without a gap or repeat. Checked in the local preview: pausing and resuming the dev Jobicy board appear
  at once; desktop and phone layouts.
- Not covered: actions taken before this change (board changes, reads started by hand, register removals) were never
  recorded and can't be recovered.

## 2026-12-05: Banned accounts screen (D-090)

- Settings, Banned accounts: the accounts banned now (who banned them, why, until when), Ban an account by exact email
  or username (until lifted or 1, 7, 30, 90 or 365 days; a reason is required; confirmation says what happens), Lift
  ban (reason required), and the history in `account_ban_change` (migration `20261205092314_account_ban_change`).
  `operators.bans.{view, ban, lift}` endpoints, operators only. A ban deletes the account's sessions.
- Operators can't be banned and nobody bans themself; ban and operator grant lock the account row. The Operators
  screen now says when a found account is banned.
- Checked in the local preview with a synthetic account (since removed): a 7-day ban, the operator refusal, lift, and
  the phone layout. Not checked live: a banned account's sign-in attempt (the sign-in library's own check, unchanged).

## 2026-12-05: Operators screen (D-089)

- Settings, Operators: the current operators (with a warning for any without two-step sign-in), Add an operator by
  exact email or username (masked email shown; verified accounts only; a reason is required), Remove (never the last
  operator, checked under a row lock), and the history of changes in `operator_role_change` (migration
  `20261205010858_operator_role_change`). `operators.*` endpoints, operators only.
- Better Auth's admin plugin endpoints (`/api/auth/admin/*`, all 15 in 1.7.23, and any new `/admin/` path) answer
  404, so roles change only through Settings, Operators. Checked in tests and against the local app (sign-in unaffected).
- Checked in the local preview: the single operator can't be removed; an unverified account is refused with a reason.

## 2026-12-05: Sponsor registers screen (operators)

- Settings, Sponsor registers: each register LadderLoop can import (UK, US, Netherlands, Ireland) with what it holds,
  the official download page and how to get the file. Upload the file as published (CSV, the Irish .xlsx or the
  Dutch page saved as .html, up to 60 MB): Check file reads and validates it in a transaction that is rolled back,
  reporting counts, malformed rows by reason and the first employers read; Import it replaces the register in one
  transaction; Remove deletes a register. Each import is recorded in `sponsor_register_import` (migration
  `20261205005421_sponsor_register_import`) with who imported which file.
- Larger files (the US disclosure data) still go through `pnpm db:import-sponsors`.
- The operator check is shared by the job-source and register screens (`listings/operator.ts`).
- Checked in the local preview with a synthetic register: check, import, history, remove, phone width.

## 2026-12-04: Edit source terms (operators, D-088)

- Settings, Job sources: Edit terms on each source changes its status (not reviewed, licence required, prohibited),
  restrictions, evidence (kind, link, date read, note) and credit line, with a reason. Each save is a new version in
  `job_source_terms` (migration `20261204225029_job_source_terms`); the history shows who changed what and when, and
  "Use the registry's text" goes back to the code's version.
- The newest version applies everywhere: the fetch gate, approvals, the admin view and the credit line on listings
  (now sent by the server). A change after an approval is flagged so the operator re-reads it.
- Checked in the local preview: an edit to Jobicy saved, the history and the re-read warning showed.

## 2026-12-04: Manage boards (operators)

- Settings, Job sources, Boards: every board from every source, searchable, with a filter for boards needing attention
  or paused. Each shows its interval, next read, stored listings, failures in a row and how many people have saved or
  applied to its listings, with Read now, Pause/Resume, History, Edit (name and interval, 15 minutes to 7 days), Stop
  and close, and Remove.
- Remove deletes a board's listings, so it is refused while anyone has saved, hidden, applied to or queued one of
  them; Stop and close pauses the board and closes its open listings instead, keeping people's records.
- Checked in the local preview: edit saved, stop and close, resume, phone width.

## 2026-12-04: Source run history (operators)

- Settings, Job sources, Recent reads: the recorded reads, newest first, filterable by board and outcome, with counts
  for the last 24 hours, rows read, new, updated and closed listings, time taken, HTTP status, size and the reason in
  plain words. Each board has a History button that filters to it. `GET /discover/sources/runs` (operators only).
- The poller keeps the last 50 reads per board; reasons are short codes, never vendor text.
- Checked in the local preview with four synthetic read records, at desktop and phone width.

## 2026-12-04: Read a board now (operators)

- Settings, Job sources: each board has Read now, Pause/Resume, its last read and the result of a manual read in
  words. Read now skips the schedule only: the approval, reader, reading switch, settings and host budget still apply,
  and a pause, a stop after failures, a source's back-off and another read in progress are respected and explained.
- `POST /discover/sources/boards/{id}/read` (operators only). Checked in the local preview: with reading switched off
  it reads nothing and says so.

## 2026-12-04: Job sources admin screen (D-087)

- Settings, Job sources (operators only): every registry entry with its terms, restrictions, evidence, the settings
  it needs (shown only as set or not set), its boards and the approval history. Operators approve a source with a
  scope (and a licence reference where one is needed), revoke it, and add boards with each reader's own rules.
- Approvals are stored in `job_source_approval` (migration `20261204201816_job_source_approval`); the poller and
  Discover's coverage read them. A prohibited source, the link reader and entries with no reader can't be approved.
- Fix: listings now carry their registry id, so the credit line shown matches the source (JobTech, NAV and others
  have registry ids that differ from their reader's name).
- Checked in the local preview with a synthetic operator account: approve, board added, phone width, no console errors.

## 2026-12-04: Le Forem, NHS Jobs and Jooble adapters (built in parallel)

- Le Forem (Wallonia; CC BY-SA 4.0 open data on odwb.be): from the dataset metadata, as the records endpoint was over
  its anonymous daily cap; no job text in the data.
- NHS Jobs (England and Wales; XML, no key): shape checked against the live feed; 10 vacancies a page, so adverts close
  on their closing date rather than by absence. Terms for third-party products were not found.
- Jooble (UK and European country sites): from the documentation only. The poller can now read with POST and put a
  key in the URL path; `JOOBLE_API_KEYS` holds one key per country site (`uk=KEY,de=KEY`).
- All three stay off until approved. Checks: typecheck 21/21, lint, boundaries; adapter tests 90.

## 2026-12-04: NAV Norway adapter

- `adapters/nav.ts`: NAV's arbeidsplassen feed is a change log, so each read starts 12 hours back (`If-Modified-Since`),
  keeps each ad's latest entry, never closes by absence and closes the ads NAV marks INACTIVE (`closeListings`). New
  ads get their text from one call each (20 a read); stored ads keep theirs. Contact details in ads are never read.
- Boards: `alle`, a title keyword, or either with a municipality (`utvikler.oslo`); æ, ø, å are written ae, o, a.
- Checked against a real feed page and ad read with NAV's published test token: all 471 active ads on the page parsed.
  The ad sits under `ad_content`, not `json` as NAV's page says. Needs `NAV_API_TOKEN`; off until approved.

## 2026-12-04: SmartRecruiters and Personio adapters

- The poller can read XML feeds (`listings/xml.ts`: no package, document type declarations refused) and complete a
  list with one detail call per new posting (`listings/details.ts`; stored postings keep their text, so an unchanged
  board costs one request). Postings left for later make the read incomplete, so nothing is closed because of them.
- Personio adapter (XML, per employer; the board's name is used when a position has no subcompany) and SmartRecruiters
  adapter (list plus up to 20 detail calls per read; host budget 21 requests per tick). Both checked against real
  public responses; fixtures are synthetic. Both stay off until approved.
- Fix: `registerBoard` now stores the adapter's registry id (JobTech's is `jobtech-sweden`, apprenticeships'
  `find-an-apprenticeship`), so approval and attribution match.

## 2026-12-04: More UK and European job sources

- Researched 30 UK and European sources against their official pages (`docs/product-v6/uk-europe-sources.md`).
- New adapters, all off until the owner approves each source: Find an apprenticeship (England, DfE, needs
  `APPRENTICESHIPS_API_KEY`), Jobicy (remote jobs for the UK and Europe), JobTech (Sweden, CC0), Recruitee and
  Workable (per-employer boards popular in Europe).
- Registry-only entries with their terms: SmartRecruiters and Personio (planned), NAV Norway, Le Forem, NHS Jobs,
  France Travail, EURES, Careerjet, Jooble.
- Checks: typecheck 21/21, lint, boundaries; schema 260, env 73, api 3,386 tests passing (adapters 56).

## 2026-12-04: UK and Europe, steps 4 to 6 (visa figures, Europass, European sources)

- Visa figures (`visa-facts.ts`, listing detail "Published visa figures"): UK, Netherlands and Ireland, each from its
  official page with the date read; no German figures (page blocked automated reading). Facts to check, never a
  decision.
- Europass option in the Market tab (EU and EEA countries; not the UK).
- Adzuna currencies for the UK and European sites; Arbeitnow adapter (licence required for commercial use); Job
  Market Finland in the registry only (needs KEHA credentials).
- Checks: schema 260, resume market 48, adapters 41, Market tab web tests 23 passing.

## 2026-12-04: UK and Europe first (steps 1 to 3 of `product-v6/uk-europe-focus.md`)

- Country pickers put the UK and Europe first with one-tap picks; markets gain a `focus` flag (`FOCUS_MARKETS`,
  `focusFirst`).
- Markets and CV conventions for BE, AT, DK, FI, NO, PL, PT, LU (unreviewed; written from neighbouring guidance).
- Sponsor importers for the Netherlands (IND public register, work) and Ireland (employment permits issued to
  companies); `packages/db/src/table-files.ts` reads .xlsx (Node's zlib, no package) and saved web-page tables, so the
  command takes the files as published. Checked locally against the real Irish 2026 file (9,098 rows), which is not
  stored in the repository.
- Denmark: the SIRI certified-companies pages returned "not found"; not built.
- Checks: schema 258, db table readers 3, sponsor database tests 14 passing.

## 2026-12-04: US sponsor data and a Reed adapter

- US sponsor importer (`usLcaImporter`, `pnpm db:import-sponsors <file.csv> --country US`): the Department of Labor's
  LCA disclosure file in the FY2026 record layout (read from the DOL PDF), saved as CSV. Only certified H-1B, H-1B1 and
  E-3 rows; only employer name, city and state are read; the file's contacts, agents and preparers are never read or
  stored. Denied and withdrawn rows are skipped (not counted as malformed). Lookups say "certified H-1B labor
  condition application" and that it is not a visa approval and says nothing about the job.
- Reed adapter (`adapters/reed.ts`, `REED_API_KEY`, boards like `data-analyst.leeds`): Reed documents only labels, not
  JSON names, so the names are inferred and marked unverified; a response that does not match yields nothing and the
  poller quarantines it. Entries without a Reed link are skipped; pay is left out (no period or currency stated). The
  registry entry `reed` is unreviewed: Reed's reuse terms are not stated.
- Tests: US import (certified only, no contact data stored, wrong file refused), Reed fixture and mismatch cases.
- Not done: no real DOL file imported; no real Reed response compared.

## 2026-12-04: push notifications and Himalayas expiry

- Himalayas: listings keep the source's expiry (`job_listing.expires_at`) and the scheduler closes them when it passes
  (`listings/expiry.ts`), as Himalayas requires. The registry note no longer lists it as missing.
- Push (`features/push`, table `push_subscription`): phones through Expo's push service, browsers through Web Push
  implemented with Node's crypto (RFC 8291 encryption, RFC 8292 VAPID), no new package. Messages carry a kind, a count
  and a link; the words are fixed on the device ("An employer replied"), so no job, employer or name reaches a lock
  screen. Browser endpoints are limited to the browsers' own push services. A device belongs to whoever signed in on it
  last; gone devices are deleted; sign-out turns push off on that browser or phone.
- Sent for: instant matches, scheduled autopilot packets, employer replies, follow-ups sent. Turned on per device in
  Settings → Preferences (web and phone). `node tooling/ops/vapid-keys.mjs` makes the browser keys locally.
- Tests: encryption decrypted as a browser would, the VAPID signature verified with the public key, endpoint
  allowlist, device ownership and moves, gone-device removal, export without tokens.
- Also fixed after the full run: the scheduler test now stubs listing jobs (it timed real database steps), and the
  autopilot route list includes `sent`. Five Chromium journeys failed under the full parallel run and passed alone.
- Not done: no real push was sent (no keys or Expo project); not checked on a device or in Safari.

## 2026-12-04: autopilot that applies by email, follows up and reports replies (D-083 to D-086)

- Owner's decisions (D-083 to D-086): tailoring adds only skills the person confirmed, others become yes/no questions;
  applications are sent only to postings that ask for them by email, from the person's own Gmail, under a consent given
  signed in; one follow-up at most; Gmail is connected at the person's choice and only autopilot's threads are read.
  Job boards are never automated (D-003 unchanged).
- Tailoring and scores (`packages/resume/src/job-tailor.ts`): adds confirmed skills the posting asks for, asks about
  the rest, and scores match (rubric lol-jd-terms) and format (the editor's Check), both 0 to 100 and shown on every
  packet. "Do you have X?" yes saves the skill to Knowledge.
- Sending (`autopilot/send.ts`): apply-by-email detection (`utils/apply-by-email.ts`: employer's own domain, no
  free-mail), fake-job screen, both thresholds, a letter from confirmed facts with no blank (the "why this company"
  line is left out, never invented), daily limit, kill switch. The send row is the claim (never sent twice); the
  tailored resume is saved as its own copy and attached as PDF; the application moves to Applied with a note; a copy
  can go to the person. Every other packet waits for approval as before, with the reason shown.
- Gmail (`features/mail`): Google consent with PKCE and a one-time state bound to the signed-in person, tokens sealed
  with ENCRYPTION_SECRET and refreshed, disconnect revokes. Callback `/api/mail/google/callback`.
- Follow-ups and replies (`autopilot/mail-jobs.ts`, scheduler): reads only autopilot's threads; an employer reply
  notifies at once ("reads like an interview") and stops everything; otherwise one follow-up in the same thread after
  the chosen days. Weekly LinkedIn list notice (`linkedin-weekly.ts`), opt-in.
- Design choice: the person picks a resume template for applications (only the look changes).
- Adzuna adapter (`adapters/adzuna.ts`, boards like `gb.data-analyst`, keys `ADZUNA_APP_ID`/`ADZUNA_APP_KEY`), from
  the documented example response; still needs Adzuna's licence and approval. Reed was not built: its page does not
  state the JSON field names.
- Web: Autopilot has a Sending, follow-ups and design panel, a Sent for you list, scores and send status per packet,
  yes/no skill questions; Today words reply, follow-up and LinkedIn notices. Phone: scores, sent list, yes/no skill
  answers, Gmail status (connecting is on the web).
- Export includes sends and the mailbox address (never tokens); deletion cascades; the outbound guard now pins sending
  to the two consented paths.
- Not done: nothing was sent through a real Gmail account (stand-in only); Google verification; Adzuna checked live;
  push to phones; Himalayas expiry closing; Reed.

## 2026-12-04: phone screens for Autopilot and the LinkedIn coach; production guide (same branch)

- Phone app: Career → Apply now has Autopilot and LinkedIn coach (`apps/mobile/app/(app)/career/{autopilot,linkedin}`,
  `src/features/{autopilot,linkedin}`, `src/data/autopilot.ts`). Autopilot shows on, paused or off, what waits, today's
  limit, and lists the packets ready to review and the ones that need input, with the same grouping rule as the web
  and server. An item shows why it was prepared, its drafts (accept or reject one by one), its questions (letter
  answers typed on the phone; the others on the web) and Not for me with a reason. The app can pause autopilot and ask
  for a run; turning it on and resuming need a signed-in web session (D-082), because the app signs in with a token,
  and the screen says so. Approval stays on the queue, one packet at a time. Nothing is sent.
- The coach takes the person's headline, About and skills, scores them with the shared engine, shows the reasons, and
  proposes rewrites from their resume and, on request, their AI model. Each suggestion is copied by the person. Its
  wording is shared with the web (`coach-text.ts`) so translations carry over. Experience entries and the LinkedIn
  data export stay on the web for now. Storyboard and guest modes show a short explanation instead.
- `docs/production-guide.md`: what to connect (adapters that exist), what to build (billing, push, US sponsor data,
  phone identity), what only the owner decides, and a launch checklist.
- Sign-in page no longer says "Free and open source" (an upstream claim).
- Checks: mobile typecheck, `test:ci` 42 suites and 153 tests (4 new), motion check, lint, boundaries and catalog sync
  pass. Not run: a simulator or a device; the screens have not been seen on a phone.

## 2026-12-04: full audit of the LadderLoop branch, and fixes (same branch, uncommitted)

- Audit: seven areas (autopilot, LinkedIn coach, resume markets, discovery, server security, web quality, platform),
  each finding re-checked by a second reviewer, then a completeness pass. Every confirmed code finding below is fixed;
  what needs the owner is in `product-v6/ladderloop-plan.md` ("Status") and `external-dependencies.md`.
- Broken build fixed: a comment in `app-shell.tsx` broke the web typecheck; `autopilot/draft.test.ts` imported `vitest`
  (boundaries); two non-null assertions failed lint; 461 new strings were missing from the catalogs; `docs/spec.json`
  lacked the LinkedIn routes; a stale `packages/api/node_modules/.vitest-cache` stopped every API test from loading.
- Security: an API key or assistant could undo the autopilot kill switch (`resume`); it now needs a signed-in session
  like switching on (D-082), with a test.
- Autopilot: the daily cap is re-checked under the person's lock, so a manual and a scheduled run cannot exceed it
  (items take the run's clock); `runNow` no longer spends its slot when paused or in quiet hours; one shared rule
  (`isAwaitingReview`, `isAskingInput` in the schema) now drives the inbox list, its counts and Review next, so
  approved, taken or applied packets leave the inbox; a packet whose address is queued under another application is
  set aside instead of waiting forever; a model letter with a `[placeholder]` keeps the local, fillable draft; a `$`
  in a person's answer is kept as typed; the web blank rule matches the server; the form refuses more than 25 a day.
- Discovery: daily and weekly digests leave out listings with strong scam signs, like alerts and autopilot; sponsor
  names drop legal forms only at the end ("AG Barr plc" no longer matches "Barr Ltd"; re-import a register to refresh
  stored keys); instant alerts take the people checked longest ago first, so no one past the first 100 is starved; a
  failing scheduler step no longer stops the next; the newest register per market is used; every Discover row shows
  its screening label (D-079), the quiet "No scam signs found" included.
- LinkedIn coach: a card remounts when its proposed wording changes (no stale text or decision after a recheck or a
  second AI answer); titles no longer read "Headline, Headline".
- Market tab: the fit chip names the countries; the accepted list reads "Undone" from the resume itself, so undo from
  the toast or the editor shows; a skipped empty-entry suggestion stays skipped after edits.
- Account export now includes autopilot settings and items, saved searches, listing states and listing alerts; the
  deletion test covers them.
- Rename finished: about 60 interface strings, the HTML shell, service worker, digest email subject, unsubscribe page,
  MCP guard, prompts and helper messages use `APP_NAME`; existing translations were carried over to `{appName}`.
- Smaller: field focus adds a 2px ink outline (the yellow ring alone was about 1.4:1); the wax seal follows theme
  tokens; on phones the Applications tab carries the Autopilot count and is current on its page; Today words autopilot
  and saved-search notices itself; the PWA Documents shortcut opens Documents; font notices list Bricolage Grotesque
  and Figtree instead of Instrument Serif; `.env.example` has `INSTANT_ALERTS_PER_HOUR`; stray
  `tsconfig.tmp-linkedin.json` removed; `E2E_CHANNEL=chrome` runs journeys on the installed Chrome (video off then).
- New tests: kill-switch credential test, dollar-sign fill test, inbox grouping, register near-misses, export rows, and
  `tests/e2e/specs/autopilot.spec.ts` (on, pause, resume, axe, no outside requests).
- Checks: typecheck 21/21, lint, catalogs, boundaries clean. Package tests on PostgreSQL and Redis: 20/20 tasks, api
  3345, web 1292 (9 skipped), server 258, resume 434, pdf 494, all others passing. Chromium journeys on installed Chrome:
  every spec passes except the host-WebKit form-fill specs (WebKit is not installed here) and the extension specs
  (not run); sample-listing journeys 27 passed, 2 skipped. Not run: WebKit, mobile, screen reader.
- Environment: the review database containers were missing, so `lol-review-pg` and `lol-review-redis` were recreated
  (pulling the `postgres:18` image again).
- Still open (code): no mobile screens for autopilot, coach or markets; market choice not saved per resume; engine
  messages and server sponsor text are English only; ATS check per market; five D-079 signals; US sponsor importer;
  browser journeys for the coach and Market tab; data-model, threat-model and privacy docs do not cover the new tables.

## 2026-12-04: LadderLoop backend: sponsors, alerts, autopilot (same branch, uncommitted)

- Sponsors: streaming Home Office CSV importer (`pnpm db:import-sponsors`, atomic batch replace, rejected rows counted,
  country keyed, GB only); conservative name matching (exact, same words, spacing-only as a possible match, never prefix);
  `sponsors.lookup` and `sponsors.registers`; the listing explanation and the Discover filter use the result.
- Instant alerts: per-search `off | instant | daily`; one message and one in-app notice per person per run; opt-in, verified
  address, one-click unsubscribe, no private subject, `INSTANT_ALERTS_PER_HOUR` cap; never for scam-flagged or closed
  listings; `push` channel interface only (E-7).
- Autopilot (D-077, D-082): settings (off by default), kill switch, daily cap, quiet hours, scheduled and rate-limited
  `runNow`, inbox, counts, dismiss with learning, proposals and questions, `reviewNext` (read only). No approve-all.
  Migration `20261204100848_ladderloop_sponsors_alerts_autopilot`. Design in `docs/product-v6/alerts-and-autopilot.md`.
- Checks: `pnpm typecheck` 21 of 21 tasks; api suite with the test database 155 files, 3335 tests (4 timed out under
  load, all three files then passed alone: 66 tests); schema 37 files, 257 tests; utils 24 files, 272 tests; new tests:
  autopilot 18 integration and 16 unit, sponsors 12, alerts 11, csv-stream and sponsor-name unit tests; guard test extended
  (autopilot has no network, mail, approve or take path, no approve-all route); lint clean and `docs:gen` run.
- Not done: no web or mobile screens; no real register file imported (owner downloads it, E-9); no push provider; email
  delivery stays off until `DIGEST_EMAIL_MODE` is configured; AI drafting path tested with fakes only, not a real provider.

## 2026-12-04: LadderLoop look, "paper and ink" (D-081, same branch, uncommitted)

- Web app, shared UI, PDF shell, brand assets and docs restyled to a comic, minimal, premium look: paper and ink surfaces,
  1.5 to 2px ink outlines, hard offset sticker shadows, one yellow accent used as a fill with ink text, Bricolage Grotesque
  700 titles. Done through tokens in `packages/ui/src/styles/globals.css`, the UI primitives, then the app components.
- Art: watercolour (`desk-scene`, `public/doodles`, `public/illustrations`) removed; 17 inline SVG comic drawings behind the
  unchanged `Doodle` API, plus `ComicHero`, `Burst`, flat `Stamp`s. New logo, favicons, PWA icons and OG images.
- Docs: `docs/product-v6/design-system.md` (replaces v5's), `apps/web/DESIGN.md` updated. Mobile untouched.

## 2026-12-04: LadderLoop resume markets engine (same branch, uncommitted)

- Country-aware resume engine, pure TypeScript, no UI or API wiring yet. Data: `packages/schema/src/resume/market-profile.ts`
  (`MarketResumeProfile` zod schema; 17 markets US, CA, GB, IE, DE, FR, NL, ES, IT, SE, CH, IN, AE, SG, AU, NZ, JP, each with
  a source note per rule, marked a convention and unreviewed). `MARKETS` gained CA, IT, SE, CH, AE, SG, NZ, JP
  (`VERIFIED_JOB_SOURCES` untouched; `docs/region-support.md` table updated).
- Engine in `packages/resume/src/market-*.ts`: `marketResumeCheck` (typed findings with proposals), `applyMarketPreset`,
  `marketDetailPrompts`, proposal apply/revert helpers, a conservative US/UK spelling list. Explained in
  `docs/product-v6/resume-markets.md`.
- Every automated change is a proposal accepted one by one and revertible; presets only hide, rename and reorder; the one
  removal (a contact-line personal detail) comes from a check finding and keeps the removed field for revert. Nothing is
  generated: missing items are questions or empty draft entries.
- Checks: resume typecheck and schema typecheck pass; resume tests 33 files, 409 tests passed (47 new in `market-check.test.ts`);
  schema tests 37 files, 257 passed (5 new in `market-profile.test.ts`, `markets.test.ts` updated); lint clean on changed
  files; `turbo boundaries` no issues.
- Not done: no UI (web editor, mobile) or API wiring; no local-expert review of any market rule (all unverified); no
  rendered-page measurement (length uses authored pages and a rough word budget); no translations of messages or section
  titles; Japanese rirekisho unsupported; section reordering never moves a section between columns.

## 2026-12-04: phone app brought to "morning post", phases 1–2 (same branch, uncommitted)

- Plan approved by the owner for colour, type and art only; the app icon, splash art, logo and identity (name, bundle id
  `me.rxresu`) are untouched and wait on the owner's decision.
- Tokens (`apps/mobile/src/ui/tokens.ts`): v5 colours for both themes (coral accent, warm paper neutrals, per-theme stage
  colours, an `art*` palette), warm web shadows plus `shCard` for resting cards, softer radii (6 · 10 · 12 · 14 · 18 ·
  24). Splash background colours `#F6F2EA` / `#171512`. The recording button's stop state uses `dangerFill`.
- Type: Bricolage Grotesque SemiBold (OFL, static TTF from `@expo-google-fonts/bricolage-grotesque` 0.4.1, file only)
  replaces Instrument Serif for titles, headings, section headings and big numbers, about 2 pt smaller with the web's
  tracking. Serif-only glyph offsets removed; Bricolage not yet measured on a device (`FIDELITY-LOG.md`).
- Art: employer monograms are postage stamps (`src/ui/Stamp.tsx`) on Today, Applications, search and Trash, with inks
  shared with the web through `@reactive-resume/utils/stamp`. Five watercolour doodles (about 135 KB) on the full empty
  states: first job, insights, calendar, offers, facts. Paper confetti (`src/ui/Confetti.tsx`) when an application moves
  to Offer or closes as accepted, with the success haptic; off under reduced motion. Motion timing is unchanged.
- Checks: mobile typecheck passes; `test:ci` 41 suites, 149 tests passed; `check-motion.sh` clean; `check:bundle`
  exports both platforms; web and utils typecheck pass; utils stamp test 2 passed; lint and format clean on changed
  files. Not run: simulator captures or fidelity runs (no device check of the new font yet).

## 2026-12-04: "morning post" follow-up: brand assets, public pages, browser journeys (same branch, uncommitted)

- Brand: one-colour stamp mark (`BRAND_MARK_PATH`: perforated stamp, sunrise, road) replaces the document placeholder in
  the web page credit and the Insights export watermark. Favicon (16/32/48), PWA, Apple touch and maskable icons
  rendered from `favicon.svg`; manifest colours `#F6F2EA`. New share images `opengraph/banner.jpg` (desk scene) and
  `opengraph/ats-checker.png` (the old one still said Rx Resume and rxresu.me); `opengraph/logo.svg` is the stamp.
- Public pages: the resume web page and its password and not-shared pages (`packages/pdf/src/html/document.ts`) use the
  v5 colours and Bricolage Grotesque titles; the offline page is restyled with the stamp (service worker cache
  `lol-offline-v2` so installed apps fetch it). `apps/web/DESIGN.md` rewritten for v5.
- Fixed: the production build failed (prerender preloaded the removed Instrument Serif; now Bricolage and Figtree, and
  `@fontsource/instrument-serif` is gone). Art idles looped forever, so pages never settled; they now play a few
  cycles (about 13 s at most). Onboarding choice cards hid the real input under the label; it now covers the card.
  Narrowing a window to phone width left the sidebar column for a frame; the shell grid now also switches by CSS.
  Settings content columns can shrink (`minmax(0,1fr)`). Board "Drop a card here" hint darkened for contrast.
- Checks: typecheck 21/21 and lint clean; web tests 1246 passed, 9 skipped; pdf HTML tests 14 passed; production build
  passes; Chromium journeys (installed Chrome) 94 passed, 12 skipped, host-WebKit specs not run (no WebKit on this
  machine). axe (WCAG 2.2 AA) on Today, Discover, Applications list/board/calendar/workspace, Documents, Career,
  Offers, Settings, Trash and the editor in light and dark: clean apart from the editor's 18 px drag handles
  (pre-existing; they grow to 44 px on touch screens). No screen-reader pass.
- Not done: the Expo mobile app still carries the upstream identity and the v4 palette; it ships to the stores on push
  to main, so it needs its own change.

## 2026-12-01: "morning post" redesign of the web interface (branch `design/morning-post`, uncommitted)

- Why: the owner found the calm v3/v4 interface bland and asked for a friendly, animated, illustrated redesign of every
  screen (D-075). Direction, tokens and building blocks: `product-v5/design-system.md`; screenshots: `product-v5/screens/`.
- Foundation: new tokens in `packages/ui/src/styles/globals.css` (warm palette, coral accent, art palette with a dusk
  variant, radii, motion, stagger and art keyframes), Bricolage Grotesque and Figtree (OFL, `@fontsource-variable`), a
  stamp logo in `apps/web/public/{icon,logo}` and `favicon.svg` (PNG and PWA icons not regenerated), `components/art`
  (`Doodle`, `DeskScene`, `Stamp`, `CalendarPage`), `libs/celebrate.ts`, `EmptyState art`, `RootHeader art`, a sliding
  nav chip, coloured stepper and pipeline stages.
- Screens: Today, Discover, Applications (list, board, calendar, insights, workspace, dialogs), Documents, editor
  outline and Check, Career, workspace pages, Teams, Settings, Trash, sign-in, onboarding, landing, error and loading.
- Checks: web typecheck and `packages/ui` typecheck clean; lint clean; web tests 1246 passed, 9 skipped; `packages/ui`
  tests 18 passed; catalogs extracted and in sync (new strings English only). Browser journeys (Playwright) not run;
  visual QA by screenshot in Chromium only, light, dark and one phone width. No screen-reader pass.
- Not done: PNG/PWA icon regeneration, the mobile (Expo) app, `packages/pdf` HTML chrome.

## 2026-11-28: session check failure on load; plan for the five Part rows

- Fixed: when the session or flag request failed on page load, `main.tsx` rejected before React mounted and the HTML
  spinner stayed. A rate limit (429) now says "Too many requests" and to wait; other failures offer a reload
  (`components/layout/startup-error.tsx`, `error-screen.tsx`, `libs/auth/session.ts`). A 401 still means signed out.
  The server's prerendered homepage is left in place.
- Checks: typecheck 21/21, lint, catalogs and boundaries clean; web tests 1246 passed, 9 skipped; Chromium journeys 108
  passed, 12 skipped; `session-check-failure.spec.ts` also passes in WebKit and fails in Chromium without the fix.
- `product-v4/part-to-yes.md`: gates and exit criteria for rows 8, 9, 24, 26 and 28. A plan only; no row changed.
- The 2026-11-27 work is committed locally. Typecheck passes at the first two and last three of those 14 commits and
  fails at the nine between, because the split by boundary separates code from the code and tests it needs.
  Final-state typecheck and lint pass. Nothing is pushed.

## 2026-11-27: limits on connected assistants (MCP)

- Owner limits, contact redaction and a call log in front of every MCP tool, resource and prompt (D-072,
  `product-v4/assistant-access.md`): tables `assistant_policy`, `assistant_activity` (migration
  `20261127203325_assistant_access`), routes `/assistant-access`, Settings → Developer → Assistant access.
- Behaviour change: an existing full-access connection can no longer change, delete or publish until the owner allows it.
- Checks: typecheck 21/21, lint, catalogs and boundaries clean; MCP 30, server MCP 5, assistant access database 5,
  workspace export tests; `assistant-access.spec.ts` in Chromium and WebKit; OAuth consent and API key specs.
- Not done: no third-party assistant client was connected.
- Local AI: model re-check and response time, per-kind availability, six-month cost report with CSV, and
  `tooling/ops/local-model-eval.mjs` (five synthetic checks). Routing database tests and AI settings browser specs pass.
  No local model is installed here, so row 24 stays Part (O-17).

## 2026-11-27: reviewed form filling and the application queue

- Filling is back in the browser helper in a reviewed form (D-070, `product-v4/autofill.md`): fill sheet from an
  approved packet, check before writing, text fields only, no clicks or submits, sensitive questions refused, page events
  only on request. Verified with the real extension on a synthetic form, on lol's own React form, and by a read-only
  field-matching dry run on one public Greenhouse, Lever and Ashby posting. No real form filled.
- Application queue (D-071): `apply_queue_item`, `apply_queue_event`, `apply_queue_state` (migration
  `20261127201602_apply_queue`), routes under `applications.queue`, `/dashboard/applications/queue`. No submit route.
- Found and fixed: packet PDF buttons named differently from their visible text; stored packet selection lost its key
  order in the database and failed the fingerprint on take; `knowledgeVersion` ran concurrent queries on one
  transaction connection (pg deprecation warning).

## 2026-11-27 (product-v4: posting signals, sponsorship, LinkedIn, GitHub, sources), uncommitted

Nothing committed, pushed, bought, deployed, applied or emailed. Published API documentation was read; no job feed was
requested and no source was approved. Decisions D-066 to D-069.

- **Built:** posting signals on listings and saved postings; sponsorship wording, tracker filter and register lookup by
  application; LinkedIn profile text, connection note and profile address; project files, summary and their origin;
  Himalayas parser with registry entry (unreviewed) and source attribution on listings.
- **Checks:** typecheck 21/21; lint clean; catalogs in sync; listings, schema, utils and web unit tests; listings
  database test 12/12; Chromium discovery, intake, guide, operator and workspace specs with sample listings: 32 passed,
  2 skipped by design, 1 test assumption fixed and re-run in both modes.

## 2026-11-27 (product-v4: contacts and document features), uncommitted

Nothing committed, pushed, bought, deployed, applied or emailed. No live source, model or mailbox was called. Matrix:
`product-v4/feature-parity-matrix.md`; decisions D-060 to D-065.

- **Contacts:** one contact book with referral status, follow-ups and notes; saved `.eml` intake; Gmail reader behind a
  flag that is off.
- **Without a model:** requirement check, cover letter from the person's own sentences, resume lines from confirmed
  facts, posting-quoting practice questions with a structure check, record-citing coach, gap actions, hand translation.
- **Fixed on the way:** letter buttons lost their click when the editor toolbar closed; the Fit table failed an
  accessibility rule; a hand translation silently dropped a line whose paragraph appeared twice.
- **Checks:** typecheck 21/21; lint clean; catalogs in sync; `workspace.spec.ts` on Chromium 12 passed plus the
  sample-listing test run separately; unit and database tests 20 of 21 packages. `mobile#test` fails because
  `.agents/handoff/mobile-final/design/layout` is not in this copy (upstream material). WebKit not yet run.
- **Seen, not yet traced:** a `pg` warning about concurrent queries on one client during browser tests.

## 2026-11-27 (product-v3: integration slices and visual system), uncommitted

Nothing committed, pushed, bought, deployed, applied or emailed. No live source, model, mailbox, GitHub reading, hosting
or billing was switched on or tested. Scope, scores and acceptance: `product-v3/roadmap.md`; decisions D-050 to D-059.

- **Visual system:** new colour, type, radius, elevation and motion tokens; Geist, Geist Mono, Instrument Serif and Noto
  Sans Telugu self-hosted (`product-v3/design-system.md`); Figtree removed; "Plan" navigation place renamed Today.
- **Built:** employer pages with follow, note and own startup tag; status suggestions from pasted messages; outreach
  contacts, drafts and approval with no send path; private portfolio with file export; project evidence, with facts that
  stay linked to their project; readiness
  centre (dates, gaps, own links); monthly credits; section tabs and command-menu entries; export and deletion cover
  the new tables.
- **Checks:** see `product-v3/verification.md`.

## 2026-11-27 (form filling removed from the browser helper), uncommitted

Owner decision (D-049). The downloadable helper now only captures postings: the popup section, the packet-file import and
`form-fill.js` are gone from the source and the zip, the build deletes a stale copy, and the version is 1.3.0. The packet
screen and guides now say the person completes the form themselves. The engine and `packetFillPlan` stay in source,
unshipped. The packet screen's **Download packet** button (a JSON file nothing read) was then removed at the owner's request; approved PDFs and copyable answers remain. Guide claims about a native packet screen were removed from the edited sections, because `apps/mobile` has none in this tree. The guide's out-of-date packet
screenshot is no longer shown. Upstream release notes in `changelog/` are left as history. Anyone who already loaded an
earlier zip keeps filling until they replace it. Checks: `product-v2/verification.md`.

## 2026-11-27 (competitor study, AI boundary, guide, evaluation), uncommitted

Nothing committed, pushed, bought, deployed, applied or emailed. No live source switched on and no model called. Summary
by evidence level: `strategy/status-report.md`.

- **Study:** 52 products read at page level, 103 names not read; backlog, automation model, AI architecture
  (`strategy/`).
- **Built:** local-only mode, monthly cap, token metering, per-task time limits; sentence-to-filters with undo; guide and
  readiness rules with set aside; per-source stale and closed counts; capture helper renamed; 78-case evaluation set.
- **Defects found and fixed:** updating a duplicate overwrote the person's corrected role and company; AI settings could
  not load without a connected provider (the client consent check blocked the read, which component tests bypass); new
  strings showed as message IDs before extraction; sponsorship refusals with a typographic apostrophe were missed;
  "not remote" set the remote filter; "led" passed the claim check; local search reading counted against the weekly
  allowance; phone Plan titles squeezed to a few letters; two older tests' fake databases lacked the new preference read.
- **Hardening:** the local model request refuses redirects; "next step" reads the application list once.
- **Docs corrected:** `integration-policy.md` said the capture helper was not distributed; the app links it (O-19).
- **Checks:** `product-v2/verification.md`.
- **Environment note:** the first full run of this pass happened with load averages above 100 while other projects'
  containers were busy; two timing failures in web unit tests and two browser failures from that run did not recur.

## 2026-11-19 (M1 to M8 and core-screen redesign completion pass), uncommitted

Nothing committed, pushed, bought, deployed, applied or emailed. **All-market discovery is not complete: live coverage is
zero.** Every listing shown is a labelled sample. The redesign covers the screens listed below and not the rest of the app.

- **Redesigned (structure, hierarchy, interaction and responsive behaviour, one system, no new library):** guided
  onboarding (sections, progress, "your search so far", sticky phone footer); Plan with a personalised "From Discover"
  briefing; Discover (toolbar, quick views, master-detail, filters sheet, phone bottom sheet); listing detail; coverage;
  application workspace with a "Documents for this job" panel; application pipeline summary; Settings → Alerts; phone tab
  bar. **Not redone:** Documents, Career, other Settings pages, the resume builder.
- **Behaviour added and documented** (`product-v2/discover-preferences.md`): follow (reorders the person's own lists only,
  **no alerts, no monitoring**), hide, not relevant with an optional private reason, undo and clear. Private and owner
  filtered; two-account browser test.
- **Ingestion:** failed reads now record a short operator reason code (`unavailable`, `rate-limited`, `http-<n>`,
  `too-large`, `not-json`, `timeout`, `network-error`); three new tests (failed read leaves listings open and is not
  retried at once; three complete misses close, closed stays stored, return reopens; two simultaneous ticks read once).
  Evidence is fixture-only and the doc separates it from real-source evidence (`ingestion-architecture.md`).
- **Source blockers** per shortlisted source with the exact owner decision (`product-v2/source-blockers.md`, O-12 to O-16).
  No source activated, no request made to any live job source.
- **Defects found by running it and fixed:** new Alerts strings showed as raw message IDs (catalogue not extracted); two
  of my own new specs used a wrong API path or ignored the setup redirect; phone pipeline tiles truncated stage labels;
  onboarding progress was squeezed beside the skip button.
- **Results** (`product-v2/verification.md`, "current tree"): lint, typecheck, boundaries, catalogs pass; all package
  tests pass (20 of 20 tasks, API 3,144) on an idle machine; Chrome browser suite 70 passed, 4 skipped, 13 failed, the 13
  being WebKit-only specs that cannot start. **WebKit not run on this tree; `verify:v2` was not completed end to end.**
  Both need Playwright's browsers (`pnpm exec playwright install chromium webkit`, a download that needs your approval).
- **Review environment:** http://localhost:3100 on this build; screenshots in `product-v2/screens/after` (12 files).

## 2026-11-19 (USAJOBS adapter, switched off)

Owner chose USAJOBS as the first live source to pursue. Built the adapter, a synthetic fixture, the registry entry and the
poller wiring (optional request headers from operator env, a known-query check, completeness so an incomplete read closes
nothing, a `not-configured` skip). Registry status stays `unreviewed`; no request was made to USAJOBS and no key exists.
Checks: listings tests 105 passed, registry tests 8 passed, typecheck 21 of 21 (uncached) and the API package
re-checked after the last edit, lint clean, boundaries clean. Then `pnpm verify:v2` on the tree with this change: 12 of 12 steps passed (tests 6,742 passed, 9 skipped; build uncached; Chromium 76 passed, 4 skipped; Discover with sample listings 4 passed, 1 skipped). Typecheck in that run was 17 of 21 cached; the uncached 21 of 21 above covers it. WebKit was **not** re-run after this change. Details: `product-v2/usajobs-activation.md`, D-041.

## 2026-11-19 (final correction pass): honest layers, browser coverage, capacity, uncommitted

An earlier report called v2 "complete" and named one barrier. It overstated. This pass corrected that and closed the
buildable gaps. Nothing committed, pushed, bought, deployed, applied or emailed.

- **Reconciliation rewritten** (`product-v2/acceptance-reconciliation.md`) into five layers: implemented experience;
  fixture and synthetic validation; verified live integrations (**none**); unavailable capabilities (automatic submission,
  employer follow-up sends, LinkedIn connection, applicant counts, combined or per-employer ATS score); production operating
  requirements (source, scheduler, email, model, sponsor data, deployment, legal). Continuous discovery is not operational
  until deployed and configured.
- **Browser coverage reconciled** (`product-v2/verification.md`): the config had one Chromium project all along; "and
  WebKit" in older reports meant two form-fill specs that launch host WebKit. Added an opt-in `webkit` project. Final tree:
  Chromium 76 passed / 4 skipped / 0 failed; WebKit 76 / 4 / 0 (both at two workers). Older browser results are not carried
  forward.
- **Concurrency diagnosed** (`product-v2/e2e-capacity.md`): no connection leak, pool exhaustion or application defect
  found; host load was 4 to 9 times the core count in every failing run; four test defects of mine fixed (fixed delays, a
  locator clash). One 19 to 20 second transaction at five workers is unexplained and recorded open. Supported
  configuration: `--workers=2` on a shared laptop (`verify:v2` default, `E2E_WORKERS` overrides). Not a performance claim.
- **Two e2e gaps closed:** operator pause and resume (isolated test database, synthetic source, ordinary accounts refused),
  and the onboarding resume step (review, correction, persistence, unsupported and damaged files). No model is called, so
  real extraction quality is **not** verified.
- **First-source research** (`product-v2/first-source-options.md`): exact source, terms, fields, credentials, cost and the
  owner action per source. Recommended: USAJOBS to prove the pipeline; written answers from Greenhouse, Lever, Ashby for
  the audience that matters. Nothing activated. A licence is needed only where a source's own terms require one.
- Full `pnpm verify:v2`: 12 of 12 steps pass; 6,729 tests passed (9 skipped); forced typecheck 21 of 21 and forced build.

## 2026-11-19: product-v2 completion pass, uncommitted

Closed the locally executable remainder of product v2 and reconciled it against the acceptance criteria
(`product-v2/acceptance-reconciliation.md`). Nothing committed, pushed, deployed, applied or emailed.

- **Digest email** (V-6): opt-in per account, one a day, retries (3, 10 minutes apart, 24-hour window), unsubscribe link and
  one-click header, local outbox transport. `DIGEST_EMAIL_MODE` is `off` by default; `smtp` needs owner approval and
  credentials (O-4). No real email was sent. `product-v2/digest-email.md`, D-039.
- **Resume and LinkedIn consistency check** (V-12): browser-side, from the person's own export or pasted text, nothing stored,
  nothing read from LinkedIn. `product-v2/linkedin-consistency.md`, D-040.
- **D-037 reassessed**: ledger stays deferred; guard test added (`outbound-actions.guard.test.ts`); release impact written in
  `product-v2/external-actions-and-approval.md`.
- **Pause semantics**: pausing stops future reads only; an in-flight read finishes and stores; resume no longer clears the
  lease (a bug found by writing the test); API-key and OAuth-bearer denial each asserted separately.
  `product-v2/source-pause-resume.md`.
- **Integrated verification**: `pnpm verify:v2` (`tooling/verify/v2.mjs`). Results and what failed first are in
  `product-v2/verification.md`: 6,729 tests passed (9 skipped) on real PostgreSQL and Redis including the server contract
  suite; boundaries failed at first (8 test imports of `vitest`, an undeclared dependency in `packages/mcp`) and were fixed;
  browser suite 67 passed, 4 skipped, 0 failed at two workers; under default parallelism on this machine it failed 8 and 3 tests
  with database connection timeouts and two of my own new specs were fragile, both addressed.
- Found in the browser: new Discover and LinkedIn-check strings showed raw message ids until `lingui:extract` ran.
- New browser coverage: the ten onboarding questions answered end to end, digest switch default state, axe and keyboard walk
  for the welcome and LinkedIn-check screens.
- (Superseded by the entry above: browser coverage and the two e2e gaps are now closed and described there.)

## 2026-11-19 (later): per-source pause and resume (V-11), uncommitted

- Sources are shared by every account, so pausing one is **operator-only**: `discover.sources.setPaused` requires the `admin` role (read from the database, not the session payload) and a cookie session; an API key or OAuth grant is refused even for an admin. `discover.coverage` now returns `canManageSources`, and "What's covered" shows Pause reading / Resume reading on each live source only to operators. The sample source and unknown ids return NOT_FOUND. Resuming only clears the pause and failure backoff; the registry permission and operator switch are still checked on every read, so resume cannot enable an unapproved source.
- Verified: new integration test (ordinary account FORBIDDEN, API key FORBIDDEN, operator pause then resume, sample and missing ids NOT_FOUND); API 3,078 passed on real PostgreSQL; web 1,207 and server 237 passed; typecheck and lint clean; OpenAPI regenerated. In the browser, as an operator the button paused and resumed a fictional unapproved source row (since removed, and the demo account returned to the ordinary role); as an ordinary account the source is listed with no button. Discover and axe e2e specs pass on a fresh build.
- Found and fixed on the way: three Discover endpoints (`markVisit`, `coverage`, `savedSearches.list`) had no explicit input contract, which the server's OpenAPI contract test requires; it was failing. They now take an empty object.
- To make an operator: set `role = 'admin'` on the account in the database (no in-app way to grant it, deliberately).

## 2026-11-19: product direction v2 (student-first discovery), implemented and verified locally (uncommitted)

lol is now a **discovery and application workspace**, built on the verified release candidate (D-030 to D-038). Docs: `docs/product-v2/` (research, skills-and-tools, gap-analysis, architecture, design-system, screen-flows, roadmap-v2, ats-analysis, owner-actions). **No live job source is approved or enabled, no AI provider, no deployment; every listing in the product is a labelled sample.**

**Built**

- Guided, skippable, editable onboarding (job or internship, roles, level, places, arrangement, pay, sponsorship need, start, resume) that lands in Discover; work authorization is stored only if the person shares it and is never inferred.
- Navigation: Discover, Applications, Documents, Plan, Career. Old routes redirect.
- Discovery: shared source-attributed listings and per-user state, filters with match / mismatch / unknown for every criterion and an "N hidden" count, saved searches, saved / applied / set-aside lists, new since last visit, sample listings isolated by `is_sample` and a flag.
- Source machinery (registry with three gates, polling with backoff, dedupe with provenance, expiry, health, in-app digests, scheduler hook), tested against synthetic fixtures only.
- Sponsorship evidence with four separate states; sponsor-register CSV importer (`pnpm --filter server register:import`); UK, India, Australia, US and European countries kept apart.
- Listing to application hand-off: "Start an application" creates a `saved` application with provenance and opens its Fit tab (it first opened Interview prep; fixed in this pass after seeing it in the browser).
- Resume analysis: two rubrics kept apart, 14 synthetic validation cases, "Plain layout" wording (`ats-analysis.md`).
- LinkedIn capability page: no connector, no scraping, user-provided data only.

**Not built (deliberately or pending)**: approval ledger and Authorized automation (D-037); per-source pause and resume screen; LinkedIn consistency check; email delivery; any live source.

**Verification on this tree**

- API suites against real PostgreSQL through the test-DB wrapper: 3,077 passed. API unit 2,484, web 1,207, schema 247 (earlier in this pass); typecheck and lint clean for api, web, schema, server and resume.
- Playwright against a fresh production build (Chromium and WebKit): 63 passed, 3 skipped (font-mirror, capture extension, screenshot capture), **1 failed once, then passed twice on rerun**: the keyboard-walk step of `accessibility-extended` saw focus on the body at `settings-preferences` during the full run (a screen this work did not change). Not diagnosed beyond the reruns; treat as a possible flake.
- New: `discover.spec.ts` (flag off: nothing invented; flag on: sample labelling, axe on list and detail, listing to application) and Discover and LinkedIn added to the axe screens. Both pass.
- Browser, local review environment: Discover list and detail, practice application, LinkedIn page, coverage sheet checked on desktop; phone 375 px (five-item bottom bar, wrapping tabs) and 320 px (no sideways scroll, bottom-sheet detail) checked. A real screen-reader pass was **not** done.
- Migration `20261119052251_discovery_listings` applies from scratch on the review database and the per-checkout test databases. It creates six new tables, indexes and foreign keys only (no changes to existing tables), so it cannot alter existing rows; it was not run against a copy of production-like data.

**Known limits**: the seeded demo profile has the role "Data analyst (sample)", so "For you" shows nothing there until the role is edited (the evidence line explains the mismatch); sponsor registers hold sample rows only until the owner imports a licensed file; applicant counts are shown only if a source supplies one (none does).

## 2026-11-18 (fourth pass): release-candidate closeout (verified on one final tree, uncommitted)

The product is a **locally verified release candidate, not launch-ready**. No scope was added. Decisions D-028 (cover-letter save lineage) and D-029 (parser boundaries). New: `security-parsing.md`, `review/owner-review` (see `owner-review.md`) and `review/walkthrough.md` with twelve screenshots.

**Fixed**

- B-3.5 cover-letter false "changed in another tab": reproduced (4 of 40 runs), diagnosed (the editor's own save landed before the editor heard back and was read as another tab), fixed with a server-recorded last-writer session (`cover_letter.last_session_id`, migration `20261118134530_cover_letter_last_session`). Deterministic regression: 11 store tests with controlled timing, a real-database lineage test, and four browser tests (a save whose response is still on its way when the page is left, a real edit from another tab that is reported without overwriting that tab's text, a failed save, leaving straight after typing and returning). The unit and browser tests fail without the fix. The `test.fixme` is gone.
- Hostile PDF: pdf.js runs on the main thread in Node, so a crafted PDF could starve the whole server (measured: an event loop stalled for more than 15 minutes). Extraction now runs in a worker thread with a 30 s hard deadline, a memory cap and an empty environment; three at once per process, then an immediate 429. Measured on the built server: a hostile file answered 400 after 30.0 s while liveness answered in 8 ms, no CPU kept running afterwards, a normal PDF still read. A worker thread is **not a sandbox**: process privileges, filesystem and network confinement are deployment gates (`security-parsing.md`, `launch-checklist.md`).
- The anonymous PDF check route is closed (401); a PDF the reader cannot parse is refused before an AI provider is called; Word extraction is limited to 8 MB per part and 16 MB in total.
- Two older tests assumed the previous behaviour (anonymous `pdf-checks` returning 400; a fake `%PDF-` stub passing to the provider). They were updated to the intended behaviour, not weakened: the anonymous case now asserts 401, and the metering test uses a real one-page PDF.
- Two lint findings in this pass's own code (an unused variable in the load check; a redundant `async`).

**Boundaries of earlier security claims, checked** (`security-parsing.md`, threat model, launch checklist)

- PDF concurrency is per process, with no queue; N instances allow 3 x N. The request limiter uses Redis when configured (shared), otherwise memory per instance; health, liveness, the webhook route, session reads and password recovery are not throttled by the per-account ceiling (probed on the built server). Client address depends on `TRUSTED_PROXIES`.
- Billing: provider-independent event and state handling is tested with a fixture double; **real provider signature, replay and delivery semantics are unverified**.

**Verification, one final tree**

- `pnpm lint` and `pnpm typecheck`: pass. Translation catalogs in sync; OpenAPI spec regenerated.
- `turbo run test typecheck --force --filter='!mobile'` against real PostgreSQL 18 and Redis 7: **40 of 40 tasks.** API 3,007; web 1,193 (9 skipped, see below); schema 247; email 228; server 250; auth 67; resume 336; pdf 492; import 160; utils 239; docx 79; tooling 80; env 73; ai 39; fonts 34; mcp 24; ui 18; db 6; dsh plugin 6; odt 5. (An earlier run on this tree failed two tests for the reason above; fixed, then the whole suite was rerun.)
- Playwright, whole suite, fresh production build, Chromium and WebKit: **64 passed, 3 skipped, 0 failed.** Genuine skips: `font-mirror` (needs `FONT_MIRROR_URL`), the capture-extension spec (needs `RUN_CAPTURE_EXTENSION=1`), the screenshot capture (`CAPTURE_WALKTHROUGH=1`). No `test.fixme`. Other opt-in specs (guest login, unsafe AI base URL) are gated by flags that are off in this build.
- Web skipped tests (9): the upstream real-transport account-binding suite, which only runs against a live server (`RX106_BINDING_APP_URL`). I ran it against the production build, a disposable database and Redis. It first failed intermittently (3 of 11 runs): always its first test, with a 5 s timeout caused by a cold dynamic `import()` of the web client, before any assertion ran. I moved those imports into the setup hook, which has a 60 s timeout, with no assertion changed; afterwards **9 of 9 passed in 8 of 8 consecutive runs**. The suite stays skipped by default (it needs a live server), and the sign-up limit of 3 a minute per address means a run needs a minute between attempts.
- Backup and restore drill: 72 migrations, 55 tables, 0 mismatches, constraints still enforced. Load and boundary check: pass (40 concurrent saves of one link: exactly one succeeded; per-account ceiling 429 after budget; other account unaffected; memory 348 MB to 301 MB). Both are **local, synthetic**, and not a production validation.
- Excluded: `mobile` (its storyboard test needs a git-ignored upstream folder).

**Not verified (external)**: any live AI provider, any job source, a payment provider, email delivery, deployment, cloud backups and alerting, load at scale, a screen-reader pass, legal and privacy review.

## 2026-11-18 (third pass): security follow-ups, billing foundation, verification of inherited areas, local operations (verified, uncommitted)

Decisions D-026 (safeguards), D-027 (billing). New documents: `data-flows.md`, `operations.md`, `accessibility.md` (extended); `external-dependencies.md`, `roadmap.md` (release reconciliation), `threat-model.md`, `acceptance-criteria.md`, `launch-checklist.md`, `backlog.md` updated. The product name **lol** is decided and is no longer an external dependency; Adzuna is optional and blocks nothing.

**Security**

- AI allowance reviewed and corrected: the week is UTC (a per-time-zone week let a time-zone change open a fresh window); enforcement is one atomic reservation under the account lock (20 concurrent requests, allowance 5: exactly 5 pass); reserved requests count even if the call fails; provider tests exempt; `0` means no limit and is documented as an operator safeguard, not an entitlement.
- Redacted logs no longer keep the error **message** (provider messages can echo prompts or keys): class, status and a short code only; tests prove prompts, keys, bodies, causes and URLs stay out.
- Per-account ceiling of 1,200 requests a minute on every authenticated call; three concurrent PDF extractions at most. Verified on the built server (429 after the budget; another account unaffected).
- Parser exposure assessed risk-based (`roadmap.md`): limits and concurrency cap now; a separate worker process deliberately not added; revisit before any feature that parses another party's file. pdf.js 6 has no eval-based font loader (pinned by a test).
- Data-flow and subprocessor inventory written; every recipient is off unless a person or operator turns it on. Third-party terms not reviewed.

**Built**

- Billing and plans, provider-independent: plan registry (labels only, no prices or terms), pure entitlements, subscription state machine, `subscription` and `billing_event` tables (migration `20261118121735_billing_foundation`), adapter interface, verified-webhook route (404 unless configured, 256 KB cap, idempotent), `billing.status` and a checkout that refuses with `BILLING_NOT_CONFIGURED`, Settings → Plan page that says billing is not set up and offers no way to buy. Entitlements drive the AI allowance. Tested with a fixture double only: **no real provider is verified**.
- Liveness (`/api/health/live`) split from readiness (`/api/health`).
- Fixes from checks: skip link now moves focus into the page content in every browser (`main` is focusable); offer notes were invalid children of a definition list; a selected theme tile's note was 4.47:1 contrast.

**Verification on this revision**

- Lint and typecheck pass. `turbo run test typecheck --force --filter='!mobile'` (real PostgreSQL and Redis): **40 of 40 tasks**. API 2,996; web 1,182 (9 skipped); schema 247; email 228 (every account email in every shipped locale renders locally with no placeholder or upstream name, and nothing was sent); server 250; auth 67; resume 336; pdf 492.
- Playwright, whole suite, production build, Chromium and WebKit: **60 passed, 3 skipped, 0 failed.** Skipped: `font-mirror` (needs a prepared mirror), the capture-extension spec (needs `RUN_CAPTURE_EXTENSION=1`), and one deliberate `test.fixme` for the known editor race below. **Superseded: the race is fixed (D-028) and the whole suite was rerun, see the newest entry.**
- Inherited screens exercised in a browser without an AI provider: all eight application workspace tabs render with no console error or 5xx and show nothing to another account; debrief saves to notes and survives reload; an interview recorded on an application appears in prep and as the next step; offers keep EUR and GBP separate and unconverted and another account cannot attach one; the cover-letter editor saves and reopens. What a model would write is untested.
- Accessibility: axe (WCAG 2.0/2.1 A and AA) found no violations on 17 screens plus the front page; no keyboard traps on those screens; skip link works; twelve pages fit 375 px without sideways scrolling. **No screen-reader pass was possible here.**
- Local drills: backup and restore (71 migrations, 55 tables, 0 mismatches), and a bounded load run (no 5xx; exactly one of 40 concurrent saves of one link; memory 310 MB to 348 MB). Not a production validation.
- Mobile excluded; its storyboard test needs a git-ignored upstream folder.

**Known issues**

- Inherited cover-letter editor: reopening a letter right after typing occasionally (about 1 in 16 in a stress loop) shows "This letter changed in another tab" with one tab; text is saved; cause not diagnosed (B-3.5, `test.fixme`). **Superseded: diagnosed and fixed (D-028).**
- Translations: new strings are extracted, English only.
- Not verified: any live AI provider, any job source, any payment provider, email delivery, deployment, cloud backups, load at scale.

## 2026-11-18 (later): security trace, hardening and remaining unblocked scope (verified, uncommitted)

Decisions D-023 (hardening), D-024 (AI allowance), D-025 (front page). External blockers are in `external-dependencies.md`; none was faked or worked around.

**Security findings fixed (tests in parentheses)**

- Model-call failures logged the whole error, whose request body holds the résumé text. Now `{name, status, message}` only; export render failures likewise (`import-hardening` log test, proven to fail on the old line).
- AI résumé import trusted the claimed file type and had no page or text limit: signature check, 20-page and 100,000-character caps before any provider call; Word text now between data markers (8 tests). Zip entry limits and the PDF extractor's size, time and page budgets were already in place.
- The assistant's `read_page` tool fetched user-supplied links on the server. It already had a URL allowlist (so injected text cannot send data out in a URL); it is now also gated by the job-source registry (`page-reading.test.ts`, `agent/service.test.ts`).
- Cover-letter drafts had no output cap or time limit: 2,000 tokens, 120 s.
- `findDuplicates` bounded to the 1,000 most recent rows. Claim warning now says it is a limited heuristic that can flag true statements and cannot prove falsehood; accepting is never blocked.
- Credentials: no secret-like strings in the `lol` tree or in any of its Git revisions; `.env.local` ignored; placeholders refused in production. Exposed items in the audited sibling folders are listed in `external-dependencies.md` (E-5); nothing was deleted or rotated, and no rotation is claimed.
- Still open: browser-side parsers and an isolated parser worker, a line-by-line review of inherited log statements, rate-limit coverage of every inherited read endpoint, subprocessor list.

**Built**

- Deadlines in next-step and attention logic (a saved job with a deadline appears as "Apply within N days", warns inside a week, goes quiet once passed). Offers start from structured job pay in its own currency and period. Server-side AI allowance (`AI_REQUESTS_PER_WEEK`). Original lol front page at `/`, with the inherited marketing pages still off. Account export test for the new fields and account-deletion test.

**Verification on this revision**

- Lint (`--deny-warnings`) and typecheck: pass. `pnpm build`: passes (inside the e2e run).
- `turbo run test typecheck --force --filter='!mobile'` against disposable Postgres and Redis: 40 tasks; the one failure in the first pass (three positional-fixture tests in `pagination.test.ts`, caused by a column I added) was fixed and the API package rerun: **2,978 of 2,978**. Other packages: schema 232, resume 336, web 1,174 (9 skipped), server 243, auth 67, pdf 492, import 157, docx 79.
- Playwright, whole suite, production build, Chromium and WebKit: **51 passed, 2 skipped, 0 failed**. WebKit was installed (`playwright install webkit`, a browser download) and the 13 earlier WebKit failures now pass. Skipped by their own guards: `font-mirror` (needs a prepared `FONT_MIRROR_URL`) and the capture-extension spec (`RUN_CAPTURE_EXTENSION=1`, desktop Chromium).
- Accessibility (`docs/accessibility.md`): axe-core, WCAG 2.0/2.1 A and AA, on front page, sign-in, applications list, Save a job dialog, application detail and career preferences: no violations; keyboard-only intake journey passes; Save a job dialog fits 375 px. **No screen-reader pass was possible here.**
- Mobile (`apps/mobile`) tests excluded and not described as passing; the same storyboard test needs a git-ignored upstream folder.

**Existing tests changed, and why:** one agent test now closes the new page-reading gate in a separate case (the upstream allowlist assertions are untouched); web and server tests for `/` expect the new front page; `auth.spec.ts` expects `/` after sign-out; positional fixtures in `pagination.test.ts` were made position-independent.

**Not verified:** any live AI provider behavior (no provider configured); any job source (none approved); email; deployment; backup restore; load; legal and privacy review; non-English translations of new strings (extracted, not translated).

## 2026-11-18: Job and internship intake slice (verified, uncommitted)

Phase 4 of the roadmap (`docs/roadmap.md`). Decisions D-020, D-021, D-022; policy in `docs/integration-policy.md`.

**What changed**

- **One record, no second system.** A job or internship is an `application` in the Saved stage. New nullable columns (migration `20261118061232_opportunity_intake`): kind (job or internship), target country, work arrangement, employment type, deadline, pay as stated (min/max with its own currency and period), and a server-written `intake` (pasted or typed, the original text, and whether a link was fetched). Unknown stays NULL. Shared validation in `packages/schema/src/applications/opportunity.ts`.
- **A saved link is a reference.** The inherited link reader in `applications.ai.parsePosting` is switched off through the new source registry (`packages/schema/src/job-sources.ts`): all three gates (approval, adapter, operator switch `FLAG_ENABLE_JOB_SOURCE_FETCH`) must pass, and no source is `permitted`. The dialog says so ("lol doesn't open links, so nothing was imported or checked from it") and offers "Paste the posting text".
- **UI.** Save-a-job dialog: Job/Internship, country, arrangement, type, deadline, pay (currency and period required with an amount), internship hint from the text, advisory possible-duplicates list, coverage note per country. Edit form and detail view show and edit the same fields; the detail view shows "Saved from" provenance and the original pasted text if it was later edited. Applications list: Jobs and Internships filters and an Internship marker.
- **API.** `applications.create/update` accept the fields; `applications.findDuplicates` (advisory, own records only); `kind` filter on `list` and `listSummary`.
- **Coverage honesty (backlog B-6.1).** `CoverageNote` under the countries you want to work in and under the role's country: "No job feed is connected for X yet" for every country, since `VERIFIED_JOB_SOURCES` is empty.
- **Docs.** `integration-policy.md`, `roadmap.md`, `backlog.md`; `data-model.md` section on intake.

**Checks (this revision, run on 2026-11-18)**

- Typecheck, lint (`--deny-warnings`) and `pnpm build`: pass.
- `turbo run test typecheck --force --filter='!mobile'` against a disposable Postgres 18 and Redis 7: **40 of 40 tasks pass**. API 2,962 tests (118 files, includes the new real-database suite), web 1,170 (9 skipped), schema 223, server 243, auth 67.
- New tests: schema `opportunity.test.ts` (14) and `job-sources.test.ts` (8); web `opportunity.test.ts` (7) and `coverage-note.test.tsx` (3); real PostgreSQL `intake.integration.test.ts` (9: save and reopen intact, unknown stays unknown, impossible details refused, provenance not client-writable, kind filter, duplicates, resume link then Applied, cross-user denial on reads and writes, "never opens a link even with the operator switch on").
- The link-policy test was shown to fail when the gate is removed (it then tried to read the page).
- Browser (Playwright, production build, disposable database): `tests/e2e/specs/job-intake.spec.ts` 3 of 3 pass: pasted internship with details through to Applied, a link saved without being opened (no request to the link, none to the parse endpoint), duplicate warning plus a second account that sees nothing.
- Full Playwright suite: 33 passed, 2 skipped, 13 failed. All 13 failures are "host WebKit" specs that cannot launch (`Executable doesn't exist ... webkit`): the WebKit browser is not installed here, which I did not download.
- Migration on existing data: applied to a database holding a pre-migration application row; the row became `job` with every other new column empty.

**Existing tests changed, and why (none weakened)**

- Six web tests and three API unit tests that exercised reading a _link_ now assert the new policy (a link is saved and not read, no provider is asked, no fetch). Pasted-text reading tests are unchanged.
- `pagination.test.ts` fixtures and six web fixtures gained the new fields (output validation).
- `auth.spec.ts` and `fixtures/auth.ts` expected `/` after sign-out; since D-018 a signed-out visitor to `/` lands on the sign-in page. That test had been left stale by the earlier marketing-page change.
- `docs/spec.json` regenerated by `pnpm docs:gen`; it also picks up the earlier rebrand, so its diff is large.

**Known issues and not verified**

- `mobile` tests were not part of the green run: `src/dev/storyboard/edges.test.ts` reads `.agents/handoff/mobile-final/design/layout`, a git-ignored upstream folder that doesn't exist in this import, so it fails the same way at the baseline. Mobile is out of MVP scope (D-012).
- One auth test (`config-lifecycle.test.ts`, first test) timed out at 5 s while the machine was busy running other work, and passed on rerun and in the final full run. Treated as load-sensitive, not diagnosed further.
- Not exercised: reading a pasted posting with a real AI provider (no provider is configured here; the unit tests cover the prompt isolation), email, the capture helper extension spec (skipped by the suite), screen readers and keyboard-only passes of the new form fields, translations of the new strings (catalogs extracted; non-English entries are empty).
- The inherited `searchPostings` (web search provider) and the agent's page-reading tools are not covered by the link gate (backlog B-4.6).
- The page-based branches in `parsePosting` are now unreachable for links and untested; remove or re-test when a permitted source exists.

**Phase 5 groundwork (same day, tests only plus a review document)**

- `docs/ai-evaluation.md`: static review of the guardrail layers (safety system prompt, data blocks, proposals, the unsupported-claim check, tool approval) and the 11 files that call a model. No model was run (no provider configured), so model behavior is untested.
- `packages/resume/src/claims-evaluation.test.ts`: 14 fixtures with a synthetic persona and traps (invented figure, date, employer, school, skill, title, work authorization); the traps are flagged, honest restatements pass, and the checker's limits are asserted (it is cautious about rewording, flags harmless unknown words, and cannot judge truth). All 14 pass; the full resume package run passes.
- Finding recorded, not changed: resume import by AI puts the uploaded document's text in the user message without a data block; only the safety prompt stands in front of it (B-5.1).

**Phase 1 documents (same day):** wrote `product-requirements.md`, `architecture.md`, `threat-model.md`, `acceptance-criteria.md`, `launch-checklist.md`. They are first versions from the evidence in this repository; the owner has not reviewed them, and the threat-model rows marked open have no test.

**Next:** finish B-5.1 (cover-letter draft, agent tool loop, import parser), then the open threat-model items (parser limits T-9, log review T-11, rate-limit coverage T-13). Model-in-the-loop fixtures need an owner-approved AI provider.

## 2026-11-18: Audit completion and job-source terms check (docs only, uncommitted)

**What changed (documentation only; no code, no external calls with user data):**

- Wrote the 20-field, status-labelled audit for the 24 repositories that lacked one: `docs/audit/*.md`. Reactive Resume and JobSync stay in `repository-audit.md`. `repository-audit.md` now has an index and says the per-repository file wins where it differs from an older condensed row.
- Checked the candidate job sources at the vendors' own pages: `docs/audit/source-terms-verification.md`. Greenhouse GET endpoints are public and unauthenticated, Lever lists published postings publicly, and Ashby documents a public board endpoint. None of the three states a licence for third-party reuse. Greenhouse and Ashby publish no rate limits; Lever publishes one only for application POSTs. Adzuna's terms summary says a revenue-generating product needs a licence after a 14-day trial; its country list was not found on the pages fetched.
- Updated `reuse-matrix.md`, `license-review.md`, `security-risks.md`; added D-020 (source registry with terms status) and D-021 (hold Adzuna), and annotated D-010.

**Not verified:**

- Vendor terms were read through a fetch tool that returns summaries. They must be re-read at source, and the three ATS vendors' full terms (site footers) were not located.
- Adzuna country list and rate limit; "19 countries" and "250 calls a day" from Dossier remain unverified.
- Nothing was built or run for this step, so no test results change. `VERIFIED_JOB_SOURCES` is still empty.

**Next proposed slice:** user-supplied job intake (paste URL or text, save job, link to application) behind a source-registry table; no outbound job fetching until terms are cleared.

## 2026-11-17: Journey slice (verified, uncommitted)

Scope from `docs/rebrand-closeout.md` §7.

**What changed:**

- **D-007, sent snapshots survive deletion.**
  - Resumes and letters an application was sent with can no longer be deleted for good: "Delete now" fails with `DOCUMENT_SENT`, bulk deletes and Empty Trash report `kept`, and Trash expiry never selects them.
  - Implemented in `packages/api/src/features/documents/sent-records.ts`, `documents/service.ts` and `resume/service.ts`; the UI toasts explain kept documents.
  - Two upstream tests that asserted the old cascade were rewritten to the new rule (`documents/service.integration.test.ts`, `career/service.integration.test.ts` lock-ordering case).
- **Marketing pages off by default** (`FLAG_ENABLE_MARKETING_PAGES`). `/`, `/ats-checker` and `/resume-templates` redirect to `/dashboard` on the server and in the web app, and leave the sitemap and `llms.txt`.
- **Country concepts separated (D-019):**
  - New `user.residence_country`, `user.billing_country` and `user.billing_currency` (migration `20261117203031_residence_and_billing_country`). Residence is editable in Settings and through `PATCH /auth/profile`; billing fields can't be set by users.
  - Target countries are no longer inferred from the time zone, and searching no longer writes them.
  - Per-country market configuration with an empty verified-sources registry (`packages/schema/src/markets.ts`).
- **New tests:** DB-backed journey test (`packages/api/src/features/applications/journey.integration.test.ts`); D-007 integration and unit tests; marketing-gate tests; markets tests; region tests rewritten to the explicit-only rule.
- **Docs:** `docs/data-model.md` and `docs/region-support.md` (partial Phase 1); decisions D-017 to D-019.

**Final verification (one revision, `md5(git diff)` = `e75e7c006bc141023617231a43af0836` before and after):**

- The one failing API test from the earlier run (`account.integration.test.ts`, profile shape) was a contract change: the profile now returns `residenceCountry`. I updated the expectation and added a test for residence (`persists the country of residence on its own…`): it validates codes (XX, gb, EU and Europe are refused), checks nothing else changes, and billing values supplied through the profile are ignored.
- Typecheck 21/21 (uncached). Lint `--deny-warnings` and format clean on 43 changed TS files. Catalogs synced.
- Production build (web + server) 2/2.
- **Full uncached suite with DB suites: in scope 20/20 tasks, 6,206 passed, 0 failed, 9 skipped** (upstream's own skips). Mobile, separately: 149/149 tests, 1 suite blocked by the private upstream file (`docs/rebrand-closeout.md` §3.4).

**Browser walk-through against the production build (synthetic account, local throwaway DB):**

- `/` redirects to the "lol" sign-in page; `/ats-checker` and `/resume-templates` return 302 to `/dashboard` with `no-store`; sitemap and `llms.txt` list no marketing pages; `/api/health` reports `lol`.
- Sign up, then Settings → Preferences: "Country you live in" starts empty even though the timezone is Europe/London (nothing inferred). Choosing India saved with `POST /api/auth/update-user` and survived a reload. In the database only `residence_country` changed (timezone, locale and billing stayed as before).
- Career → Preferences: "Countries you want to work in" reads "Not chosen yet" (not India, not the UK).
- Created a blank resume, added an experience entry, and reloaded: it persisted. Download PDF produced no console errors.
- Saved a job as Applied with the resume through the UI: the application has a `sent` resume version containing "Example Labs". The form says the choice "is kept as it was sent and never changes".
- Moved the resume to Trash and chose Empty Trash: the resume, its sent version and the application's link all survived, and the toast read "1 document stays: it was sent with a job application, so it's kept as the record of what you sent."
- **Found and fixed:** the Empty Trash and Delete-permanently confirmations promised the document would be deleted for good. They now add "A document sent with a job application stays, as the record of what you sent."

**Not verified:**

- The new migration against a database holding pre-existing rows (this container was fresh). It only adds three nullable columns; integration tests apply all migrations in order.
- That Better Auth's `input: false` blocks billing fields at the auth layer; only the router's input schema (which drops unknown keys) was tested.
- The contents of the downloaded PDF file in the browser. PDF bytes were checked in the spike, and the DOCX build is covered by the journey test.
- Editing the resume in the browser _after_ applying (covered by the DB journey test through the API).
- Playwright end-to-end tests, AI features, and email delivery.

## 2026-11-17: Rebrand slice closeout (verification)

Full report: `docs/rebrand-closeout.md`.

- Poppler installed (Homebrew); the 16 PDF `pdftotext` tests now pass.
- Frame-parser defect fixed (`apps/server/src/http/error-log.ts`): frames from install paths with spaces or `%`-encoding were dropped. Regression tests were shown to fail on the old code at a no-space path.
- Production build 2/2. `/third-party-notices.txt` served by the production server: 200, `text/plain`, byte-identical to the source.
- **Final integrated run on one revision, cache disabled:** in-scope 20/20 tasks, 6,195 passed, 0 failed, 9 skipped. Mobile is separate: 149/149 tests, with 1 suite blocked by a private upstream artifact. Typecheck 21/21. Lint clean.
- Still open:
  - Public marketing homepage shows upstream identity (launch blocker).
  - Font OFL texts and full third-party licence texts are not served.
  - D-007 deletion-cascade gap.
  - Target countries inferred from the time zone.
  - Nothing committed, pending owner approval.

## 2026-11-17: Rebrand slice (complete)

**What changed:**

- Brand constant `packages/utils/src/brand.ts` (`APP_NAME`, `APP_ID`, `BRAND_MARK_PATH`). Static places that can't import it are listed in its header comment.
- **Security:**
  - Removed the hard-coded upstream OAuth callback (`https://rxresu.me/auth/native-callback`), which let any client registered with it skip consent on our instance. It's now the optional `OAUTH_FIRST_PARTY_CALLBACK_URL` (`packages/env/src/server.ts`, `turbo.json`, `.env.example`); unset means no client skips consent.
  - Tests: `apps/server/src/http/oauth-first-party-unset.integration.test.ts` (new) and the updated `oauth-flow.integration.test.ts`.
- **Upstream identity removed:**
  - Account emails: the "passion project by Amruth Pillai" footer, and the upstream logo fallback.
  - Server SEO: structured-data organisation, contact and social links; the Context7 search link, its site key and verification tag; the "free, open-source, MIT, price 0" claims.
  - OpenAPI licence, contact and docs; MCP, integration and catalog metadata.
  - In-app donation, Discord, Crowdin, GitHub and MIT links.
  - "Free, no ads, no paywall" copy on auth pages and page titles.
  - Both `funding.json` files.
- Settings now link to `/third-party-notices.txt`, rewritten with the Reactive Resume and Forme MIT notices.
- Rebranded: app chrome, auth, 2FA issuer, page titles, PDF web-page credit and mark, insights export watermark, iCalendar PRODID, health `service` id, `index.html`, manifest, `apps/web/PRODUCT.md`/`DESIGN.md`.
- Placeholder assets generated from `BRAND_MARK_PATH`: icon, logo, favicons, PWA, Apple, maskable, social banner.
- **Catalogs:**
  - 14 messages moved to an `{appName}` placeholder in all 56 locales, keeping translations (784 entries, 0 cleared).
  - About 9 rewritten or new strings are untranslated outside English for now.
  - `lingui:extract` and `pdf:translations` re-run; catalogs in sync.
- **Upstream test bugs fixed:** two tests built file paths with `URL.pathname`, which breaks on paths containing spaces; they now use `fileURLToPath`.

**Checks (actual results):**

- Typecheck 21/21.
- Lint `--deny-warnings` and format check clean on all 59 changed TS files.
- Full suite with DB suites, against throwaway Postgres 18 and Redis 7: 6,172 vitest tests passed, 9 skipped, 21 failed; mobile Jest 149 passed. Every failure afterwards was either fixed (email, ICS, title, error-message, download-tab, font-hook, docker-publishing tests, re-run green per file) or is one of these environmental cases:
  - 16 `pdf` `export-text` tests: Poppler `pdftotext` is not installed (same as the spike).
  - 2 `server` `error-log` tests: the stack-frame pattern deliberately rejects paths with spaces, and this repo lives under `arcatic jobs/`. They passed in the space-free spike copy.
  - 1 `mobile` suite: reads `.agents/handoff/…`, which isn't in the archive. Mobile is out of scope (D-012).
- Manual check in the in-app browser (local dev, synthetic account):
  - Sign-up page: title "Create account | lol"; brand text and mark; neutral subtitle.
  - Dashboard sidebar brand.
  - Settings footer "lol 6.1.1" plus "Open-source notices".
  - `/api/health` reports `service: "lol"`; `llms.txt` and the manifest are rebranded.

**Known leftovers (next slices):**

- Marketing homepage (`apps/web/src/features/homepage`, GitHub-stars endpoint), the docs site (`docs/` .mdx and `spec.json`), mobile app, `plugins/`, `.claude-plugin/`, `cloudron/`, `packages/dsh-plugin`, upstream CI/publish workflows (`.github/workflows`, which still check `service == "reactive-resume"` and push to the upstream registry), `server.json`, `crowdin.yml`.
- Template renames.
- Product version still shows the upstream 6.1.1.
- The internal Redis key prefix `reactive-resume` (not user-visible).
- "Reactive Resume" stays only where it names the JSON format users import, and in provenance and notices.

## 2026-11-17: Foundation imported into `lol` (Phase 2 start)

**Done:**

- Copied Reactive Resume 6.1.1 source into `lol/` with `rsync --ignore-existing`, excluding `node_modules` and the root `AGENTS.md`/`CLAUDE.md`. The existing `docs/` files were preserved.
- `diff -rq` against `../reactive-resume-main` shows only the intended differences (see `UPSTREAM.md`).
- Upstream root agent guide **not** imported as live instructions because it carries upstream-only policies. It's preserved verbatim at `third_party/reactive-resume/AGENTS.upstream.md`. Wrote `lol`'s own `AGENTS.md` (4.4 KB, with a `CLAUDE.md` symlink). Every repo path it names exists.
- Added `UPSTREAM.md` (provenance and SHA-256 of `package.json`/`pnpm-lock.yaml`) and `THIRD_PARTY_NOTICES.md` (1,362 production packages, generated from the spike's license audit; full license texts still to bundle).
- `git init -b main`. **Nothing committed yet.** About 3,630 files would be tracked. Env files and `node_modules` are ignored; `.env.example` is tracked.

**Verified in `lol` (actual results):**

- `pnpm install --frozen-lockfile --ignore-scripts`: exit 0 in 5.1 s (store-linked; negligible extra disk).
- `pnpm typecheck`: 21/21 successful.
- `turbo run test` for schema, resume, import, docx, utils: 5/5 tasks, 995 tests passed. The full DB-backed suite was verified in the spike copy, not re-run here.

**Observed:**

- pnpm 12 links agent "skills" shipped inside dependencies (drizzle-kit, TanStack Router/Hotkeys/Devtools, expo-sqlite) into `.agents/skills/` as gitignored symlinks during install, with no package script involved. They are third-party agent instructions; see D-013.

**Next:**

1. Baseline commit of the unmodified import (awaiting approval).
2. Rebrand slice: product name, logos, sponsor and upstream links; rename templates.
3. Flag off out-of-scope surfaces (D-012) behind env flags, with tests.
4. Phase 1 docs (product requirements, architecture, data model, region support, integration policy, threat model, roadmap, backlog, acceptance criteria, launch checklist).

## 2026-11-17: Phase 0 gate and verification spike

**Gate:** the user approved Option A and the verification spike.

**Spike result: passed.** Full details are in `spike-reactive-resume.md`.

- Install: `--ignore-scripts`, exit 0. Typecheck: 21/21.
- Tests: 6,325 passed, 9 skipped, 16 failed, 1 suite not started. All failures are environment gaps: `pdftotext` is not installed, and the copy has no `.git` for the mobile test.
- Manual smoke test: sign up → create → edit → reload → data persisted with versions. Server PDF has extractable text; DOCX is valid.
- Cross-user read and delete return 404, and anonymous requests return 401.
- Licenses: `@formepdf` is MIT, and no blocking licenses exist among 1,362 production deps.
- Cleanup: spike dev servers stopped and spike containers removed. The scratch copy is kept for reference (about 2.5 GB, removable).

**Next (pending user go-ahead):**

- Bring the Reactive Resume source into `lol` as the foundation, without `node_modules`, with an upstream-provenance note and `THIRD_PARTY_NOTICES.md`.
- Run `git init`.
- Rebrand, and feature-flag the out-of-scope surfaces (D-012).
- Write the Phase 1 docs.

**Blocked / needs approval:**

- Installing Poppler (`brew install poppler`) to re-run the 16 PDF text-extraction tests.
- Disk space: 5.7 GiB free after the spike. A second `node_modules` inside `lol` needs about 2.3 GB.

## 2026-11-17: Phase 0 (evidence and audit)

**Done:**

- Resolved all 27 folder names. All are present with exact spelling, and `lol` was empty.
- Confirmed `job-tracker-main 2` is a different upstream project from `job-tracker-main`, not a duplicate.
- Static audit of all 26 source repositories: manifests, licenses, READMEs, pattern scans, and deep reads of the shortlisted modules.
- Scanned for install hooks, pipe-to-shell installers, committed secrets and committed personal documents.
- Wrote `repository-inventory.md`, `repository-audit.md`, `reuse-matrix.md`, `license-review.md`, `security-risks.md`, `decisions.md` and this file.

**Actual results:**

- Builds/tests executed: **none** (by design).
- Commands run were read-only: `ls`, `find`, `grep`, `du`, `diff -q`, `unzip -l` (listing only), `--version` checks, plus read-only Python inventory scripts kept in a scratch directory outside the workspace.

**Blocked / waiting:**

- **Phase 0 gate:** your review of the audit and approval of the foundation option (D-004) before any external code enters `lol`.
- The verification spike needs approval to download npm packages (network) and to start local Docker containers for Postgres/Redis.

**Not yet started (Phase 1 docs):** `product-requirements.md`, `architecture.md`, `data-model.md`, `region-support.md`, `integration-policy.md`, `threat-model.md`, `roadmap.md`, `backlog.md`, `acceptance-criteria.md`, `launch-checklist.md`.

**Known limits of the audit:**

- No Git history exists, so maintenance signals are file-based only.
- Large repos were classified from manifests, READMEs and greps, not full reads.
- Dependency licenses were not audited.

## 2026-11-27: Teams and expert review

Schema, tables and migration `20261127204742_teams`, API (10 database tests), workspace export and account deletion
(auth and export tests 58 pass), pages under `/dashboard/career/teams`, component test (3), `teams-review.spec.ts` with
two accounts passing in Chromium and WebKit including axe and 375 px. Matrix row 27 = Yes, row 28 = Part (D-073,
T-22, `product-v4/teams.md`).

An earlier note here said `--ink-3` fails contrast at 4.39:1. That was wrong: axe ran during the page fade-in. The
token is 5.36:1 and the test now waits for animations.

## 2026-11-27: Installable app, offer notes, calendar dates

Service worker storing only `offline.html`, install help in Preferences (`installable-app.spec.ts`, Chromium); inherited
publishing workflows made manual only (tooling workflow tests 22 pass); `apps/mobile` untouched, roadmap written (D-074,
`product-v4/installable-app.md`). Private negotiation notes on offers, excluded from AI prompts (career tests 118 pass,
`offer-notes.spec.ts` 3/3). Readiness dates download as `.ics` (unit test). Extras scored in `product-v4/leadership.md`.

## 2026-11-27: Integrated run, first attempt

Package tests failed in `db`: four new foreign keys (`apply_queue_event` and `apply_queue_item` on `application_id`,
`team_event.user_id`, `team_shared_application.application_id`) had no index. Per-feature runs had not included the `db`
package. Added the indexes and migration `20261127213836_queue_team_fk_indexes`; `db` tests then passed (6).

## 2026-11-27: Final checks for product-v4

12 of 12 integrated steps pass; WebKit, sample-listing and real-extension journeys pass (`product-v4/verification.md`).
Fixed on the way: offers test mock, translation extract, missing phone navigation on the application queue (with a
journey). The screenshot script now waits for text and stays under the 60-a-minute session-check limit; earlier spinner
captures were that limit, not slow loading. Review environment restarted on http://localhost:3100. Nothing committed.
