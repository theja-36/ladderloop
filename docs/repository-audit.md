# Repository Audit (Phase 0)

Audit date: 2026-11-17. Companion files: `repository-inventory.md`, `reuse-matrix.md`, `license-review.md`, `security-risks.md`.

## Coverage statement (read this first)

**What was done for every repository (26 + `lol`):**
- Listed the top-level layout and read the manifests (`package.json`, `pyproject.toml`, `requirements*.txt`, Dockerfiles, compose files).
- Read the license files in full and the README openings (about 25–35 lines, past badges).
- Ran automated read-only greps for AI providers, browser automation, anti-detection flags, auth libraries, PDF/DOCX libraries, database engines, install-time lifecycle hooks, pipe-to-shell commands, committed secrets, and committed personal documents.
- Counted file types, LOC and test files with a read-only script.

**Deep-read (source files opened and traced):**
- `reactive-resume-main`: monorepo manifests, `packages/schema/src/resume/data.ts` (export surface), `packages/db/src/schema/{resume,applications,career,auth}.ts`, `packages/resume/src/proposals.ts` (header and types), `packages/api/src/context.ts` (procedure definitions), ownership filters in `packages/api/src/features/resume/{service,slugs,public-pdf}.ts`, `packages/api/src/features/resume/version-history.ts`, `packages/pdf/src/server.tsx`, the `packages/import/src` listing, `.env.example` (key names only) and `compose*.yml`.
- `jobsync-main`: `package.json`, the `prisma/schema.prisma` model list, the `src/actions` listing, `src/lib/scraper/greenhouse/index.ts` (lines 1–60), and endpoint construction in the `lever` and `ashby` adapters.
- `dossier-main`: the `application_frozen_copy` migration, the `src/lib` listing, and `src/lib/auth/login-throttle.ts` comments.
- `job-tracker-main 2`: table list in `apps/api/app/core/schema.sql`.
- Anti-detection and credential lines in five automation repos (cited below).

**Not done:**
- No repository was built, installed or executed. Every build/test status below is **not run**.
- Most source files in the large repositories (jobseek ~988k LOC, Reactive Resume ~350k, JobCtrl ~238k, wordcraft ~333k, CareerDesk/Eregion/JobNavigator ~130–150k each) were **not** read. Statements about them come from manifests, READMEs and pattern searches and are marked *partially verified*.
- Grep hit counts are signals, not proof. A hit for "openai" can be a config enum rather than a live integration.

**Status labels:** `verified` means confirmed by reading the cited file. `partially verified` means supported by manifests/greps/README but not traced. `not run` means no build or test was executed. `claimed` means the source is the README only.

---

## Update 2026-11-18: full 20-field audit completed

Every audited repository except the two shortlisted foundations now has its own 20-field, status-labelled file in [`audit/`](audit/). Reactive Resume and JobSync keep their longer write-ups in sections 1 and 2 below. The condensed rows further down were written first; where a per-repository file disagrees with a condensed row, **the per-repository file is newer and wins**.

Same method as above: static only, nothing installed or executed, no personal documents or cookie files opened, no secret values reproduced. Builds and tests are `N` (not run) everywhere.

| Verdict | Repositories (files in `audit/`) |
|---|---|
| Foundation / isolated module | Reactive Resume, JobSync (sections 1 and 2 of this file) |
| Reimplement the idea | [job-tracker-main 2](audit/job-tracker-main-2.md) |
| Reference only | [Eregion](audit/Eregion-Job-Finding-Agent-main.md), [JobNavigator](audit/JobNavigator-main.md), [CareerDesk](audit/CareerDesk-main.md), [JobCtrl](audit/JobCtrl-main.md) (AGPL), [dossier](audit/dossier-main.md) (AGPL), [jobfindsme](audit/jobfindsme-main.md), [JobTrail](audit/JobTrail-master.md), [jobseek](audit/jobseek-main.md), [OpenApply](audit/OpenApply-master.md), [seekter](audit/seekter-main.md), [rendercv](audit/rendercv-main.md), [wordcraft](audit/wordcraft-main.md), [Awesome-CV](audit/Awesome-CV-master.md), [Massive list](audit/Massive-Job-Internship-Sites-main.md), [awesome-ai-startups](audit/awesome-ai-startups-hiring-main.md) |
| Reject | [AutoApply](audit/AutoApply-master.md), [Auto_job_applier_linkedIn](audit/Auto_job_applier_linkedIn-main.md), [EasyApplyJobsBot](audit/EasyApplyJobsBot-main.md), [JobScout](audit/JobScout-main.md), [Job_Apply_Agent](audit/Job_Apply_Agent-main.md), [job_pilot](audit/job_pilot-main.md) (Adzuna to be verified), [job-tracker-main](audit/job-tracker-main.md), [jobtriage](audit/jobtriage-master.md) |

