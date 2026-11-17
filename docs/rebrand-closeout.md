# Rebrand Slice Closeout and Product Status

Date: 2026-11-17. Status of this slice: **implemented and verified as described below, not committed, not reviewed by the project owner.** Nothing in this document means you have reviewed or approved the code.

Revision under test: the baseline commit `d95e591` plus the uncommitted working tree described in §1 (diff fingerprint `md5(git diff)` recorded at the final run; see §3.5).

---

## 1. Scope and changed files

### Git status

- Branch `main`, one commit (`d95e591 chore: import Reactive Resume 6.1.1 as the lol foundation`). Everything below is uncommitted.
- **144 paths changed:** 140 modified, 2 deleted (staged `git rm`), 2 new untracked files.
  - 56 are translation catalogs (`apps/web/locales/*.po`): +4,858 / −6,594 lines, mostly Lingui re-sorting entries.
  - 88 are code, tests, assets, configuration and docs: +634 / −760 lines at the time of the count (before the error-log fix and this document).
- Every changed path belongs to this slice; I found no unrelated or pre-existing changes. The full per-file stat list from `git diff --stat` is kept outside the repo, in the session scratch folder (`…/scratchpad/diffstat.txt`).

### Files changed, by area

| Area | Files |
|---|---|
| Brand constant (new) | `packages/utils/src/brand.ts`, `packages/utils/package.json` (export) |
| OAuth security fix | `packages/auth/src/config.ts`, `packages/env/src/server.ts`, `turbo.json`, `.env.example`, `apps/server/src/http/oauth-flow.integration.test.ts`, `apps/server/src/http/oauth-first-party-unset.integration.test.ts` (new) |
| Stack-frame logging fix | `apps/server/src/http/error-log.ts`, `apps/server/src/http/error-log.test.ts` |
| Server SEO, metadata, health | `apps/server/src/static/{seo,web}.ts` + tests, `apps/server/src/openapi/{generator,generate-spec,metadata}.ts` + `metadata.test.ts`, `apps/server/src/mcp/server.ts`, `apps/server/src/http/health.ts`, `apps/server/src/static/resume-page.test.ts` |
| API strings | `packages/api/src/context.ts`, `dto/application.ts`, `features/{auth,flags,cover-letters}/router.ts`, `features/career/jobs.ts` |
| Email | `packages/email/src/templates/{auth.tsx,auth-messages.ts,auth-catalog.json,auth.test.tsx}` |
| Exported documents / public resume page | `packages/pdf/src/html/{document.ts,messages.ts,web-page-catalog.json}`, `packages/schema/src/resume/data.ts` (describe text), `packages/utils/src/ics.ts` |
| MCP card | `packages/mcp/src/{mcp-server-card,contracts}.ts` |
| Shared UI | `packages/ui/src/components/brand-icon.tsx` |
| Authenticated web app | 20 files under `apps/web/src` (app shell, auth layout and pages, settings, download menu and tab, share panel, insights export, ATS checker, review page, builder kit, SEO, error messages, AI consent) + 6 test files |
| Web static | `apps/web/index.html`, `apps/web/public/*` (icons, logo, favicons, PWA/maskable/Apple icons, banner, OG logo, manifest, `third-party-notices.txt`), `apps/web/{PRODUCT,DESIGN}.md` |
| Deleted | `apps/web/public/funding.json`, `.github/.well-known/funding.json` (upstream donation manifests) |
| Test path fixes (upstream bugs) | `packages/pdf/src/hooks/use-register-fonts.test.ts`, `tooling/docker-publishing.test.ts` |
| Catalogs | `apps/web/locales/*.po` (56) |
| Docs | `UPSTREAM.md`, `docs/progress.md`, `docs/decisions.md`, this file |

### Completed

