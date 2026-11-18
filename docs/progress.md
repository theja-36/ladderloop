# Progress Log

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
- Editing the resume in the browser *after* applying (covered by the DB journey test through the API).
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