Vendor terms for the candidate job sources were checked against the vendors' own pages: [`audit/source-terms-verification.md`](audit/source-terms-verification.md). Headline: Adzuna needs a licence for a revenue-generating product, and the Greenhouse, Lever and Ashby pages describe public read APIs but grant no third-party redistribution licence.

Counts that disagree between a README and its own files are recorded as such rather than resolved (for example awesome-ai-startups: 240+ in the README text, 160+ in `_config.yml`, 277 table rows).

## Summary verdicts

| # | Repository | Verdict | One-line reason |
|---|---|---|---|
| 1 | reactive-resume-main | **Adopt as a foundation (conditional)** | MIT; already implements most of the Resume Studio, applications, versions, AI-proposal review and auth. Conditional on a build/test spike and on clearing the `@formepdf` license. |
| 2 | jobsync-main | **Reuse an isolated module** | MIT; Greenhouse/Lever/Ashby public-board adapters (~100–130 LOC each). Tracker ideas are reference only. |
| 3 | job-tracker-main 2 | **Reimplement an idea independently** | MIT; "one job, many listings" model and repost/dedupe review. Python API is a stack mismatch. |
| 4 | dossier-main | **Reference only (AGPL quarantine)** | Strong product ideas (frozen application copy, gaps not invented). AGPL-3.0 network clause; do not copy code. |
| 5 | JobCtrl-main | **Reference only (AGPL quarantine)** | Approval-first apply design and CAPTCHA → manual-action states. AGPL-3.0. |
| 6 | rendercv-main | **Reference only** (fallback renderer) | MIT; Typst/Python renderer. Second-language runtime not justified while RR's TS renderer exists. |
| 7 | jobseek-main | **Reference only** | MIT code; job data CC BY-NC; ~1M LOC with crawler stealth paths. Mine the ATS-adapter list for ideas only. |
| 8 | OpenApply-master | Reference only | MIT; Firebase/Vue; upstream service shut down. |
| 9 | seekter-main | Reference only | MIT; useful written principles (dedupe before apply, never guess answers, never touch CAPTCHA). |
| 10 | Eregion-Job-Finding-Agent-main | Reference only | MIT; Python agent with LinkedIn reading and form-fill to review page. |
| 11 | JobNavigator-main | Reference only | MIT; JobSpy/LinkedIn scraping with stealth flags. Good ATS-endpoint catalogue idea. |
| 12 | CareerDesk-main | Reference only | MIT; Chinese-market desktop tracker with evals (`ai-evals/`). |
| 13 | jobfindsme-main | Reference only | MIT; China job boards; useful "keep original, edit a copy" resume UX. |
| 14 | JobTrail-master | Reference only | MIT; Windows/Electron, China boards. |
| 15 | AutoApply-master | Reject for incorporation (reference for review-mode idea) | Auto-submits on LinkedIn/Indeed/Workday with anti-detection flag. |
| 16 | Auto_job_applier_linkedIn-main | **Reject** | LinkedIn automation using `undetected_chromedriver` and stored password. |
| 17 | EasyApplyJobsBot-main | **Reject** | CC BY-NC-SA (non-commercial); LinkedIn bot; anti-detection flag. |
| 18 | JobScout-main | **Reject + quarantine** | No license; committed LinkedIn cookie pickle; third-party resumes. |
| 19 | Job_Apply_Agent-main | **Reject + quarantine** | No license; committed resumes and an archived `.env`. |
| 20 | job_pilot-main | **Reject** | No license (tutorial repo); Browserbase CAPTCHA-solving path. |
| 21 | job-tracker-main | Reject | No LICENSE file; small MERN tutorial-grade app. |
| 22 | jobtriage-master | Reject | 2020-era Rails/Mongo/React 16; unmaintained signals. |
| 23 | wordcraft-main | Reference only | Rust word processor; DOCX fidelity reference. Wrong runtime. |
| 24 | Awesome-CV-master | Reference only | LPPL LaTeX template; typography inspiration only. |
| 25 | Massive-Job-Internship-Sites-main | Reference only | Apache-2.0 link list. Not integrations, and claims are unverified. |
| 26 | awesome-ai-startups-hiring-main | Reference only (do not copy data) | No license; AI-mined funding data with its own warning. |