1. One brand constant (`APP_NAME`, `APP_ID`, `BRAND_MARK_PATH`). Interface strings use an `{appName}` placeholder. 784 catalog entries (14 messages × 56 locales) were rewritten with their translations kept, and none had to be cleared.
2. **Security:** the hard-coded upstream OAuth callback is replaced by `OAUTH_FIRST_PARTY_CALLBACK_URL`. When it's unset, no client can skip consent.
3. Upstream identity and claims removed from the authenticated app, account emails, public resume page, server SEO and structured data, and API, MCP and integration metadata. That covers contact, donation, Discord, Crowdin, GitHub, the "passion project by…" footer, and the "free / open-source / MIT / no paywall / price 0" claims.
4. Placeholder brand assets generated from one mark; manifest and `index.html` rebranded.
5. `/third-party-notices.txt` rewritten and verified as served (§4).
6. The stack-frame parser no longer drops frames from install paths with spaces or percent-encoding, with regression tests (§2–3).
7. Two upstream tests that built file paths with `URL.pathname` now use `fileURLToPath`.

### Intentionally deferred (with reason)

| Item | Reason |
|---|---|
| Public marketing homepage (`apps/web/src/features/homepage`, `/`, `/ats-checker`, `/resume-templates`) and the GitHub-stars endpoint (`packages/api/src/features/statistics`) | Needs a product decision: replace it, or gate `/` to sign-in. **It is still served publicly and still presents the upstream** (§5). This is a launch blocker. |
| Docs site (`docs/*.mdx`, `docs/spec.json`) | Upstream documentation; needs a rewrite, not a rename. |
| Mobile app, `plugins/`, `.claude-plugin/`, `packages/dsh-plugin`, `cloudron/`, `server.json`, `crowdin.yml`, `.github/workflows` | Out of MVP scope (D-012) or upstream release infrastructure. |
| PDF template names (Pokémon-named) | Template ids are stored in users' resume data; renaming needs a migration and a compatibility check (§5). |
| Product version (still 6.1.1) | A versioning strategy must be agreed first (§5). |
| Redis key prefix `reactive-resume` | Internal only; changing it would orphan cached keys. |

### Unresolved issues

1. The public homepage still presents as Reactive Resume. **Must not be deployed publicly as is.**
2. Bundled fonts ship without their OFL licence text (`apps/web/public/fonts/fira-sans-condensed-500.ttf`, `ibm-plex-serif-*.ttf`, and the `@fontsource` packages bundled by Vite). This is pre-existing upstream behaviour (§4).
3. The served notices file covers only Reactive Resume and Forme; the full third-party licence texts are not served (§4).
4. A `sent` resume version is deleted when its resume is permanently deleted (D-007 gap; §7).
5. Target search countries default to being inferred from the time zone (§6).
6. The upstream mobile storyboard test depends on a private file (§2).

---

## 2. Test failures: exact list and classification

The "19" in my previous report was the total from a full run in which three web tests were also failing; I fixed those afterwards. The full list from that run, by exact name:

| # | Package | Test (file › name) | Failure reason | Class | Resolution |
|---|---|---|---|---|---|
| 1–16 | `@reactive-resume/pdf` | `src/forme/export-text.integration.test.ts` › "preserves exported Unicode text: …" ×11 (Hebrew ×2, Arabic ×2, Devanagari ×3, Japanese, emoji ×2, symbols), "preserves word separators inside unmarked inline span / em / a" ×3, "measures the "?" it draws for unsupported characters, retaining their warning and authored text", "preserves a character supported by another text's font when repairing its unsupported occurrence" | `spawnSync pdftotext ENOENT` (`export-text.integration.test.ts:27` reads generated PDFs back with Poppler) | **Missing system dependency** | Poppler 26.11.0 installed with Homebrew. The file now passes 17/17. |
| 17 | `server` | `src/http/error-log.test.ts` › "describeError › logs frames of an ordinary error and none of its message" | Zero frames extracted | **Code defect** (path handling) | Fixed in `error-log.ts` (§3.2) |
| 18 | `server` | `src/http/error-log.test.ts` › "describeError › does not take a line of the message for a frame, even when the message changed after the stack was made" | Same | **Code defect** (path handling) | Same fix |
| 19 | `mobile` | `src/dev/storyboard/edges.test.ts` (suite failed to run) | `ENOENT … .agents/handoff/mobile-final/design/layout` | **Missing upstream artifact**, plus a **test design defect** (a committed test hard-depends on a git-ignored, maintainer-local file and fails instead of skipping); **intentionally excluded product surface** (mobile, D-012) | Documented, not changed (§3.4) |
| 20 | `web` | `src/libs/error-message.test.ts` › "connection and reply failures › names a lost connection in every browser's words, but not other type errors" | Expected the old brand name | **Test fixture** expected old copy (intended change) | Assertion now uses `APP_NAME` |
| 21 | `web` | `src/features/career/coach-chat.test.tsx` › "names a lost connection and offers another AI connection only for provider failures" | Same | Same | Same |
| 22 | `web` | `src/features/resume/share/download-tab.test.tsx` › "offers peer feedback only after a successful export and clears it for a new format or failure" | Looked for the removed Donate/Discord links | Test tracked removed upstream UI (intended change) | Rewritten to check the same done/clear behaviour, plus that no external links are shown. Renamed accordingly. |

