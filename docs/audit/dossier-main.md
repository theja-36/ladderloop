# Audit: dossier-main

Verdict: **Reference only (AGPL-3.0, quarantined).** Closest in spirit to `lol`'s truthful tailoring and tracking, and the best secondhand record of job-source terms. Ideas and *facts about third-party services* may inform us; code, schema text and prompts may not be copied.

| # | Field | Finding | Status |
|---|---|---|---|
| 1 | Path / origin | `dossier-main/`, no Git metadata. README: `github.com/AienTech/dossier`. Prisma migrations dated up to 2026-11-02. | V |
| 2 | Verified purpose | Self-hosted single-user job-search app: one profile, a base resume (12 themes), job search, per-application tailored resume and cover letter "that only use facts from your profile", gaps shown instead of invented, chat refinement, Gmail/Calendar, MCP connector, board/table tracker, export/import and backups. | V |
| 3 | Stack | Next.js 16, React 19, Prisma 7 (PostgreSQL or SQLite), OpenAI/Anthropic SDKs, Ollama/LM Studio, `unpdf`, `mammoth`, Electron desktop wrapper (`desktop/`), Docker (`Dockerfile`, `compose*.yml`, `captain-definition`). | V |
| 4 | Main modules / paths | `src/lib/{ai,agent,job-search,startups,scoring,auth,connector,application-*}`, `prisma/schema.prisma`, `src/app`, `desktop/src/main.ts`, `e2e/`. | V |
| 5 | Real vs placeholder | Mature: 515 non-test files, 305 test files, TODO 0, live-service tests (`jsearch.live.test.ts`, `sources.live.test.ts`). | V |
| 6 | Auth / authorization | **One password for one user**, with a login throttle that counts before the password check so bursts can't guess (`src/lib/auth/login-throttle.ts`). No multi-tenant ownership model. | V |
| 7 | Data model | Prisma models include Profile, Experience, Education, Skill/Fact, Document, **DocumentVersion**, **Application**, Job, Posting, PostingScore, AgentSearch, ChatMessage, EmailMessage, GoogleAccount, AiUsage, LoginThrottle. Migration `20261102091439_application_frozen_copy` adds `Application.frozen JSONB` (a snapshot of what was sent). | V |
| 8 | External integrations | **Adzuna** (19 countries), **JSearch** (OpenWeb Ninja / RapidAPI), **FreeHire**, **Bundesagentur für Arbeit** (unofficial), Hacker News "Who is hiring" via the Algolia API and YC job posts, Gmail/Calendar OAuth, OpenRouter, Mistral, Ollama. | V |
| 9 | AI providers | Anthropic, OpenAI, Mistral, Gemini, OpenRouter, Ollama and LM Studio. Model names change often; configurable by the user. | V |
| 10 | Resume | Base resume + 12 themes, PDF printed on the server, tailored resume and letter, refinement chat with undo and version history. | V |
| 11 | Discovery / application | Job search through the sources above; applying is by copy/paste or mail-app handoff with PDFs attached; Gmail send is optional. No browser automation of apply forms. | V / P |
| 12 | Tracking | Board and table, dashboard funnel, calendar, interviews, email replies next to each application. | V |
| 13 | Tests / build | 305 test files; CI `ci.yml`, `desktop.yml`, `image.yml`, `pages.yml`, `release.yml`. **Not run.** | N |
| 14 | Deployment | Docker (single image), SQLite or Postgres. Moderate. | V |
| 15 | Maintenance | Active (dated migrations, 5 workflows, wiki). | P |
| 16 | Security / privacy | `PRIVACY.md`, `SECURITY.md`. Local-model option keeps data on the machine. The **Bundesagentur source is explicitly opt-in because it is unofficial and the agency's terms forbid automated access** (`src/lib/job-search/sources.ts` note and `arbeitsagentur.ts` header), a stance worth copying (as a policy, not as code). | V |
| 17 | Licence | **AGPL-3.0-only** (`LICENSE`, `package.json`, README:157). | V |
| 18 | Exact reusable files | **None.** Facts about third-party services (not copyrightable) it records, to be **re-verified at the vendors**: Adzuna covers `at, au, be, br, ca, ch, de, es, fr, gb, in, it, mx, nl, nz, pl, sg, us, za` (so **not Ireland**), is free with a key (~250 calls/day), shares only the start of each posting, and requires an "Adzuna" attribution linked to its site (`SOURCE_INFO.ADZUNA`). Ideas: per-source `SOURCE_INFO` with countries, quota, attribution and key URL; "gaps, not inventions"; frozen copy of what was sent. | V |
| 19 | Integration effort / coupling | Not applicable. | — |
| 20 | Recommendation | **Reference only.** Re-implement a per-source registry (countries, quota, attribution, terms status) in `lol`. | — |