---

## 1. reactive-resume-main (shortlisted: foundation candidate)

| Field | Finding | Status |
|---|---|---|
| Path / origin | `reactive-resume-main/`; `package.json` → `github.com/reactive-resume/reactive-resume`, version 6.1.1 | verified (claimed origin) |
| Verified purpose | Resume and cover-letter builder with checking, application tracking and an AI assistant (README; DB schema confirms applications, cover letters and career workspace) | verified |
| Stack | TypeScript; pnpm 12.18 workspaces + Turborepo; Node 26.x; React 19.3; TanStack Router/Query/Form; oRPC; Hono server; Drizzle ORM 1.0.0-rc.4 + PostgreSQL; Redis (ioredis); S3-compatible storage (SeaweedFS in compose); better-auth 1.7.23; Vercel AI SDK v7; Lingui i18n; Expo mobile app; Cloudflare Workers build target; `vite-plus`; TypeScript ^7 | verified (manifests) |
| Main modules | `apps/web` (editor UI), `apps/server` (Hono + oRPC + MCP), `apps/mobile` (Expo). Packages: `schema` (Zod data model), `resume` (patching, proposals, word diff, stylesheet, ATS checks), `pdf` (Forme-based renderer + templates), `docx`, `odt`, `import`, `api` (feature routers), `auth`, `db`, `ai`, `email`, `mcp`, `ui`, `fonts`, `utils`, `env` | verified (listing) |
| Real vs placeholder | No placeholders seen in the files read. Feature directories have co-located tests (633 test files). | partially verified |
| Auth / authz | better-auth with email, OAuth (Google/GitHub/LinkedIn/Apple/custom OIDC), 2FA, passkeys, API keys and an OAuth provider (`packages/db/src/schema/auth.ts`: `user`, `session`, `account`, `twoFactor`, `passkey`, `apikey`, `oauth*`). `protectedProcedure` is defined at `packages/api/src/context.ts:156`. Resume queries filter by `schema.resume.userId` (e.g. `features/resume/service.ts:128,139,180,326,668`; `slugs.ts:73`). `access-policy.ts` and `sharing-scopes.test.ts` exist. | verified (sampled); cross-user denial tests **not run** |
| Data model | `resume` (unique `slug+userId`, `applicationId` FK) and `resumeVersion` (indexed `resumeId, createdAt`; kinds in `version-history.ts`, where "named, sent, created, imported and before-restore versions stay until deleted" and `auto`, `ai`, `restored` expire). `application` has `resumeId`, `coverLetterId`, **`sentResumeVersionId`** and a sent cover-letter version (`applications.ts:75–85`). `applicationPipeline`/`applicationLane` hold user-defined lanes with `ApplicationStatus` categories. `coverLetter` + `coverLetterVersion`. `career*` tables: profile, fact, story, artifact, schedule, job queue, notification, **opportunity** (`url, role, company, location, discoverySource, firstSeenAt, lastSeenAt, dismissedAt, trackedApplicationId`), workspace, transcript, answer. Also `aiUsage`, `aiProvider`, `agentThread/Message/Action`. | verified |
| External integrations | SMTP, S3 / Vercel Blob, Redis, OAuth providers, Google Cloud API key (purpose not traced), Crowdin (translations), MCP server, Cloudflare | partially verified (.env key names) |
| AI | Vercel AI SDK with providers: Anthropic, OpenAI, Google, Groq, Mistral, DeepSeek, xAI, Cohere, Cerebras, Fireworks, Together, Perplexity, OpenAI-compatible. User-supplied providers (`aiProvider` table). `FLAG_ALLOW_UNSAFE_AI_BASE_URL` suggests SSRF guarding of custom base URLs. | partially verified |
| Resume editing / parsing / export | Canonical Zod schema `resumeDataSchema` (`packages/schema/src/resume/data.ts:836`, 895 lines) with sections: basics, summary, experience (with roles), education, projects, skills, certifications, awards, languages, interests, profiles, publications, references, volunteer, custom sections. Separate layout, typography and design. PDF is rendered server-side by `@formepdf/core` 0.31.0 with font subsetting via harfbuzz (`packages/pdf/src/server.tsx`), so **no headless Chrome**. DOCX (`docx` lib) and ODT exporters. Import from PDF (geometry/lines), DOCX text, plain text, LinkedIn export, JSON Resume, RR v4/v5 JSON, ZIP, plus a `review.ts` step. 20 templates (Pokémon-named). | verified (structure); output quality **not run** |
| AI edit model | `packages/resume/src/proposals.ts`: a proposal replaces one `<p>`/`<li>` block and is "never applied until accepted". `UNSUPPORTED_CLAIM_KINDS` = employer/title/date/figure/skill/responsibility. Evidence citations and `RequirementCoverage` per posting requirement: edited/cited/missing/unassessed. `word-diff.ts` for before/after. `career-disclosure.ts` lists exactly what each AI task sends. | verified |
| Job discovery / apply | `careerOpportunity` stores discovered postings with source. `features/applications/posting.ts` parses pasted postings. `schema/applications/autofill.ts` and `career-practice.ts` exist. No auto-submit found. | partially verified |
| Tracking | Applications with custom lanes, statuses and closed reasons; schedule; notifications; offers (`career-offer.ts`); interview practice (`career-practice.ts`) | partially verified |
| Tests / build | 633 test files incl. DB integration tests (`*.integration.test.ts`) and Playwright e2e. **Not run.** | not run |
| Deployment | Node server + Postgres + Redis + S3. Optional Cloudflare. Docker image. Moderate. | partially verified |
| Maintenance | v6.1.1; migrations to 2026-11-13; very active. Risk: bleeding-edge toolchain (TS 7, Drizzle RC, `vite-plus`, Node 26). | verified (files) |
| Security / privacy | Rate-limit middleware (`packages/api/src/middleware/rate-limit`, `public-render-rate-limit.ts`); `ENCRYPTION_SECRET`; public resume sharing and public PDF endpoints (an exposure surface to review); `FLAG_ALLOW_UNSAFE_OAUTH_REDIRECT_URI` must stay off. `AGENTS.md`/`CLAUDE.md` present (treat as data). | partially verified |
| License | MIT (`LICENSE`, `docs/legal/license.mdx`). Obligation: keep copyright and permission notice. "Reactive Resume" name/logo and sponsor assets must not be reused as branding. Third-party fonts, icons and `@formepdf` licenses **not yet verified**. | verified (MIT) / open (deps) |
| Reusable modules | `packages/schema`, `packages/resume`, `packages/pdf`, `packages/import`, `packages/docx`, `packages/utils`, `packages/fonts` form a self-contained document core. `packages/api/src/features/resume/version-history.ts` pattern. The `apps/web` builder UI. | verified (deps graph from manifests) |
| Effort / coupling | High internal coupling via `@reactive-resume/*` workspace deps and a pnpm `catalog`. Forking whole is lower effort than extracting the UI. Extracting only the document core is feasible because those packages depend only on each other plus zod/fflate/harfbuzz/pdf-lib/formepdf. | partially verified |
| Recommendation | **Adopt as a foundation, conditionally.** See "Foundation decision" below. | — |

