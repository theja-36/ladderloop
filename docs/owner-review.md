# Owner review package

For the owner. One page to decide from. Every claim links to evidence in the repository. **The product is a locally verified release candidate, not a launch-ready service.** Nothing has been committed, pushed, deployed, purchased, or sent.

## 1. What the product actually does today

Working and verified locally (real PostgreSQL, real browser, built server):

- Account, sign-in, residence country and target countries kept separate (D-009).
- **Manual job and internship intake**: paste text or type details, job vs internship, country, work arrangement, employment type, deadline, pay with its own currency and period, original text and provenance kept, duplicate warnings, a saved link kept only as a reference.
- Applications: stages, deadlines as next steps, follow-ups, notes, interviews, history, the exact resume and letter version recorded when you apply (immutable).
- Resumes and cover letters: editor with live page, autosave, versions, PDF/DOCX/JSON export; the cover-letter conflict bug (B-3.5) is fixed.
- Offers in their original currencies and pay periods, no conversion. Debrief, interview prep and practice screens work without AI for what does not need a model.
- AI **infrastructure**: provider configuration per user, request limits, a weekly server-side allowance, proposals with before/after and accept/reject, a limited-heuristic warning about claims, redacted logs.
- Plan page and a billing **foundation** (plans, entitlements, subscription states, webhook handling).
- Operations: health and liveness, a local backup/restore drill, a bounded load run, hardened PDF reading.

## 2. The distinctions that matter

| Do not read this as…        | Because…                                                                                                                                              |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| "9 countries supported"     | Nine markets are _configured_ (US, GB, IN, AU, DE, FR, NL, IE, ES). **No country has a verified job source.** Every country says so in the product    |
| "finds jobs"                | **Automated discovery is off and unavailable.** Manual intake works. No job source is approved (E-1)                                                  |
| "AI works"                  | The AI _infrastructure_ is tested without a model. **Live-model quality, injection resistance and matching quality are untested** (E-3)               |
| "billing works"             | A _foundation_ with a test double. **No payment provider is selected or verified**, no prices or terms exist, checkout is refused (E-8)               |
| "disaster recovery is done" | A **local** backup/restore drill with synthetic data passed. Production backups, point-in-time recovery and object-storage restore are untested (E-7) |
| "accessible"                | Automated checks pass on 17 screens and no keyboard traps were found. **No screen-reader pass** was possible                                          |
| "translated"                | New strings are extracted for 56 locales, **English only is written**                                                                                 |

## 3. Decisions and reviews only you can give

1. **Phase 1 specifications to review**: [product-requirements](product-requirements.md), [architecture](architecture.md), [threat-model](threat-model.md), [acceptance-criteria](acceptance-criteria.md), [launch-checklist](launch-checklist.md), plus [data-model](data-model.md), [region-support](region-support.md), [integration-policy](integration-policy.md), [roadmap](roadmap.md), [backlog](backlog.md), [decisions](decisions.md) (D-001 to D-029).
2. **Job sources** (E-1): authorize any in writing, or decide to launch manual-intake only and say so in the product. Adzuna is optional (E-2).
3. **AI provider and spend** (E-3).
4. **Payment provider, prices, trial and refund terms, tax** (E-8).
5. **Legal and privacy review** (E-4): terms, privacy notice, consent, subprocessors, each launch country.
6. **Hosting, domain, email delivery, backups** (E-7), and the deployment hardening in `launch-checklist.md` (a worker thread is not a sandbox).
7. **Credentials exposed in your sibling folders** (E-5): rotate; nothing was deleted or rotated for you.
8. Final brand assets (polish; the name **lol** is decided).

## 4. Remaining security, accessibility and legal review

- Security: independent review and penetration test not done; deployment hardening (B-2.7); many-account abuse controls (B-2.8); review of every inherited log line (B-2.6); CSP `connect-src` narrowing (B-2.5); billing signature, replay and delivery semantics with a real provider (`security-parsing.md` §4). Boundaries of the claims already made: [security-parsing](security-parsing.md), [data-flows](data-flows.md).
- Accessibility: screen-reader pass (VoiceOver, NVDA) by a person; keyboard-only passes of screens beyond those scanned. See [accessibility](accessibility.md).
- Legal: nothing here is a compliance claim.