### The four path-related failures

- **Fixed with `fileURLToPath` (test-code defects, not product code):**
  1. `packages/pdf/src/hooks/use-register-fonts.test.ts` › "italic faces › are never asked for by a template's own…" built `new URL("../templates", import.meta.url).pathname`, which keeps `%20`, so `readdir` failed (`ENOENT … arcatic%20jobs/…`).
  2. `tooling/docker-publishing.test.ts` › "promotes complete SHA indexes: …" (4 cases counted as one cause) passed `new URL("./docker/promote.sh", …).pathname` to `bash`, with the same `%20` problem.
- **The two `error-log` failures were a different issue: product code, not test code.** The parser in `apps/server/src/http/error-log.ts` only accepted locations made of `[\w./\\:<>@+~-]`. V8 prints `file:///…/my%20dir/…` for ES modules (the production server runs `dist/index.mjs`) and a literal space for CommonJS/tsx paths, so every frame was dropped for any install path containing a space or a percent-encoded character. I did not class this as environmental: I reproduced it from first principles (§3.2), and it affects real deployments under such paths.

---

## 3. Validation

### 3.1 PDF dependency

- `brew install poppler` installed Poppler 26.11.0. Poppler is GPL-2.0/3.0, which is fine as a **local test tool only**: it is never bundled with or linked into `lol`.
- Result: `export-text.integration.test.ts` passes **17/17**.

### 3.2 Frame parser