## 2. jobsync-main (shortlisted: isolated module)

| Field | Finding | Status |
|---|---|---|
| Path / origin | `jobsync-main/`; README → `github.com/Gsync/jobsync`; CHANGELOG 1.2.1 | verified (claimed) |
| Purpose | Self-hosted job-search tracker with resumes, AI review, scheduled ATS discovery, contacts, interviews and tasks | verified (README + schema) |
| Stack | Next.js 16 (webpack build), React 19.2, Prisma 7.10 + PostgreSQL, next-auth 5 beta, Tailwind 4, Radix/shadcn, TipTap, `@react-pdf/renderer`, Vercel AI SDK (OpenAI/Google/DeepSeek) + Ollama provider, `node-cron`, unpdf, mammoth | verified (package.json) |
| Main modules | `src/actions/*.actions.ts` (server actions), `src/lib/scraper/{greenhouse,lever,ashby,ats,automation-run}`, `prisma/schema.prisma` | verified (listing) |
| Auth | next-auth (`src/auth.ts`, `src/auth.config.ts`). 307 action lines match `userId:`/`createdBy:` ownership patterns. | partially verified |
| Data model | Prisma: User, Profile, Resume, ResumeSection, WorkExperience, Education, Job, JobStatus, JobStage(+Interviewer, PrepQuestion), Company, Contact, Task, Activity, Automation, AutomationRun, AiCall, Question, ChatConversation, McpAccessToken, … **No resume versioning model** (grep for "version" in schema: none). Resume is relational sections, not one document schema. | verified |
| Integrations | Greenhouse `…/{token}/jobs?content=true` (`greenhouse/index.ts:44–48`, AbortController timeout, `p-limit`); Lever and Ashby public posting endpoints (`lever/index.ts:33–37`, `ashby/index.ts:21–22`); curated `companies.json` per ATS | verified |
| AI | Ollama, OpenAI, Google, DeepSeek via AI SDK; `AiCall` usage log; `evals/` folder | partially verified |
| Resume | Section-based editor; react-pdf export; PDF/DOCX import "with AI" | claimed / partially verified |
| Tests / build | 363 test files (Vitest unit/component/integration, Playwright). **Not run.** | not run |
| Deployment | Docker, Postgres; `deploy.sh` README suggests `curl … | sudo bash` (do not follow) | verified (README line 93) |
| License | MIT | verified |
| Reusable | `src/lib/scraper/{greenhouse,lever,ashby}/` + `html.ts` + `types.ts` (small, mostly framework-free fetch + map). **Do not reuse `companies.json` lists without reviewing provenance.** | verified |
| Recommendation | **Reuse an isolated module** (ATS adapters, with attribution) or reimplement (trivial size). Reference only for tracker UX. | — |

