# Audit: job-tracker-main 2 (folder `job-tracker-main 2/`)

Verdict: **Reimplement the ideas independently.** MIT, well-designed data model; its integrations are unofficial LinkedIn/Gmail page automation. This folder is **not** a duplicate of `job-tracker-main` (different upstream; see `docs/repository-inventory.md`).

| # | Field | Finding | Status |
|---|---|---|---|
| 1 | Path / origin | `job-tracker-main 2/` (contains a space), no Git metadata. `package.json` repository `github.com/Muatasim-Aswad/job-tracker`. `VERSION` 2.0.2. | V |
| 2 | Verified purpose | Self-hosted "one lasting record per job" tracker: listings, status changes, notes and materials stay attached to one job; a browser extension captures LinkedIn listings and Gmail job emails; reviewed Easy Apply answers are filled while **submission stays manual**; agents get structured context through OpenAPI. | V |
| 3 | Stack | pnpm monorepo: FastAPI API (`apps/api`, Python, uv), React 19 + Vite web (`apps/web`), browser extension (`apps/extension`), shared TS package; SQLite (libSQL) with optional Turso sync. | V |
| 4 | Main modules / paths | `apps/api/app/{core,modules,platform,shared,infra,maintenance}`; `core/schema.sql`; `core/deps.py` re-exports `require_api_key`; `apps/extension`; `docs/`. | V |
| 5 | Real vs placeholder | Substantial: 418 non-test source files, 159 test files, no TODOs. LinkedIn and Gmail are the only built-in integrations ("Sites without a built-in integration → add manually"). | V |
| 6 | Auth / authorization | **Single user** protected by an API key (`app/platform/dependencies`: `require_api_key`); it binds to `127.0.0.1` (`core/lifecycle.py:99,165`). No ownership model. | V |
| 7 | Data model | `core/schema.sql`: `jobs` (status, hidden, starred, advisory `company_key`/`title_key`, JSON `meta`), **`listings`** (many per job; `UNIQUE(platform, platform_id)`, `url`, `apply_type`, `captured_at`, `closed_at`), **`events`** (timeline with nullable `listing_id` provenance, UTC `ts`, `meta_hash` for novelty), `documents` (type cover_letter/motivation_letter/cv/other, requested required/optional), `blocked_companies`, `search_log`. | V |
| 8 | External integrations | LinkedIn pages (extension DOM capture), Gmail (job emails). Both "unofficial" per its README. | V |
| 9 | AI providers | None in the app; it exposes context to external agents. | V |
| 10 | Resume | `documents` rows only (materials), no editing. | V |
| 11 | Discovery / application | Capture while browsing; fill Easy Apply questions from reviewed answers; submission manual. | V |
| 12 | Tracking | Kanban dashboard, correctable timeline, attention rules, **repost handling: suggested matches are reviewed and merging is never automatic** (README, `docs/FEATURES.md`). | V |
| 13 | Tests / build | 159 test files; CI `ci.yml`, `container.yml`, `release.yml`. **Not run.** | N |
| 14 | Deployment | Dockerfile and `compose.yaml`; local-first. | V |
| 15 | Maintenance | `VERSION` 2.0.2, changelog `[Unreleased]`, `mise` toolchain files. | P |
| 16 | Security / privacy | Depends on third-party page layouts and, per its own README, "remain subject to each platform's terms". `PRIVACY.md`, `SECURITY.md` present. | V |
| 17 | Licence | MIT (`LICENSE`, "Copyright (c) 2026 muatAsim"; `package.json` MIT). | V |
| 18 | Exact reusable files | **Ideas (decision D-006):** separate `listings` (source records with their own identity and close time) from `jobs`; an event timeline with listing provenance and a content hash; *advisory* duplicate keys that never auto-merge; documents per job with required/optional. | V |
| 19 | Integration effort / coupling | Python/SQLite → Drizzle/PostgreSQL: reimplement. | P |
| 20 | Recommendation | **Reimplement the idea independently** (job ↔ listing separation, reviewed merges). | — |
