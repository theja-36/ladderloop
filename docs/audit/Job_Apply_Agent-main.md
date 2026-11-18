# Audit: Job_Apply_Agent-main

Verdict: **Reject and quarantine.** No licence; real identifiers and a token pasted into a test file; personal resumes committed. Nothing was run. No values from the cited files are reproduced here.

| # | Field | Finding | Status |
|---|---|---|---|
| 1 | Path / origin | `Job_Apply_Agent-main/`, no Git metadata, no origin stated. | V |
| 2 | Verified purpose | FastAPI + Next.js app that scrapes jobs and **auto-applies** with tailored resumes and cover letters (`README.md`). | V |
| 3 | Stack | Python FastAPI + MongoDB (`pymongo`/motor), AWS Cognito, APScheduler, Playwright bots; Next.js 15 / React 19 / Tailwind frontend (10 TSX files). Anthropic `claude-3-haiku-20240307` and OpenAI in dependencies. | V |
| 4 | Main modules / paths | `backend/app/main.py` (routes `/login`, `/signup`, `/upload-resume`, `/generate-tailored-resume`, `/generate-cover-letter`, `/seek-jobs`, `/apply-now`, `/user/auto-apply`, `/platform-credentials`, `/preferences`, …); `backend/bots/{apply_engine,runner,seek_apply}.py` and `apply_handlers/{greenhouse,lever,workday,livehire,google_form}.py`; `backend/app/auth/{cognito,deps}.py`. | V |
| 5 | Real vs placeholder | About 2.6k lines. A real pipeline exists for Seek and some ATS handlers; test files are scratch scripts (`test_seek_agent.py`, `test_jwt_decode.py`). | P |
| 6 | Auth / authorization | Cognito sign-in. `decode_token` fetches the JWKS and decodes with `python-jose` (`app/auth/deps.py`). It prints the raw Authorization header and token prefix to stdout (`deps.py`), which would leak tokens into logs. User scoping uses `user_id` in Mongo queries. | V |
| 7 | Data model | Mongo collections incl. `platform_credentials`; no schema files. | P |
| 8 | External integrations | AWS Cognito, MongoDB, Seek, Greenhouse, Lever, Workday, LiveHire, Google Forms, OpenAI/Anthropic. | V |
| 9 | AI | `claude-3-haiku-20240307`; OpenAI for tailoring. | P |
| 10 | Resume | Upload PDF, GPT tailoring, cover letter generation, PDF/DOCX output. No editor. | P |
| 11 | Discovery / application | Scrapes Seek; automated applications through the bots. | V |
| 12 | Tracking | `/dashboard/history`, `/application-logs`. | P |
| 13 | Tests / build | 4 test files, scratch-quality. Not run. | N |
| 14 | Deployment | None (no Dockerfile); AWS and Mongo required. | V |
| 15 | Maintenance | Dated June–July 2025 artefacts inside `backend.zip`; no CI. | P |
| 16 | Security / privacy | (a) **Platform login emails and passwords** are stored encrypted with Fernet using one `ENCRYPTION_KEY` (`routes/credentials_api.py`, `utils/crypto.py`); (b) **`backend/test_jwt_decode.py` contains a Cognito user-pool ID, client ID and a real access token** (its expiry claim is in June 2025, so it is expired, but the identifiers remain; they should be rotated or the file deleted); (c) `backend/.env` is committed with a placeholder `ENCRYPTION_KEY`, and `backend.zip` contains a `.env`, credentials modules and two resumes; (d) `backend/Trissaan_Resume.pdf` and resume PDFs under `temp/` are personal data. | V |
| 17 | Licence | **None.** | V |
| 18 | Reusable files | None. Idea only: encrypting stored credentials, which `lol` must not do at all (it never stores job-board passwords). | — |
| 19 | Integration effort | Not applicable. | — |
| 20 | Recommendation | **Reject and quarantine.** | — |