## 3. job-tracker-main 2

- **Purpose (verified, README + schema):** self-hosted "one lasting record per job" tracker. A browser extension captures LinkedIn listings and Gmail job emails, and fills reviewed Easy Apply answers while submission stays manual.
- **Stack:** FastAPI (Python, uv), React 19 web, browser extension, SQLite with optional Turso sync. **Data model (verified):** `apps/api/app/core/schema.sql` tables `jobs`, `listings`, `events`, `documents`, `blocked_companies`, `search_log`. This shows job vs. listing separation and an event timeline.
- **Tests:** 159 files, not run.
- **Risk:** the LinkedIn/Gmail DOM integrations are "unofficial" per its own README and subject to platform terms.
- **License:** MIT.
- **Reusable:** the *idea* of job ↔ listings separation and human-confirmed repost merging. Code is Python and won't drop into a TS monolith.
- **Recommendation:** **Reimplement the idea independently.**

## 4. dossier-main (AGPL quarantine)

- **Purpose (verified, README):** single-user self-hosted job-search app: profile → base resume (12 themes, server PDF) → job search (JSearch, Adzuna, FreeHire) → tailored resume/letter "that only use facts from your profile", gaps shown, chat refinement, Gmail/Calendar, MCP connector, board/table tracking, export/import, backups.
- **Stack:** Next.js 16, Prisma 7 (Postgres or SQLite), OpenAI/Anthropic SDKs, Ollama/LM Studio, Electron desktop. Single password with login throttling (`src/lib/auth/login-throttle.ts`).
- **Verified detail:** migration `20261102091439_application_frozen_copy` adds `Application.frozen JSONB`, a frozen snapshot of what was sent.
- **Tests:** 305 files, not run.
- **License:** **AGPL-3.0-only**. Running modified code as a network service requires offering source to users.
- **Recommendation:** **Reference only.** Read for product ideas. Do not copy code, schemas or prompts into `lol`.

