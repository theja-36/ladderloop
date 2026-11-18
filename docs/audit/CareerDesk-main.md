# Audit: CareerDesk-main

Verdict: **Reference only.** Strong ideas for reviewable agent edits and an LLM evaluation harness; Chinese-market desktop app on a Python back end. Static audit; nothing run.

| # | Field | Finding | Status |
|---|---|---|---|
| 1 | Path / origin | `CareerDesk-main/`, no Git metadata, no origin stated. | V |
| 2 | Verified purpose | An open-source **local desktop** job-search workbench (Chinese primary, English in `en/`): application board, company and position research with cited sources, resume-vs-JD fit analysis, an assistant over the user's own records. README: "not a hosted service, not an auto-apply tool". | V |
| 3 | Stack | Python FastAPI back end (`backend/src/careerdesk`), React 19 + Vite + Tailwind 4 front end, SQLite, a desktop launcher (`desktop/`, `run.py`, `.command`/`.bat`), the third-party `agentmaker` agent library. | V |
| 4 | Main modules / paths | `careerdesk/{agentic,features,orchestration,services,platform,core}`; features include `resumes`, `research`, `reviews`, `grill` (interview practice); `ai-evals/{run.py,evaluator.py,cases/*.json}`; `frontend/src`. | V |
| 5 | Real vs placeholder | Substantial: 352 non-test code files, 180 test files; TODO 0. | V |
| 6 | Auth / authorization | Local single user (`careerdesk/auth.py` exists; no password hashing seen). 146 owner-scoping hits. Not examined further. | P |
| 7 | Data model | SQLite; about 37 `CREATE TABLE` statements. | P |
| 8 | External integrations | OpenAI, Anthropic, Gemini; Tavily and Brave Search APIs for research; Google APIs. | V |
| 9 | AI providers | OpenAI-compatible, Anthropic, Gemini; model strings configurable. | P |
| 10 | Resume | Resume parsing into records (`features/resumes/ai_tasks.py` `parse_resume`), JD-adapted resume summaries (`compose_validated_resume_adaptation`), `.docx` handling (`ai_tasks`, `tools/build_job_import_workbooks.mjs`). | P |
| 11 | Discovery / application | No job discovery or applying. Imports applications from spreadsheets. | V |
| 12 | Tracking | Application board, timeline, review records. **Notable pattern:** agent-proposed changes to applications are separate "operations" (delete, merge, update) that must be approved or rejected before they apply (routes `/application-delete-operations/{id}/approve|reject`, and merge/update equivalents). | V |
| 13 | Tests / build | 180 test files; CI `llm-eval.yml`, `unsigned-release.yml`. **Not run.** | N |
| 14 | Deployment | Single Dockerfile plus local desktop launchers. | V |
| 15 | Maintenance | CI present; no changelog seen. | P |
| 16 | Security / privacy | `DISCLAIMER.md` consolidates privacy, security and contribution terms. Not examined line by line. | P |
| 17 | Licence | MIT (`LICENSE`, and `backend/LICENSE`, "Copyright (c) 2026 xinhuang"); `third_party/python_license_overrides` (not reviewed). | V |
| 18 | Exact reusable files | **Ideas:** (1) `ai-evals/`: JSON cases for **grounding** (`must_contain` / `must_not_contain`), **adaptation** (17 cases pairing a JD with a resume), **extraction** (12 cases), run through a scripted LLM for determinism (`evaluator.py` imports `agentmaker.testing.ScriptedLLM`); (2) the approve/reject operation pattern. | V |
| 19 | Integration effort / coupling | The harness is tied to `agentmaker` and the Chinese-market cases; reimplement a small version with synthetic English cases. | P |
| 20 | Recommendation | **Reference only.** Use the *evaluation-case design* for our truthful-tailoring fixtures. | — |