1. **Clean baseline:** `git worktree add --detach <scratch>/lol-baseline HEAD`, at a path with no spaces, then `pnpm install --frozen-lockfile --ignore-scripts`. `error-log.test.ts` passes **3/3** on the unmodified commit.
2. **Same code under `…/arcatic jobs/lol`:** 2/3 fail.
3. **Root cause from first principles:** a script run with Node 26 in a directory named `with space` printed `at inner (file:///…/with%20space/t.mjs:1:27)` for ESM and `at inner (/…/with space/t.cjs:1:27)` for CommonJS. Both are valid frames that the old pattern rejects.
4. **Minimal fix:**
   - `%` is allowed anywhere in a location.
   - Spaces are allowed only in locations that are clearly absolute (`/…`, `file://…`, `C:\…`).
   - Relative locations with spaces are still rejected, so message text such as `at some value:1:2` stays out of logs (the parser's purpose).
5. **Regression tests added:**
   - "keeps frames from absolute paths that contain spaces or percent-encoding" covers ESM `%20`, a non-ASCII `%C3%A9` path, CommonJS paths with spaces, a bare frame, and a Windows path.
   - "still rejects message-like lines with spaces that are not absolute paths" is the safety check.
6. **Proof the tests detect the defect:** with the old parser in the no-space baseline worktree, the new path test **fails** and the safety test passes. With the fix, **5/5 pass in both locations.**

### 3.3 Production build

- `turbo run build --filter=web --filter=server`: **2/2 successful.**

### 3.4 Mobile artifact

| Item | Value |
|---|---|
| Expected path | `.agents/handoff/mobile-final/design/layout/*.json` (`apps/mobile/src/dev/storyboard/edges.test.ts:81`) |
| Provenance | Upstream's private design-handoff bundle. `apps/mobile/AGENTS.md:45` says it lives in the git-ignored `.agents/handoff/mobile-final` folder and exists only on the maintainer's machine. `apps/mobile/PLAN.md:4` points to `/Users/amruth/Projects/reactive-resume/.agents/handoff/mobile-final`. |
| Why unavailable | `.gitignore:52` (`.agents/*`) excludes it, so it was never in the published source or this archive. |
| Separation | Mobile is outside MVP scope (D-012). Its result is reported separately below and does not count toward the web/server result. |

### 3.5 Final integrated run

**Setup:** one revision for the whole run. `md5(git diff)` = `3bc461512d0ddfe291e3a9ada944842f` both before and after the run; the only file added afterwards is this untracked document. Command:

```
node tooling/dev/test-db.mjs exec -- pnpm exec turbo run test --concurrency=1 --continue --force
```

- Throwaway Postgres 18 and Redis 7 containers; Poppler installed.
- Turbo cache disabled (`0 cached, 21 total`).
- On the same revision: `pnpm typecheck --force` 21/21; lint `--deny-warnings` clean on all changed TS files.

| Scope | Result |
|---|---|
| **In scope (web, server, all packages, tooling): 20 tasks** | **20/20 successful. 6,195 tests passed, 0 failed, 9 skipped** (the skips are upstream's own `skip` markers in `web`) |
| Key packages | api 2,951 · web 1,162 (+9 skipped) · pdf 492 (incl. the 16 Poppler tests) · resume 322 · utils 241 · server 236 (incl. new error-log and OAuth tests) · schema 196 · import 157 · tooling 80 · docx 79 · env 73 · auth 67 · ai 39 · fonts 34 · mcp 24 · ui 18 · email 7 · db 6 · dsh-plugin 6 · odt 5 |
| **Mobile (excluded surface, reported separately)** | Jest: 41/42 suites, 149/149 tests passed; 1 suite (`src/dev/storyboard/edges.test.ts`) cannot run without the private upstream artifact (§3.4) |

**Not covered by automated tests in this run:**
- Playwright end-to-end (Chromium not downloaded).
- AI features (no provider configured).
- Real email delivery (no SMTP).

---

## 4. Licence and attribution check

**Not legal advice.** This is a record of licences and obligations for qualified review; it is not legal clearance.

| Component | Licence (evidence) | Obligation | Status in `lol` |
|---|---|---|---|
| Reactive Resume (whole fork) | MIT, "Copyright (c) 2026 Amruth Pillai" (`LICENSE`, byte-identical to `../reactive-resume-main/LICENSE` and `third_party/reactive-resume/LICENSE`) | Include the copyright and permission notice in all copies or substantial portions | Kept: root `LICENSE` unchanged (`git diff HEAD -- LICENSE` is empty); full text served in `/third-party-notices.txt`; provenance in `UPSTREAM.md` |
| `@formepdf/core` 0.31.0 (bundled WASM) | MIT, "Copyright (c) 2026 Daniel Molitor" (`node_modules/.pnpm/@formepdf+core@0.31.0…/pkg/LICENSE`) | Same | Full text served in `/third-party-notices.txt` (upstream served it for 0.26.0; now matches the shipped 0.31.0) |
| Production dependency tree (1,362 packages) | 1,170 MIT, 73 Apache-2.0, 45 ISC, 40 BSD, plus LGPL-3.0+ (`sharp-libvips`), MPL-2.0 (`resvg-wasm`, `lightningcss`), OFL-1.1 (fonts), CC-BY-4.0 (`caniuse-lite`), dual BSD/GPL `node-forge` (BSD elected) (`THIRD_PARTY_NOTICES.md`) | Notices for the bundled/redistributed parts; Apache NOTICE files; LGPL relinking terms for any distributed native binary | **Gap (pre-existing upstream):** only the list is kept in the repo; the full licence texts are not served with the web bundle |
| Self-hosted fonts in `apps/web/public/fonts` | OFL-1.1 for IBM Plex Mono (`ibm-plex-mono-OFL.txt` present); Fira Sans Condensed and IBM Plex Serif are OFL fonts but ship **without** a licence file | OFL requires the licence to accompany redistributed font software | **Gap (pre-existing upstream)** |
| Poppler | GPL-2.0/3.0 | None for `lol`: local test tool, not distributed | n/a |

### Did removing attribution remove anything required?

What I removed:
- the email footer "By the community, for the community. A passion project by Amruth Pillai" (linked to his site)
- the settings line "Reactive Resume {version} · MIT"
- links to the upstream GitHub, docs, donate, Discord and Crowdin
- the structured-data organisation and contact
- the OpenAPI `license`/`contact` fields

These are promotional, community or contact attributions. MIT requires the copyright and permission notice to be **included with copies of the software**, and that is met by the unchanged `LICENSE` and the served notices file. The OpenAPI `license: MIT` field described the upstream API's licence; `lol`'s API licence is undecided (D-016). No licence file, copyright header or NOTICE file was removed: `git diff HEAD --stat` shows no change to `LICENSE`, and the only deletions are the two `funding.json` donation manifests.

### Is `/third-party-notices.txt` actually served?

Yes:
- **Production server:** I built web and server, started `NODE_ENV=production node apps/server/dist/index.mjs`, and requested `GET /third-party-notices.txt`. It returned `200`, `content-type: text/plain; charset=utf-8`, `content-length: 2752`, with a body byte-identical to `apps/web/public/third-party-notices.txt`.
- **Build output:** `apps/web/dist/third-party-notices.txt` is identical to the source.
- **Content:** the Reactive Resume MIT text with its copyright line, and the Forme 0.31.0 MIT text with its copyright line.
- **Settings link:** the link to it is in `apps/web/src/features/settings/project-links.ts`.

---

## 5. Rebranding closeout by surface

| Surface | Status | Notes |
|---|---|---|
| Authenticated web app | **Complete** | Checked in the browser (sign-up, dashboard, settings). Remaining "Reactive Resume" strings name the importable JSON format (`documents/import/import-page.tsx:864`, `use-resume-import.ts:53,55`) and are **intentionally retained**. |
| Marketing homepage (`/`, `/ats-checker`, `/resume-templates`) | **Deferred — launch blocker** | The production server still serves upstream identity and claims (MIT, Amruth Pillai, GitHub stars, Discord, "Is Reactive Resume really free?" FAQ and its structured data). Server-side titles and structured data are rebranded; the page body is not. |
| Documentation (`docs/*.mdx`, `docs/spec.json`, `README.md`) | **Deferred** | Upstream docs; needs a rewrite. `docs/spec.json` is stale against the rebranded generator. |
| Exported documents (PDF, DOCX, JSON, public web page, ICS) | **Complete for brand marks** | Public-page credit, mark and `og:site_name` use `APP_NAME`; ICS PRODID uses `APP_ID`. PDF/DOCX contain only user content. **Intentionally retained:** the JSON export format is unchanged, so exports stay compatible with Reactive Resume. Template ids are stored in resume data; renaming the Pokémon names needs a data migration plus aliasing for imported files, so it's **deferred until verified**. |
| Email templates | **Complete** | Account emails rebranded, upstream footer removed, translations kept and verified by tests. |
| Mobile (`apps/mobile`) | **Intentionally excluded** (D-012) | 945 upstream-brand strings untouched. |
| Plugins (`plugins/`, `.claude-plugin/`, `packages/dsh-plugin`) | **Deferred** | `plugins/` is wired into the server's agent-skills endpoint and its `.mcp.json` points at the upstream's hosted service. Remove or flag off in the next scope slice. |
| CI/release workflows (`.github/workflows`, `Dockerfile` label, `server.json`, `crowdin.yml`, `cloudron/`) | **Blocked by decision** | They publish to the upstream's registries (`docker.io/amruthpillai/reactive-resume`) and check `service == "reactive-resume"`. They need replacing with `lol`'s own CI, not renaming. Not run. |

### Versioning strategy (proposal, not applied)

- `lol` gets its own SemVer release line starting at **0.1.0** in the root `package.json` `version`, which feeds the settings footer (`__APP_VERSION__`) and `/api/health` `version`.
- Upstream provenance is recorded separately and never presented as `lol`'s version:
  - `UPSTREAM.md` gains an "Upstream base" table (name, version 6.1.1, import date, lockfile hash, and the upstream commit when known).
  - `/api/health` could add `upstream: { name: "reactive-resume", version: "6.1.1" }` only if operators need it. Proposed: omit it from public responses and keep it in `UPSTREAM.md` and the build metadata.
- When upstream changes are merged later, bump `UPSTREAM.md`'s base version in the same commit; `lol`'s own version moves independently.
- Changing `package.json` `version` affects Docker labels and the OpenAPI `info.version` (`apps/server/src/openapi/generate-spec.ts`). It should be its own small commit, after you agree to 0.1.0.

---

## 6. Reconnecting to the original plan

### Is the repository audit complete?

| Document | Exists | Complete? |
|---|---|---|
| `docs/repository-inventory.md` | Yes | Yes for inventory: all 27 folders resolved, no Git metadata anywhere (stated). |
| `docs/repository-audit.md` | Yes | **Partially.** All 26 repositories are classified with evidence. Only the shortlisted ones (Reactive Resume, JobSync) have the full 20-field breakdown the brief asked for; the other 24 have condensed rows (purpose, stack, key evidence, licence, verdict). Large repos were classified from manifests, READMEs and pattern scans, not full reads (stated in its coverage section). |
| `docs/reuse-matrix.md` | Yes | Yes for capability-to-source mapping; it predates the verification spike. |
| `docs/license-review.md` | Yes | Yes for repository licences; dependency licences were resolved in the spike. |
| `docs/security-risks.md` | Yes | Yes for audit-time risks. |
| Phase 1 docs (`product-requirements`, `architecture`, `data-model`, `region-support`, `integration-policy`, `threat-model`, `roadmap`, `backlog`, `acceptance-criteria`, `launch-checklist`) | **No** | Not started. |

**Conclusion:**
- The audit is enough for the foundation choice already made (Reactive Resume), and the next slice below adds **no new foundation**.
- Before choosing the next foundations (job sources: JobSync's Greenhouse/Lever/Ashby adapters; or ideas from job-tracker-2, Dossier, JobCtrl), the audit should be completed to the 20-field standard for the candidates and the reference-only repositories.
- I propose doing that in a docs-only pass before the job-source slice, not before the journey slice below.

### Selected foundations, rejected alternatives, constraints (summary with references)

- **Selected:** Reactive Resume 6.1.1, MIT, as the forked foundation.
  - Decision: `docs/decisions.md` D-004.
  - Evidence: `docs/repository-audit.md` §1 and `docs/spike-reactive-resume.md` (typecheck, 6,325 tests, sign-up/edit/save/export smoke, cross-user denial, licence scan).
- **Candidate for later:** JobSync's Greenhouse/Lever/Ashby public-board adapters, MIT, as an isolated module (D-010). **Not incorporated; terms-of-use review still required.**
- **Reimplement ideas only:** job-tracker-2's job↔listing model (D-006). Dossier's frozen application copy and JobCtrl's approval-gated submission (both AGPL; quarantined, D-002).
- **Rejected:** LinkedIn/board automation and stealth scrapers (D-003); Python-first back ends, Firebase, Electron-first, greenfield (D-004, `repository-audit.md` "Foundation decision").
- **Licence constraints:** AGPL, CC BY-NC(-SA) and no-licence repositories quarantined (`docs/license-review.md`); jobseek's job data is CC BY-NC.
- **Architecture:**
  - TypeScript modular monolith, PostgreSQL + Drizzle, Redis, S3-compatible or local storage, better-auth, Zod, Vercel AI SDK (D-005).
  - Assisted applications only, no auto-submit (D-008).
  - Separate country concepts (D-009).
  - Brand constant (D-014), OAuth consent rule (D-015), no pricing claims (D-016).

### Product status matrix

| Capability | Status | Evidence |
|---|---|---|
| In-product resume editing | **Verified working** | Spike and visual check: sign-up → blank resume → edit fields → live preview → reload persists (`docs/spike-reactive-resume.md` steps 6–8). Upstream tests pass. |
| Resume import/export and version history | **Partially verified** | PDF/DOCX export verified (17 KB PDF with extractable text; 10 KB DOCX). `created` and `auto` versions written. Import from PDF/DOCX/LinkedIn/JSON is unit-tested (157 tests) but **not manually verified**. Restore is not manually verified. |
| Truthful AI resume tailoring with reviewable diffs | **Partially implemented, not verified** | Code exists: per-block proposals, unsupported-claim flags, requirement coverage, disclosure list (`packages/resume/src/proposals.ts`, `packages/schema/src/career-disclosure.ts`). **Never run end to end:** no AI provider configured. No evaluation fixtures yet. |
| Manual job and internship capture | **Partially implemented, not verified** | Pasted-posting parsing and application creation exist (`packages/api/src/features/applications/posting.ts`, `packages/import/src/job-posting.ts`). Not exercised manually. No internship-specific fields verified. |
| Permitted job-source integrations | **Planned / blocked by review** | None integrated. Upstream discovery uses web search through user-supplied AI and web-access providers (`packages/api/src/features/web-access/{exa,firecrawl}.ts`); that's a general search, not a permitted job feed, and needs an integration-policy review. JobSync adapters not incorporated. **No country has verified job-source coverage.** |
| Application tracking | **Partially verified** | Pipelines/lanes, statuses, `sent` resume version pinned when an application reaches Applied (`packages/api/src/features/applications/service.ts:280–299`). Tests pass; **not manually verified**. Gap: a permanent resume deletion cascades and removes the `sent` version (D-007). |
| Interview preparation | **Partially implemented, not verified** | `packages/schema/src/career-practice.ts`, the career workspace "practise" UI. Needs an AI provider; not exercised. |
| Country/region settings | **Partially implemented** | Exists: `user.locale`, `user.timezone`, address `countryCode`, per-country work-authorization rows, salary amount + currency + period (`packages/schema/src/application-profile.ts`), up to 3 target search countries (`career.ts:91`). Missing: explicit residence country, billing country/currency, hosting region, per-country market configuration. Conflict: target countries default to inference from the time zone. |
| Billing and usage limits | **Planned** | No billing. AI usage is metered per call (`ai_usage` table) but there are no plans, entitlements or limits. Deliberately late (brief §5G). |
| Security/privacy controls | **Partially verified** | Verified: resume reads and deletes are owner-scoped (cross-user 404, anonymous 401); OAuth consent fix with tests; rate-limit middleware present; data export and account deletion present in the UI. Not verified: owner scoping for applications, career and cover letters; upload/parse limits; prompt-injection handling; logging redaction beyond the error log; retention. No threat model yet. |

---

## 7. Next smallest vertical slice (proposal)

**Journey:** create account → complete profile → create/edit resume → save and reopen → export → save a job → link an immutable resume version → track the application.

### Current evidence

- Steps 1, 3, 4 and 5 are verified (spike and this slice).
- Steps 6–8 exist in code: application creation from a pasted posting; `sent` resume version written on Applied; lanes and status. Covered by upstream tests but not exercised as one journey.
- Step 2 exists only partly for countries (§6).
- The entry point `/` is the upstream marketing page.

### Missing capabilities

1. An **integrated journey test** that runs the whole path against a real database. Upstream tests are per feature.
2. **Snapshot immutability across deletion (D-007).** Permanent resume deletion, or the 30-day Trash purge, cascades away `sent` versions (`resume_version.resume_id … onDelete: "cascade"`; `applications.sent_resume_version_id … onDelete: "set null"`).
3. **Separate region fields in the profile.** Explicit residence country, target employment countries (no inference from the time zone), and a `billing` placeholder (country + currency, nullable, not used until billing exists). The hosting region is recorded per deployment (env), not per user.
4. **Market configuration** for US, UK, IN, AU and individually listed European countries (proposed first set: DE, FR, NL, IE, ES). Each entry has date/number locale defaults, salary currency and period defaults, CV/resume terminology, and **`jobSources: []` explicitly**, so the UI says no verified job sources yet.
5. **Entry point:** `/` redirects to sign-in or dashboard while the marketing homepage is replaced. Behind a flag, so the upstream homepage is never served.

### Exact scope

**Included:**
- Root-route gating with a flag and test.
- D-007 fix: proposed option is to block permanent deletion of a resume that has `sent` versions referenced by applications, and exclude such resumes from the Trash purge. The UI explains why; account deletion still removes everything. A new decision record covers it.
- Region fields: `user.residenceCountry`, `careerProfile.targetCountries` (replacing time-zone inference), `user.billingCountry` and `user.billingCurrency` (nullable, unused). Migration, DTOs, settings UI and cross-user tests.
- A typed market configuration module with the countries above and no source claims.
- One DB-backed journey integration test, plus one browser smoke test of the same path.
- Phase 1 docs: `data-model.md` and `region-support.md` for these fields only.

**Excluded:**
- AI features, job-source integrations, billing logic, translation of new strings, the homepage redesign, mobile.

### Acceptance criteria

1. A new user can sign up from `/` without seeing any upstream branding or claims.
2. The user can set residence country and up to N target countries independently. Changing them never changes locale, timezone, billing fields or existing applications.
3. The user can create, edit, reload and export a resume (PDF and DOCX), and the exported text matches what was entered.
4. The user can save a job from pasted text, link the resume, and move the application to Applied. A `sent` version is recorded.
5. Editing the resume afterwards does not change the `sent` version or what the application shows.
6. Attempting to permanently delete that resume is refused with an explanation. The Trash purge skips it. Deleting the account removes everything.
7. Another user cannot read or change any of these records (404), and anonymous requests get 401.
8. The market configuration lists the countries with `jobSources: []`, and no screen claims job coverage for a country.

### Tests

- **New DB integration tests:**
  - The journey end to end.
  - `sent` version unchanged after resume edits.
  - Delete refused, and Trash purge skipping, for a referenced resume.
  - Region field validation and independence.
  - Cross-user denial for applications and region fields.
- **Unit tests:** market config schema (each country has explicit `jobSources`; no "Europe" market entry).
- **Browser smoke:** one Playwright journey. It needs the Chromium download, which requires your approval.
- **Regression:** full suite, typecheck, lint, build.

### Risks

- The upstream application and versions code is large; changing delete semantics must not break account deletion or storage cleanup.
- Introducing `targetCountries` without time-zone inference changes discovery defaults for existing users. There are none yet, so the risk is low now.
- A Playwright browser download is needed for the browser test.
- Upstream merges become harder as we diverge, so changes stay in small, isolated modules.

### Effort estimate

**3–6 working days**, medium confidence. Assumptions:
- No new foundations.
- Option "block delete" is chosen for D-007 rather than an orphan-safe snapshot store, which would add 2–3 days.
- Region UI reuses existing settings components.
- One reviewer round-trip.

---

## 8. Commit boundary proposal (awaiting approval)

I propose four commits on `main` (or on a branch, if you prefer), in this order:

1. `fix(auth): require a configured callback before an OAuth client may skip consent`
   - Files: `packages/auth/src/config.ts`, `packages/env/src/server.ts`, `turbo.json`, `.env.example`, `apps/server/src/http/oauth-flow.integration.test.ts`, `apps/server/src/http/oauth-first-party-unset.integration.test.ts`.
2. `fix(server): keep stack frames for install paths with spaces or percent-encoding`
   - Files: `apps/server/src/http/error-log.ts`, `error-log.test.ts`.
3. `test: build file paths with fileURLToPath so tests run from paths with spaces`
   - Files: `packages/pdf/src/hooks/use-register-fonts.test.ts`, `tooling/docker-publishing.test.ts`.
4. `feat(brand): rebrand the authenticated app, emails and metadata to lol`
   - Everything else, including catalogs, assets and docs.

Each commit message ends with the Claude co-author line. Nothing is pushed or deployed.
