# Audit: Auto_job_applier_linkedIn-main

Verdict: **Reject.** Status labels: V verified from the cited file, P partially verified, N not run.

| # | Field | Finding | Status |
|---|---|---|---|
| 1 | Path / origin | `Auto_job_applier_linkedIn-main/`, no Git metadata. `config/secrets.py` header names `github.com/GodsScion/Auto_job_applier_linkedIn`. `VERSION` 26.01.20.5.08. | V |
| 2 | Verified purpose | LinkedIn Easy Apply bot with an optional control-panel web UI and optional AI answers (README: "100+ jobs in under an hour"). | V |
| 3 | Stack | Python, Selenium + `undetected_chromedriver`, Flask control panel (`app.py`), LangChain/LangGraph AI layer (`modules/ai/`). | V |
| 4 | Main modules / paths | `runAiBot.py` (≈1,450+ lines, the bot loop), `app.py` (panel, 12 routes incl. `/api/run`, `/api/stop`, `/applied-jobs`), `config/*.py`, `modules/{open_chrome,clickers_and_finders,helpers,validator,updater}.py`. | V |
| 5 | Real vs placeholder | Working-looking code with 13 test files. No TODO markers. Not exercised against LinkedIn. | P / N |
| 6 | Auth / authorization | Panel binds to `127.0.0.1` only and says why (`app.py:18,544`). Single user; no accounts. | V |
| 7 | Data model | No database. Config in Python files plus `user_config.json` (`config/_overrides.py:23`); history kept as local files read by `get_applied_job_ids()`. | P |
| 8 | External integrations | LinkedIn (automation of the logged-in UI); OpenAI-compatible servers, Gemini, DeepSeek. | V |
| 9 | AI providers | `ai_provider` is `openai` (any OpenAI-compatible server incl. Ollama/LM Studio), `gemini` or `deepseek`; model names in code include `gpt-4o-mini`, `gpt-5-mini`, `gemini-2.5-flash`. AI is off by default (`use_AI = False`). | V |
| 10 | Resume | Uploads the user's existing resume file. No editing, parsing or export beyond skill extraction. | V |
| 11 | Discovery / application | LinkedIn search and Easy Apply automation. | V |
| 12 | Tracking | A history list of applied jobs. | P |
| 13 | Tests / build | 13 test files (`pytest.ini`, `requirements-dev.txt`). **Not run.** | N |
| 14 | Deployment | Local launchers (`start.sh/.bat/.command`). No server deployment. | V |
| 15 | Maintenance | Version string dated 2026-01-20; `NOTICE` records an August 2026 relicense. | P |
| 16 | Security / privacy | LinkedIn **username and password placed in a Python file** (`config/secrets.py:22-23`). Uses `undetected_chromedriver` to avoid bot detection (`modules/open_chrome.py:21`). No CAPTCHA handling found. Automating a personal LinkedIn account breaches LinkedIn's terms and risks the account (the README's own legal page, `docs/legal.md`, has disclaimers). | V |
| 17 | License / obligations | MIT (`LICENSE`, "2024-2026 Sai Vignesh Golla"). `NOTICE`: releases before the August 2026 relicense were **AGPL-3.0**, and "earlier commits remain under AGPL-3.0 in the Git history". An archive of unknown vintage could carry AGPL-era code; this one declares MIT and a source review. | V |
| 18 | Reusable files | None. | — |
| 19 | Integration effort / coupling | Not applicable: the product premise (automating a personal LinkedIn session, evading detection) is excluded by policy. | — |
| 20 | Recommendation | **Reject.** | — |
