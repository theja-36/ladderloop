# Audit: AutoApply-master

Verdict: **Reject for incorporation; reference for the review-before-submit idea and TF-IDF knowledge-base ranking.**
Audit method: static only. Nothing was installed or run. Status labels: V = verified from the cited file, P = partially verified (manifest, grep or README), N = not run.

| # | Field | Finding | Status |
|---|---|---|---|
| 1 | Path / origin | `AutoApply-master/`, no Git metadata. README clone URL `github.com/AbhishekMandapmalvi/AutoApply`. `CHANGELOG.md` top entry 2.3.3, 2026-03-12. | V |
| 2 | Verified purpose | A local app that searches LinkedIn and Indeed, scores jobs, generates a resume PDF and cover letter with an LLM, and **submits applications** through Playwright (`bot/apply/{linkedin,indeed,greenhouse,lever,workday,ashby}.py`). | V |
| 3 | Stack | Python 3.11+, Flask + Flask-SocketIO (`app.py`, `routes/*`), Playwright, APScheduler, SQLite, optional Electron shell (`electron/`), LaTeX resume rendering (`core/latex_compiler.py`). | V |
| 4 | Main modules / paths | `run.py` → `app.py` (GUI) or `shell/main.py`; `bot/bot.py` loop (search → score → generate documents → apply); `bot/search/*`, `bot/apply/*`; `core/` (ai_engine, resume_assembler, jd_analyzer, knowledge_base, ats_scorer, portal_auth, scheduler); `db/database.py`. | V |
| 5 | Real vs placeholder | Substantial: ~5.9k lines in `core/`, 87 non-test source files, 0 TODO/FIXME markers by grep. Live behaviour against the real sites was not run. | P / N |
| 6 | Auth / authorization | No user accounts. The local web UI binds to `127.0.0.1` (`run.py:72,155,172`) and restricts Socket.IO CORS to localhost (`app.py:262`). No owner filtering, since it is single-user. | V |
| 7 | Data model | SQLite tables `applications`, `custom_templates`, `feed_events`, `kb_usage_log`, knowledge-base tables (`db/database.py` `SCHEMA_SQL`). Resume versions stored as files + rows. | V |
| 8 | External integrations | LinkedIn, Indeed (scraping and form automation); Greenhouse, Lever, Workday, Ashby application pages; Anthropic, OpenAI, Google, DeepSeek APIs. | V |
| 9 | AI providers | Anthropic (`claude-sonnet-4-20250514`), OpenAI (`gpt-4o`), Gemini (`gemini-2.0-flash`), DeepSeek (`deepseek-chat`). | V |
| 10 | Resume editing / parsing / export | Upload PDF/DOCX/TXT/MD into a categorised knowledge base (`core/document_parser.py`, `knowledge_base.py`); generate a tailored resume via LaTeX → PDF (`latex_compiler.py`, `resume_renderer.py`); resume versions table. No interactive editor. | P |
| 11 | Job discovery / application | Discovers on LinkedIn and Indeed with configured criteria; **applies automatically** on six platforms. | V |
| 12 | Tracking / workflow | Application history with status, analytics and CSV export (`routes/applications.py`, `routes/analytics.py`). | P |
| 13 | Tests / observed build | 54 test files. **Not run.** | N |
| 14 | Deployment complexity | Desktop-style local app (Python + Node + Chrome + LaTeX). No Docker or hosted deployment files. | V |
| 15 | Maintenance signals | CHANGELOG 2.3.3 (2026-03-12); CI `ci.yml`, `release.yml`. File times are identical (archive extraction), so they say nothing. | P |
| 16 | Security / privacy concerns | **Portal passwords are kept in the OS keyring, and fall back to the database when no keyring exists** (`core/portal_auth.py:88-104`). **Default `apply_mode` is `full_auto`** (`config/settings.py:147`): applications are submitted without review unless the user changes it. Browser launches with `--disable-blink-features=AutomationControlled` (`bot/browser.py:87`). It records CAPTCHA and skips (`bot/bot.py:292-299`) rather than solving. | V |
| 17 | License / obligations | MIT, "Copyright (c) 2026 Abhishek Mandapmalvi" (`LICENSE`). Keep the notice if code is copied. | V |
| 18 | Exact reusable files | None adopted. Ideas only: review gate (`bot/bot.py:167-183`, `_wait_for_review`), TF-IDF knowledge-entry ranking (`core/knowledge_base.py`). | P |
| 19 | Integration effort / coupling | High. The code is Flask/SQLite/Playwright, with applying and scraping as its core, which conflicts with `docs/integration-policy` rules (no unattended submission, no anti-bot evasion). | P |
| 20 | Recommendation | **Reject** for incorporation (policy conflict). Keep as a negative example: credential storage and an unattended default. | — |

Open questions: none that would change the verdict.