## 5. JobCtrl-main (AGPL quarantine)

- **Purpose (verified, README):** local job-search automation where "You approve every application". Discover, enrich, score, tailor resume/PDF, prepare application for review.
- **Stack:** pnpm monorepo (TS 6, React 19, Vite 7), Python automation worker (Playwright, httpx, `openai-codex`), Go components, SQLite. Install via `curl … | sh` (README:32).
- **Verified detail:** CAPTCHA results in a manual-action state, not a bypass (`workers/automation/src/jobctrl/features/applications/inspection.py:23` statuses `captcha`, `login_required`, `email_only`; `contacts/source_policy.py:242`).
- **License:** AGPL-3.0-only (NOTICE).
- **Recommendation:** **Reference only** for approval-gated application design.

## 6. rendercv-main

- **Purpose (verified):** YAML → PDF CV via Typst (Python + Jinja2 + pydantic + `typst` bindings). 44 `.typ` templates, 58 test files, `schema.json` (JSON Schema of the CV format).
- **License:** MIT.
- **Note:** `.claude/settings.json` declares a PostToolUse hook (`just check`). It only triggers if an agent session is opened *inside* that folder. Not a risk to this workspace, but noted.
- **Recommendation:** **Reference only / fallback renderer** if Forme fails validation. Adds a Python runtime, so not justified by default.

## 7. jobseek-main

- **Purpose (verified, README):** hosted SaaS (jseek.co) aggregating employer career pages and ATS feeds. Watchlists, weekly email alerts, tracker, paid "Narrowed" AI filter, REST API, MCP server.
- **Stack:** Next.js 16 + Drizzle + better-auth + Stripe + Supabase (`apps/web`); Python/Go crawler with Playwright and a `stealth` launch option (`apps/crawler/src/shared/browser.py:218,507,882`); Doppler secrets; 47 CI workflows; ~988k LOC; 2013 test files.
- **License:** code MIT. **Job data collection CC BY-NC 4.0** (`LICENSE-JOB-DATA`): `apps/crawler/data/companies.csv` and similar must **not** be used commercially.
- **Secrets scan:** `apps/crawler/tests/test_workspace_trace.py` contains AWS/GitHub/private-key-shaped strings. By location (redaction tests) they are almost certainly fixtures. Not printed, not verified.
- **Recommendation:** **Reference only** (architecture of a comparable commercial SaaS; per-ATS adapter breadth). Do not reuse data or stealth crawler paths.

## 8–14. Reference-only projects (partially verified)

| Repo | Verified purpose | Stack | Notable evidence | License | Recommendation |
|---|---|---|---|---|---|
| OpenApply-master | Self-hostable tracker, AI resume review/cover letters, link/CSV import; **hosted service shut down** (README) | Vue 3 SPA, Astro site, Firebase Auth/Firestore/Storage, Cloud Functions (pdf-parse, Stripe), browser extension (Puppeteer refs) | `firestore.rules` present (ownership via rules, not read) | MIT | Reference only |
| seekter-main | Claude Code agent prompts + Node scripts for daily search and Chrome form-fill | Markdown commands + `.mjs` scripts | README: "never fills LinkedIn Easy Apply", "never touch a CAPTCHA", "never guess an answer". `.claude/settings.json` allows `curl -sS:*`. | MIT | Reference only (principles) |
| Eregion-Job-Finding-Agent-main | Local agent: search company boards + LinkedIn, rank, tailor, fill forms up to review page, interview practice | FastAPI, SQLAlchemy + Alembic, SQLite, LangChain-OpenAI, Gemini, Playwright | 266 test files; committed `output/pdf/tailored_resume_style_preview.pdf`, `resume.txt`, `job.txt`, `result.json` (content not opened) | MIT | Reference only |
| JobNavigator-main | Self-hosted multi-account scraping + LLM scoring + tailoring + autofill extension + Telegram | FastAPI, SQLAlchemy, React 18, Playwright, `python-jobspy`, Apify, Jinja2 | Stealth constants `backend/scraper/_shared/browser.py:1,8` (`--disable-blink-features=AutomationControlled`); LinkedIn personal-collections scraping; Dockerfile.runner pipes remote install scripts to bash (lines 14, 34) | MIT | Reference only |
| CareerDesk-main | Local desktop job-search workbench (Chinese UX): kanban, company research with citations, resume-JD fit, agent chat | FastAPI backend, React 19 + Vite frontend, SQLite | `ai-evals/` folder; `third_party/python_license_overrides` | MIT | Reference only |
| jobfindsme-main | Desktop workspace for BOSS Zhipin/Liepin/Zhaopin/51job; keep original resume, edit copy, AI suggestions vs JD | Python (FastAPI) + Electron/React/TipTap, SQLite, numbered SQL migrations (0001–0045) | Migrations `0041_application_records`, `0044_original_resume`, `0045_application_attempts` | MIT | Reference only |
| JobTrail-master | Windows desktop tracker; China job boards via QR sign-in; LangChain agent; MCP | Electron 43, Vue 3, better-sqlite3, Playwright, Rust native (Velopack) | `postinstall: electron-builder install-app-deps` | MIT | Reference only |

