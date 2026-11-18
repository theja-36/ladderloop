# Audit: Eregion-Job-Finding-Agent-main

Verdict: **Reference only.** Its documented-ATS discovery design is the most careful of the Python repos, but the code is a large Python/SQLite local agent that doesn't fit a TypeScript monolith, and part of it (LinkedIn, JobSpy, form-filling agent) is excluded by policy. Static audit; nothing run. V = verified from cited file, P = partial, N = not run.

| # | Field | Finding | Status |
|---|---|---|---|
| 1 | Path / origin | `Eregion-Job-Finding-Agent-main/`, no Git metadata. README links `ethany14.github.io/Eregion-Job-Finding-Agent`. | V |
| 2 | Verified purpose | A local job-search agent: search ATS boards and LinkedIn, read each posting, score fit against a resume with gaps listed, tailor resume and cover letter, fill application forms **up to the review page**, practise interviews (`README.md`). | V |
| 3 | Stack | Python (FastAPI, SQLAlchemy + Alembic, Pydantic, httpx, Playwright, pypdf), LangChain-OpenAI + Gemini clients, a web front end (`frontend/`, `frontend/site/`), SQLite (`alembic.ini:5` `sqlite:///./job_agent.db`). | V |
| 4 | Main modules / paths | `main.py`; `backend/eregion/api/main.py` (171 routes); `backend/eregion/runtime/career/` (`discovery.py` 553 lines, `board_directory.py`, `jobspy_source.py`, `linkedin_source.py`, `qualification.py`, `screening.py`, `search_policy.py`); `runtime/auto_apply/` (browser agent, autofill, decisions); `runtime/assistant/`. | V |
| 5 | Real vs placeholder | Very substantial: ~131k source lines, 529 non-test code files, 266 test files, 39 Alembic revisions. TODO/FIXME: 2. (The 859 "mock/stub" matches are mostly test doubles.) | V / P |
| 6 | Auth / authorization | Local single-user server. It rejects DNS-rebinding by allowing only localhost hosts (`api/main.py:42-47,166-169` `TrustedHostMiddleware`, extra hosts via `JOB_AGENT_ALLOWED_HOSTS`). No accounts. | V |
| 7 | Data model | About 87 `__tablename__` tables, including agent sessions/tasks/plans/artifacts, applications, application packs and events, analysis cache, alerts. | V |
| 8 | External integrations | **Greenhouse `boards-api.greenhouse.io/v1/boards/{company}/jobs`, Lever `api.lever.co/v0/postings/{company}?mode=json`, Ashby `api.ashbyhq.com/posting-api/job-board/{company}`** (`board_directory.py:111-113`, `discovery.py:391-409`); **Workday via the internal `/wday/cxs/` path** (`discovery.py:139-140,412`, not a documented API); LinkedIn (`linkedin_source.py`); JobSpy aggregator (`jobspy_source.py`); web search through DuckDuckGo/Bing HTML; OpenAI and Gemini; a curated `board_directory.json`. | V |
| 9 | AI providers | LangChain-OpenAI (configurable), Gemini; `o1` and a Gemini Flash model name appear. | P |
| 10 | Resume | Parses PDF (`pypdf`), generates a tailored resume and a PDF preview. Not a structured editor. | P |
| 11 | Discovery / application | Discovery via the ATS endpoints above; the apply agent fills forms in the user's Chrome and returns for review. Its system prompt says drafts "require user review" and forbids invented achievements (`auto_apply/prompt.py:18`). | V |
| 12 | Tracking | Applications, events, artifacts, alerts, interview queue. | P |
| 13 | Tests / build | 266 test files, CI `ci.yml`, `pages.yml`. **Not run.** | N |
| 14 | Deployment | Local app; no Docker files. Needs Python, Node, Chrome and an LLM key. | V |
| 15 | Maintenance | `README.zh-CN.md`, 39 Alembic revisions, CI; no dated changelog seen. | P |
| 16 | Security / privacy | Good: host allowlist; same-host requests are issued **serially** with an identifying `User-Agent: eregion/1.0 (public job research)` (`discovery.py:245,291`); Workday hosts are matched against a strict tenant regex (`board_directory.py:56`) as an SSRF guard. Concerns: LinkedIn and JobSpy sources scrape; the apply agent drives a logged-in browser; committed sample outputs (`output/pdf/…`, `resume.txt`, `job.txt`, `result.json`) not opened. | V / P |
| 17 | Licence | MIT, "Copyright (c) 2026 ethany14" (`LICENSE`). | V |
| 18 | Exact reusable files | **Ideas, not code:** the board-directory model (company + platform + validated host), host-validated fetching, serial same-host requests, identifying user agent. `runtime/career/{board_directory,discovery}.py` are 689 lines of Python and tied to its runtime. | P |
| 19 | Integration effort / coupling | High for code; low for the design. Reimplement the TypeScript equivalent next to JobSync's three adapters. | P |
| 20 | Recommendation | **Reference only.** Reimplement the documented-ATS fetch pattern; exclude LinkedIn, JobSpy and the form-filling agent. | — |
