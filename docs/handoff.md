# Handoff

Exact state for the next session or engineer. Read `owner-review.md`, `progress.md` (newest first), `decisions.md`, `roadmap.md`, `backlog.md` and `integration-policy.md` with this.

## State at the end of the competitor-parity phase (2026-11-27, newest)

Read `product-v4/feature-parity-matrix.md` (23 Yes, 5 Part, none live-verified), `product-v4/verification.md` and
`product-v4/review-walkthrough.md`. Owner actions O-22 to O-27 are new. Everything since `b5d797f` is committed **locally** on
`main`; nothing is pushed. Review with `pnpm build`, then `bash tooling/review/start.sh && node tooling/review/seed.mjs`
(http://localhost:3100). Migrations from this phase are in `migrations/`; apply before running against an older database.

## State at the end of the final correction pass (2026-11-19)

Read `product-v2/acceptance-reconciliation.md` first: it separates what a person can do in the interface, what is tested
only on synthetic data, what is verified live (**nothing**), what is deliberately unavailable, and what production needs.
The earlier "complete" status is withdrawn. Results by revision, browser coverage and the failure diagnosis are in
`product-v2/verification.md` and `product-v2/e2e-capacity.md`; source options in `product-v2/first-source-options.md`.
Uncommitted on `main` (last commit `b5d797f`); no remote. Run the browser suite with `--workers=2` on a shared machine;
`E2E_WEBKIT=1` adds the WebKit project. Review with `bash tooling/review/start.sh && node tooling/review/seed.mjs`; the exact walkthrough is `product-v2/review-walkthrough.md`.

## State at the end of the product v2 completion pass (2026-11-19)

Everything locally executable in `product-v2/roadmap-v2.md` is built and verified; see `product-v2/acceptance-reconciliation.md`
(journey by journey) and `product-v2/verification.md` (what ran, what failed first). Still uncommitted on `main` (last commit
`b5d797f`); no remote. Review it with `bash tooling/review/start.sh && node tooling/review/seed.mjs` (http://localhost:3100,
sample listings on, digest mode `outbox`, files under `~/.lol-review/outbox`). Re-run everything with `pnpm verify:v2`
(needs `TEST_DB_ADMIN_URL`; use `--workers=2` for the browser suite on a busy machine).

Not done, and why: no live source (O-1, O-2), no real email (O-4), no deployment (O-7), no model provider (O-5), no approval
ledger or send-to-employer capability (D-037; needs a verified integration first), no screen-reader pass (needs a person).

## State at the end of the product v2 pass (2026-11-19, latest)

A fifth uncommitted pass turned the release candidate into the student-first discovery product (D-030 to D-038). Read `product-v2/` (start with `owner-actions.md` and `architecture.md`), then the newest `progress.md` entry. Everything is local and synthetic: no source approved, no provider, nothing deployed or sent. Review locally with `bash tooling/review/start.sh` then `node tooling/review/seed.mjs`, at http://localhost:3100 (sample listings are on in that script only). Open items are `V-*` in `backlog.md`.

## State at the end of the fourth pass (2026-11-18, latest): locally verified release candidate

Not launch-ready. Four uncommitted passes are in the working tree. Start with `owner-review.md` (what exists, what is unverified, what only the owner can decide), then the newest `progress.md` entry (numbers from one final tree), `security-parsing.md` (boundaries of the security claims) and `launch-checklist.md`. The cover-letter false conflict (B-3.5) is fixed (D-028); PDF parsing runs in a bounded worker thread (D-029). Nothing was committed, pushed, deployed, purchased or sent. Recreate the disposable services with the commands below (I remove them when I finish).

## State at the end of the third pass (2026-11-18)

Three uncommitted passes are in the working tree (intake; security and foundations; billing foundation, inherited-area verification and local operations). Read the newest `progress.md` entry first, then `roadmap.md` (release reconciliation) and `external-dependencies.md`. Recreate the disposable services with the commands below (I removed them); run the drills with `node tooling/ops/backup-restore-drill.mjs` and, after `pnpm build`, `node tooling/ops/load-check.mjs`.

## State at the end of the second pass (2026-11-18, later)

Two uncommitted passes are in the working tree: intake (D-020 to D-022) and the security/foundation pass (D-023 to D-025). Latest evidence is the newest `progress.md` entry; the external blockers are `external-dependencies.md`. WebKit and `@axe-core/playwright` are installed (see `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`).

## State at the end of the intake slice (2026-11-18)

- Branch `main`, no remote. Last commit `b5d797f` (audit docs). **The intake slice below is uncommitted**; nothing was pushed. Commit boundaries are proposed at the end of this file.
- Intake slice: verified as listed in `progress.md` (40/40 turbo tasks excluding `mobile`; 3/3 new browser journeys; production build passes).
- Known red: `mobile` test `src/dev/storyboard/edges.test.ts` (needs a git-ignored upstream folder). The 13 WebKit specs now pass after installing WebKit.

## How to reproduce the checks

Disposable services (local ports; nothing outside this machine):

```bash
docker run -d --name lol-pg-test -e POSTGRES_PASSWORD=postgres -p 127.0.0.1:55901:5432 postgres:18
docker run -d --name lol-redis-test -p 127.0.0.1:56901:6379 redis:7-alpine
# wait for two "ready to accept connections" lines in `docker logs lol-pg-test`
export TEST_DB_ADMIN_URL="postgresql://postgres:postgres@127.0.0.1:55901/postgres"
node tooling/dev/test-db.mjs exec -- pnpm exec turbo run test typecheck --concurrency=1 --continue --filter='!mobile' --force
pnpm test:e2e:local --build --workers=3                  # the whole browser suite on a fresh build
node tooling/ops/backup-restore-drill.mjs && node tooling/ops/load-check.mjs   # local drills (load check needs the build)
pnpm lint && pnpm --filter web exec lingui check sync   # lint; catalogs via `pnpm exec turbo run lingui:extract --filter=web`
pnpm docs:gen                                            # after API contract changes
```

Do not run `pnpm format` on the whole repository: it rewrites committed markdown. Format only the paths you changed: `pnpm exec vp fmt --write <paths>`.

## Rules that must keep holding

- Never fabricate qualifications, dates, degrees, work authorization, visa eligibility or application answers; pasted and imported text is data, not instructions.
- No fetching of links, boards or pages unless the source registry marks the source `permitted` with evidence and an authoriser **the owner** filled in, plus an adapter, plus `FLAG_ENABLE_JOB_SOURCE_FETCH`. `VERIFIED_JOB_SOURCES` stays empty until an integration is verified end to end.
- No sending of applications or email, no deploy, purchases, or pushes without explicit owner approval. Commits follow the owner's approval policy.
- Country concepts stay separate (D-009). Sent resume and letter versions stay immutable (D-007, D-017).

## What is next

No further feature work is queued. What remains is owner decisions and external validation gates, listed in `owner-review.md` (sections 3 and 4) and `launch-checklist.md`: job-source authorization, AI provider and spend, payment provider and terms, legal and privacy review, hosting and deployment hardening, backups and alerting, a screen-reader pass, an independent security review, and credential rotation in the sibling folders. Open engineering items are in `backlog.md` and are not launch blockers unless `launch-checklist.md` says so.

## Owner-only items

Authorize any job source in writing (O-1), decide on Adzuna (O-2), rotate exposed identifiers and delete the cookie file and personal documents in two audited folders (O-3), name and brand (O-4), legal and privacy review before public launch (O-5). See `backlog.md`.

## Proposed commit boundaries (for the owner to approve)

1. `feat(schema,db): opportunity details, intake provenance, job-source registry, plans and subscription tables` (schema package; `packages/db/src/schema/{applications,billing}.ts`; migrations `20261118061232_opportunity_intake` and `20261118121735_billing_foundation`; env settings and `.env.example`).
2. `feat(api): job and internship intake, duplicate check, link kept as a reference` (applications DTO, service, router, `parsePosting` gate, their tests including the real-database suite).
3. `feat(api): AI allowance, entitlements and billing core` (`ai/usage.ts`, `features/billing/*`, tests; webhook route and its test in `apps/server/src/http`).
4. `fix(api): redaction, import limits, page-reading gate, letter caps, per-account ceiling, PDF concurrency, health split` (`log-redaction.ts`, `ai/service.ts`, `agent/page-reading.ts`, `cover-letters/draft.ts`, `rate-limit`, `pdf-analysis.ts`, `health.ts`, tests and the two router-test mocks).
5. `feat(web): intake form, details, provenance, filters, deadlines, offers from structured pay, coverage note, plan page` (web components, fixtures, tests, route tree, settings nav; the claim-warning copy).
6. `feat(web,server): lol front page` (`features/lol-home`, `_home` routes, `static/web.ts`, `static/seo.ts`, tests).
7. `fix(web): accessibility findings` (skip-link target, offers definition list, theme tile contrast).
8. `test(e2e): intake, workspace tabs, inherited flows, accessibility and keyboard journeys; sign-out expectation` (`tests/e2e`, `@axe-core/playwright` in `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`).
9. `test(resume,email): claim-check fixtures and email locale matrix` (`claims-evaluation.test.ts`, `auth-matrix.test.tsx`).
10. `chore(ops): backup-restore drill, load check and local review environment` (`tooling/ops`, `tooling/review`).
11. `docs: policy, specifications, roadmap reconciliation, data flows, operations, accessibility, external dependencies, decisions, progress, handoff` (docs except `spec.json`).
12. `chore: regenerate OpenAPI spec and translation catalogs` (`docs/spec.json`, `apps/web/locales/*`).
13. `fix(web,api,db): cover-letter save lineage` (migration `20261118134530_cover_letter_last_session`, `cover-letter` schema and service, `documents/service.ts`, `features/letters/store.ts`, `reopen.test.ts`, the lineage integration test, the four letter specs in `inherited-flows.spec.ts`). Land before 12 so the catalogs and spec are generated from the final code.
14. `fix(api,server): run PDF extraction in a bounded worker, close anonymous PDF checks, lower Word limits` (`pdf-extract-core.ts`, `pdf-analysis.ts` and tests, `__fixtures__/pdf-worker-*.mjs`, `apps/server/src/pdf-extract-worker.ts`, `apps/server/vite.config.ts`, `packages/api/package.json`, `resume/checks.ts`, `ai/service.ts`, `docx-text.ts` and tests, the two updated tests).
15. `docs(review): owner review package, walkthrough and screenshots` (`docs/owner-review.md`, `docs/review/*`, `docs/security-parsing.md`, `tests/e2e/specs/walkthrough.spec.ts`).

Order suggestion: 1, 2, 3, 13, 4, 14, 5 to 10, 11, 15, 12 (generated files last).
