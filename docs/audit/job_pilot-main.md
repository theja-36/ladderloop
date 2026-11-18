# Audit: job_pilot-main

Verdict: **Reject for incorporation (no licence). Reference only, with one useful finding: it uses the Adzuna job API, a candidate permitted source to verify.**

| # | Field | Finding | Status |
|---|---|---|---|
| 1 | Path / origin | `job_pilot-main/`, no Git metadata. The README says it is the code for a JavaScript Mastery YouTube tutorial. | V |
| 2 | Verified purpose | A tutorial "match-tracking" agent: find jobs, score them against a profile with GPT-4o, research the company; the README also claims LinkedIn / Wellfound / YC browsing and apply paths. | V |
| 3 | Stack | Next.js 16, React 19, TypeScript, Tailwind 4, shadcn, OpenAI SDK, `@react-pdf/renderer`, Stagehand + Browserbase, InsForge (a Supabase-like backend) and PostHog (`package.json`). | V |
| 4 | Main modules / paths | `app/api/agent/find/route.ts` (search → score), `lib/adzuna.ts` (44 lines), `agent/research.ts` (598 lines, Stagehand-driven company research), `actions/profile.ts`, `lib/{auth,insforge-*,browserbase}.ts`, SQL in `migrations/`. | V |
| 5 | Real vs placeholder | Small and partly tutorial scaffolding (6.4k source lines, 0 test files). The README cites `BROWSERBASE_REPORT.md` for the apply path; **that file is not in the archive**, so the apply path is unverified. | V / P |
| 6 | Auth / authorization | InsForge/Supabase-style auth; migrations enable row-level security with "own row" policies (`create-agent-runs.sql`: select/insert/update/delete `auth.uid() = user_id`). | V |
| 7 | Data model | Tables `profiles`, `agent_runs`, `jobs`, `agent_logs`, storage RLS (`migrations/2026060311453*.sql`). | V |
| 8 | External integrations | **Adzuna** (`https://api.adzuna.com/v1/api/jobs/{country}/search/1`, `app_id`/`app_key`, category fixed to `it-jobs`, 10 results, default country `us`), Browserbase, OpenAI, InsForge, PostHog. | V |
| 9 | AI | OpenAI (GPT-4o per README). | P |
| 10 | Resume | PDF generation with react-pdf; no editor. | P |
| 11 | Discovery / application | Discovery through Adzuna; browser research through Stagehand. Applying is unverified (missing report). | V / P |
| 12 | Tracking | A jobs table with scores. | P |
| 13 | Tests / build | 0 test files. Not run. | V / N |
| 14 | Deployment | Needs InsForge, Browserbase, OpenAI, Adzuna and PostHog credentials. | P |
| 15 | Maintenance | Migrations dated June 2026; tutorial snapshot. | P |
| 16 | Security / privacy | README says Browserbase "handles … CAPTCHA solving", which conflicts with policy. A root PDF with a random name (`szbrrwnrfksk.pdf`) was not opened. `posthog` analytics on user actions. Adzuna keys travel in the query string (as that API expects). | V / P |
| 17 | Licence | **None.** Tutorial code from a commercial education channel. | V |
| 18 | Reusable files | **None copied.** The Adzuna request shape is public API documentation and can be reimplemented independently. | — |
| 19 | Integration effort | Low for an Adzuna client written from the vendor's documentation. | P |
| 20 | Recommendation | **Reject** the code; **verify Adzuna** (current terms, countries, rate limits, attribution requirements) as a candidate licensed feed for the first job-source slice. | — |

Not verified: Adzuna's country list and commercial terms. Both must be read from Adzuna's current documentation before any coverage claim.