## 5. Run it locally

Requires Node (see `.nvmrc`), pnpm, Docker.

```bash
pnpm install --frozen-lockfile --ignore-scripts
docker run -d --name lol-pg -e POSTGRES_PASSWORD=postgres -p 127.0.0.1:55901:5432 postgres:18
docker run -d --name lol-redis -p 127.0.0.1:56901:6379 redis:7-alpine
cp .env.example .env.local
```

Edit `.env.local`: set `DATABASE_URL` (for example `postgresql://postgres:postgres@127.0.0.1:55901/lol_dev`; create that database first), `REDIS_URL="redis://127.0.0.1:56901"`, `STORAGE_BACKEND=local`, and **generate your own** `AUTH_SECRET` and `ENCRYPTION_SECRET` (`openssl rand -hex 32` for each; never commit them; `.env.local` is git-ignored). Then:

```bash
pnpm db:migrate
pnpm dev
```

A production build: `pnpm build`, then run `node apps/server/dist/index.mjs` with the same environment (`NODE_ENV=production`, `APP_URL`, `PORT`).

## 5a. Use it yourself (review environment, synthetic data only)

```bash
pnpm build                      # once, if apps/server/dist is missing
tooling/review/start.sh         # PostgreSQL + Redis in Docker, server on http://localhost:3100 (127.0.0.1 only)
node tooling/review/seed.mjs    # synthetic demo account and sample records, all labelled SAMPLE / (synthetic)
tooling/review/stop.sh          # stops everything and deletes the review data
```

Sign in at `http://localhost:3100/auth/login` with `demo@lol-review.test` and the synthetic demo password printed by the seed script. Secrets are generated into `~/.lol-review/` (outside the repository) and never printed. No tunnel, no public address.

## 6. Run the checks

```bash
export TEST_DB_ADMIN_URL="postgresql://postgres:postgres@127.0.0.1:55901/postgres"
pnpm lint && pnpm typecheck
node tooling/dev/test-db.mjs exec -- pnpm exec turbo run test typecheck --concurrency=1 --continue --filter='!mobile' --force
pnpm test:e2e:local --build --workers=3          # builds, then the whole browser suite
node tooling/ops/backup-restore-drill.mjs         # local backup and restore drill
node tooling/ops/load-check.mjs                   # after a build; bounded load, concurrency and hostile-PDF check
```

Do not run `pnpm format` across the repository (it rewrites committed documents); format only the files you change.

## 7. Setting up what is missing (all optional for local use)

| Capability  | What to provide                                                                                                                                                     | Where                        |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------- |
| AI          | An account with a provider you choose; the person using the app enters their own key under Settings, AI. Optionally `AI_REQUESTS_PER_WEEK` as an operator safeguard | `data-flows.md`, E-3         |
| Billing     | A provider decision, then an adapter written from that provider's documentation and tested in its test mode. Until then `BILLING_PROVIDER="none"`                   | D-027, E-8                   |
| Email       | SMTP settings (`SMTP_*`). Without them no email is sent; templates render locally for every locale                                                                  | `operations.md`              |
| Deployment  | Hosting, domain, TLS, backups, `TRUSTED_PROXIES`, Redis, hardening in `launch-checklist.md`                                                                         | E-7                          |
| Job sources | Written authorization, then the source registry entry and an adapter                                                                                                | `integration-policy.md`, E-1 |

## 8. What changed in the last pass (for reviewers)

[Cover-letter conflict fix](decisions.md) (D-028), parser and limit boundaries and hostile-PDF isolation (D-029, [security-parsing](security-parsing.md)). Latest verification numbers are in `progress.md`.

## 9. Proposed commit boundaries

In `handoff.md` (fifteen reviewable commits, with a suggested order; the last pass added the cover-letter lineage change, the PDF worker and this review package). Nothing is committed until you approve.