## 15–22. Reject

| Repo | Purpose | Key evidence | License | Verdict |
|---|---|---|---|---|
| AutoApply-master | Searches LinkedIn/Indeed, scores, generates docs, **auto-submits** (LinkedIn Easy Apply, Indeed, Greenhouse, Lever, Workday, Ashby) | Flask + Socket.IO + Playwright; `bot/browser.py:87` `--disable-blink-features=AutomationControlled`; CAPTCHA → reported and skipped (`bot/bot.py:292–299`). Has an optional "review mode". | MIT | Reject incorporation. Reference for TF-IDF knowledge-base and review mode only. |
| Auto_job_applier_linkedIn-main | LinkedIn mass-apply bot ("100+ jobs in under an hour") | `modules/open_chrome.py:21` imports `undetected_chromedriver`; `config/secrets.py:23` password field (placeholder value) | MIT (AGPL before Aug 2026 per NOTICE) | **Reject** |
| EasyApplyJobsBot-main | LinkedIn Easy Apply bot; upsell to commercial product | `utils.py:25` anti-automation flag; `config.py:7–8` email/password fields (placeholders) | **CC BY-NC-SA 4.0** | **Reject** |
| JobScout-main | Personal LinkedIn scraper + GPT tailoring + Notion sync | `cookies/linkedin_cookies.pkl` (**session cookie, not opened**); `selenium-stealth`; committed logs; 100+ resumes/cover letters of an identifiable person | **None** | **Reject + quarantine** |
| Job_Apply_Agent-main | FastAPI + Next.js auto-apply with Cognito/Mongo | `backend/.env` (only `ENCRYPTION_KEY`, placeholder value); `backend.zip` contains a `.env`, `credentials*.py` and two resume PDFs under `temp/`; `backend/*_Resume.pdf` committed | **None** | **Reject + quarantine** |
| job_pilot-main | Tutorial: GPT-4o + Browserbase/Stagehand apply agent (LinkedIn/Wellfound/YC) | README states Browserbase handles "CAPTCHA solving"; InsForge BaaS; PostHog; committed random-named PDF at repo root | **None** | **Reject** |
| job-tracker-main | MERN tutorial tracker (JWT auth, stats) | Express + Mongoose + React 18 | No LICENSE file (ISC in package.json only) | Reject |
| jobtriage-master | Rails + React 16 + Mongo kanban tracker (beta, 2020) | `postinstall` builds and deploys the client (`package.json:14`) | MIT | Reject (age, stack) |

## 23–26. Non-application references

