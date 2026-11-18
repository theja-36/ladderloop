# Audit: JobNavigator-main

Verdict: **Reference only.** It has the broadest source catalogue and the best-documented source terms, but many sources scrape against platform terms, and the multi-account model is built around a "persona" PIN scheme rather than normal accounts. Static audit; nothing run.

| # | Field | Finding | Status |
|---|---|---|---|
| 1 | Path / origin | `JobNavigator-main/`, no Git metadata. README links `vesaias.github.io/JobNavigator-demo`. `CHANGELOG.md` top: `[Unreleased]`, with a "Upgrading from 2.x" section. | V |
| 2 | Verified purpose | Self-hosted, multi-account job-hunt automation: scrape career pages and aggregators, score jobs against resumes with an LLM, tailor resumes and cover letters, auto-fill applications from a persona, Telegram alerts, application tracking (`README.md`). | V |
| 3 | Stack | Python FastAPI + SQLAlchemy (PostgreSQL), APScheduler, Playwright, `python-jobspy`, Anthropic + OpenAI clients, React 18 + Vite front end, a Chrome extension, Docker Compose (backend, frontend, runner, runner-manager). | V |
| 4 | Main modules / paths | `backend/main.py` (126 routes); `scraper/{orchestrator,search_modes,targets}.py`; `scraper/sources/*` (apify, caribbeanjobs, company_pages, creative, eluta, freehire, himalayas, jobright, jobspy, levelsfyi, linkedin_extension, linkedin_personal, trulyremote); `scraper/ats/*` (amazon, ashby, generic, google, greenhouse, lever, meta, oracle_hcm, phenom, rippling, smartrecruiters, talentbrew, uber, workday); `analyzer/`, `accounts/auth.py`, `mcp_server.py`, `email_monitor/`, `notifier/`. | V |
| 5 | Real vs placeholder | Large and tested: 205 non-test source files, 338 test files; TODO 12, one NotImplemented. | V |
| 6 | Auth / authorization | Multiple "accounts", each with a PIN hashed with `hashlib.scrypt` (random 16-byte salt) and an "owner lock" (`backend/accounts/auth.py:55-56,141-152`); `csrf` and `rate limit` are referenced widely. This is not email/password sign-up. | V / P |
| 7 | Data model | 27 `__tablename__` tables (accounts, personas, resumes, jobs, applications, interviews, searches, `llm_call_log`, tracer links, …) plus raw `CREATE TABLE` SQL. | V |
| 8 | External integrations | LinkedIn (own session + extension), **Himalayas documented public API** (`sources/himalayas.py` docstring: the API terms ask to send applicants through `applicationLink`), **freehire.me open REST aggregator** (`sources/freehire.py`), Apify actors (paid), Levels.fyi (**Playwright DOM scraping because the site encrypts its API**, `sources/levelsfyi.py:1`), Jobright, CaribbeanJobs, TrulyRemote, JobSpy; ATS: Greenhouse `…/v1/boards/{slug}/jobs?content=true` (`ats/greenhouse.py:101`), Workday `POST …/wday/cxs/{company}/{site}/jobs` (`ats/workday.py:281`), and ten more; Gmail OAuth, Telegram, OpenRouter. | V |
| 9 | AI providers | Anthropic (current model names across several generations), OpenAI, OpenRouter. LLM calls are logged to `llm_call_log`. | V |
| 10 | Resume | Resume storage, templates (`resume_templates/`), LLM tailoring, DOCX/PDF in dependencies. No structured editor. | P |
| 11 | Discovery / application | Scheduled scraping of the sources above; browser-extension autofill from a persona. `LEGAL_DISCLAIMER.md` lists which features are sensitive (LinkedIn Personal scraping, extension import, Jobright, Apify, CaribbeanJobs, creative boards, Eluta). | V |
| 12 | Tracking | Applications, interviews, activity log, auto-reject rules, Gmail-based email monitoring. | V / P |
| 13 | Tests / build | 338 test files, CI `ci.yml`, `images.yml`. **Not run.** | N |
| 14 | Deployment | Docker Compose with four images; `Dockerfile.runner` installs Node and a CLI by piping a remote script to bash (`Dockerfile.runner:14,34`). | V |
| 15 | Maintenance | Active changelog with an upgrade guide; CI present. | P |
| 16 | Security / privacy | Playwright launched with stealth arguments (`scraper/_shared/browser.py:1,8,20,43`); LinkedIn personal-collection scraping and a "security challenge" detector that stops rather than solving it (`sources/linkedin_personal.py:257`); remote install scripts in a Dockerfile; Telegram and email integrations hold tokens. | V |
| 17 | Licence | MIT, "Copyright (c) 2026 JobNavigator Contributors" (`LICENSE`). | V |
| 18 | Exact reusable files | **Candidates, with a licence-compatible copy possible but not recommended now:** `scraper/ats/{greenhouse,lever,ashby}.py` (small, MIT) and `sources/himalayas.py`. **Ideas:** a per-source terms note in the docstring, "send applicants through the source's own apply link", a per-source health breakdown (`source_breakdown`). | P |
| 19 | Integration effort / coupling | The ATS handlers import `backend.analyzer`, `backend.models.db`, and shared scraper helpers, so each would need re-porting from Python anyway. | P |
| 20 | Recommendation | **Reference only.** Reimplement Himalayas-style "documented API, honour its terms" adapters after verifying each vendor's terms. | — |
