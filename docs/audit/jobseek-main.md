# Audit: jobseek-main

Verdict: **Reference only.** A hosted commercial SaaS with a very large crawler. Its code is MIT, but its job-data collection is CC BY-NC, and its crawler uses stealth and browser lanes. The useful parts are architectural (one server-side entitlement rule; ATS breadth), not code to copy. Static audit; about 1M lines, so coverage is by manifest, listings and targeted reads, not full reads.

| # | Field | Finding | Status |
|---|---|---|---|
| 1 | Path / origin | `jobseek-main/`, no Git metadata. README: the live service `jseek.co`; `VERSION` 0.7.5. | V |
| 2 | Verified purpose | A hosted job-search service over employer career pages and ATS feeds: search, watchlists, weekly email digests, an application tracker, a paid "Narrowed" AI filter, a public REST API and an MCP server. | V |
| 3 | Stack | Monorepo (pnpm + Turborepo). `apps/web`: Next.js 16, Drizzle, better-auth, Stripe and Paddle, Supabase hints. `apps/crawler`: Python (Playwright, httpx, Alembic) and Go components. `apps/lightpanda`, `apps/murmur-shim`, `apps/trace-viewer`. PostgreSQL. Doppler secrets. | V |
| 4 | Main modules / paths | Web: `apps/web/src/{db,lib,components,content}` with `lib/{plans,paid-entitlement,watchlist-limit,auth,paddle,stripe}`; crawler: `apps/crawler/src/core/{scrapers,monitors,enrich}` (dozens of scrapers: `linkedin.py`, `api_sniffer.py`, `dom.py`, `jsonld.py`, `oracle_hcm.py`, `rippling.py`, `paylocity.py`, …), `ats_inventory`. | V |
| 5 | Real vs placeholder | Mature and tested: 1,993 non-test source files, 2,013 test files; NotImplemented 19, TODO 2. | V |
| 6 | Auth / authorization | better-auth; CSRF and rate-limit code appear widely (99 and 506 grep hits). Not traced. | P |
| 7 | Data model | ~180 SQL migrations (Drizzle `apps/web/drizzle/*.sql`); tables include `account`, `application_interview`, `candidates`, `company`, `descriptions`, `currency_rate`, subscription tables. | V |
| 8 | External integrations | Hundreds of employer sites and ATS vendors (Workable, SmartRecruiters, Greenhouse, Teamtailor, Dayforce, Oracle HCM, …), Paddle and Stripe billing, email, an AI provider for "Narrowed". | V / P |
| 9 | AI providers | References to Anthropic (9 files), OpenAI (5), Gemini (6) and one Groq/DeepSeek file in code; the paid AI filter runs on the server. Which providers are live was not traced. | P |
| 10 | Resume | None. | V |
| 11 | Discovery / application | Discovery at scale. No application submission; it links to the original posting. | V |
| 12 | Tracking | Save a job, record when applied, interview rounds and dates (`application_interview`), outcome, pipeline stats. | V |
| 13 | Tests / build | 2,013 test files; 47 CI workflows (crawler conformance lanes, CodeQL, deploy gates). **Not run.** | N |
| 14 | Deployment | High: web (Vercel config), crawler Docker images, Lightpanda renderer, backups, admission/native lanes. | V |
| 15 | Maintenance | Very active; `VERSION` 0.7.5; 47 workflows. | P |
| 16 | Security / privacy | The crawler has a `stealth` launch option (`apps/crawler/src/shared/browser.py`), a LinkedIn scraper and an "API sniffer"; `scripts/narrowed-secret-transfer.mjs` and test fixtures contain secret-shaped strings that appear to be redaction tests (values not printed). | P |
| 17 | Licence | Code **MIT** ("Copyright (c) 2025 Viktor Shcherbakov"). **`LICENSE-JOB-DATA`: the compiler's rights in the collection of postings are CC BY-NC 4.0** (non-commercial; third-party posting content excluded). Data files such as `apps/crawler/data/companies.csv` must not be used commercially. | V |
| 18 | Exact reusable files | **None.** Ideas: `lib/paid-entitlement.ts` — one server-side "paid access" predicate used by page bootstrap and AI execution, combining a manual grant row with Paddle/Stripe subscription state by environment (reuse for D-billing); the ATS inventory idea; weekly digests. | V |
| 19 | Integration effort / coupling | Not applicable for code; the data is off limits. | — |
| 20 | Recommendation | **Reference only.** Do not use its collected data or its stealth crawler. | — |