| Repo | Purpose | License | Verdict |
|---|---|---|---|
| wordcraft-main | Pure-Rust word processor reading/writing .docx; egui + WASM | MIT OR Apache-2.0; ArtCraft brand assets excluded (`NOTICE`) | Reference only (DOCX fidelity tests could inform the DOCX milestone) |
| Awesome-CV-master | LaTeX résumé/CV/cover-letter class | LPPL 1.3c | Reference only (typographic inspiration; no LaTeX pipeline) |
| Massive-Job-Internship-Sites-main | Markdown list of 100s of job/visa-sponsorship sites; header advertises "Contact For Renting" via Telegram/Discord/Signal | Apache-2.0 | Reference only. **Listing a site is not permission to integrate it**, and its visa/sponsorship claims are unverified. |
| awesome-ai-startups-hiring-main | List of ~240 AI startups with funding; README warns data is "mined using AI, not independently re-verified" | **None** | Reference only; do not import the data |

---

## `lol` assessment

`lol/` contained **zero files** before this audit. There was no existing work to preserve or conflict with. The only files now present are the Phase 0 documents in `lol/docs/` written by this audit. It has no Git repository. I recommend `git init` before Phase 1, pending your approval.

## Foundation decision (proposed, needs your approval at the Phase 0 gate)

The evidence points to three realistic options:

**Option A: fork Reactive Resume into `lol` (recommended, conditional).**
- **For:** it already implements, in MIT code, a large share of modules A–E and parts of F/G: canonical Zod resume schema, structured editor, live preview, server PDF without headless Chrome, DOCX/ODT export, import with review, permanent "sent" versions linked from applications, cover-letter versions, AI proposals with unsupported-claim flags and per-edit acceptance, AI disclosure lists, posting parsing, opportunities with source and first/last-seen, custom pipelines, offers/practice, better-auth with 2FA/passkeys, rate limiting, S3 storage, i18n.
- **Against:** about 350k LOC to own; a fast-moving upstream (merging later will get harder as we diverge); bleeding-edge toolchain (TS 7, Drizzle RC, `vite-plus`, Node 26); surfaces we may not want at MVP (mobile app, Cloudflare target, public resume sharing/custom domains, OAuth-provider/MCP server). It also has **no multi-country model** (only `workAuthorization`/sponsorship in `application-profile.ts`) and no billing.
- **Conditions before committing:** (1) a build/test spike in an isolated copy passes typecheck, unit and DB-integration tests, and a PDF export smoke test; (2) the `@formepdf/core`/`@formepdf/react` license and the bundled font/icon licenses are confirmed compatible; (3) we accept stripping or feature-flagging mobile, Cloudflare and public-sharing surfaces.

**Option B: new modular monolith, vendoring RR's document core.** A new TypeScript app (same Postgres/Drizzle/better-auth family) imports RR's `schema`, `resume`, `pdf`, `import`, `docx`, `utils`, `fonts` packages as vendored MIT modules. We write our own auth wiring, API, editor UI, jobs and tracker.
- Cleaner ownership.
- Rebuilding the editor UI and its autosave/undo/preview is the largest and riskiest part of the product, so this is likely several months more work than A.

**Option C: fully greenfield.** Rejected. It discards the most valuable verified MIT asset without a compensating benefit.

**Rejected stack directions:** Python-first back ends (Eregion, JobNavigator, CareerDesk, job-tracker 2) would split the product across two runtimes. Firebase (OpenApply) means vendor lock-in and rules-only authorization. Desktop/Electron-first (JobTrail, jobfindsme, Dossier desktop) doesn't fit a multi-tenant SaaS.

## Proposed verification spike (first action after gate approval)

All steps run on a **copy** of `reactive-resume-main` under the scratch area, never against the original folder and never with production credentials:

1. Run `pnpm install --frozen-lockfile --ignore-scripts`, then allow only the specific build scripts needed. This downloads packages from the public npm registry, which needs your approval.
2. Run `pnpm typecheck` and `pnpm test` against throwaway Postgres/Redis containers via Docker (already installed).
3. Smoke test: create a user, create a resume, edit, reload, and export PDF and DOCX, recording timings and errors.
4. Check licenses with `pnpm licenses list` and read the `@formepdf` package metadata.
5. Record results verbatim in `docs/progress.md`. If any step fails, fall back to Option B with the failure documented.

Rough effort for the spike: 0.5–1.5 days. Confidence: medium. Network speed, Node 26 / TS 7 compatibility, and test DB setup are the main unknowns.
