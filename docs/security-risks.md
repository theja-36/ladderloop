# Security & Privacy Risks Found in the Source Repositories (Phase 0)

Scope: risks in the **audited third-party folders** and what they imply for `lol`. The product threat model comes in Phase 1 (`threat-model.md`).

**Handling rules followed during this audit:**
- No secret values were printed or copied: scans reported file, line and pattern type only.
- Personal documents and cookie files were **not opened**.
- Nothing was uploaded anywhere and no repository code was executed.

## Critical: sensitive material committed in source folders

| Folder | What | Evidence | Risk | Action taken / recommended |
|---|---|---|---|---|
| JobScout-main | **LinkedIn session cookie store** | `cookies/linkedin_cookies.pkl` (not opened) | A live session cookie can take over a third party's LinkedIn account. Python `pickle` files also execute code when loaded. | Never load or unpickle it. Exclude the folder from any tooling. Recommend you delete the file or the folder. |
| JobScout-main | Resumes and cover letters of an identifiable private individual (≈120 PDFs, ≈117 DOCX) | `templates/`, `output/resumes/*/`, `resume/OutputResumes/*/` | Third-party personal data | Never import into `lol`, its fixtures or AI prompts |
| JobScout-main | Committed run logs | `linkedin_scraper.log`, `linkedin_search.log`, `logs/`, `output.txt` (not opened) | May contain personal data or session details | Same as above |
| Job_Apply_Agent-main | Resume PDFs of an identifiable person | `backend/*_Resume.pdf`; inside `backend.zip`: `backend/temp/*_base_resume.pdf` and `backend/temp/<email-like-dir>/data_analyst_resume.pdf` | Third-party personal data | Same |
| Job_Apply_Agent-main | Archived env file + credentials modules | `backend.zip` contains `backend/.env`, `backend/app/services/credentials.py`, `backend/app/routes/credentials_api.py` (not extracted) | Possible real secrets inside the zip (the unzipped `backend/.env` holds only a placeholder `ENCRYPTION_KEY`) | Do not extract. If the owner is known, they should rotate any keys. |
| job_pilot-main | Random-named PDF at repo root | `szbrrwnrfksk.pdf` (not opened) | Possibly personal data | Do not open or import |
| Eregion-Job-Finding-Agent-main | Committed sample outputs | `output/pdf/tailored_resume_style_preview.pdf`, `resume.txt`, `job.txt`, `result.json` (not opened) | Possibly personal data or synthetic samples | Treat as untrusted, do not import |

## Secret-pattern scan results

- A strict regex scan for OpenAI/Anthropic/AWS/GitHub/Slack/Google/Stripe/Groq keys and private-key headers found matches **only** in `jobseek-main/apps/crawler/tests/test_workspace_trace.py` (lines 219, 276, 279, 315, 365) and `jobseek-main/scripts/codex-error-review-bundle.py:77`. By file location and context (redaction tests and a redaction script) these are very likely **test fixtures or regex patterns, not live credentials**. Values were not printed. Status: partially verified.
- A broader loose scan produced many false positives (e.g. `task-…` matching `sk-…`). These were discarded.
- Only one real `.env` file exists: `Job_Apply_Agent-main/backend/.env`, with a single placeholder `ENCRYPTION_KEY`.
- `jobseek-main/apps/crawler/go/ordinary-worker/trust/certifi-2026.2.25.pem` is a public CA bundle, not a secret.

## Install-time and auto-run hooks (relevant if anything is ever installed)

| Folder | Hook | What it would do |
|---|---|---|
| jobtriage-master | `package.json:14` `postinstall: yarn run build && yarn run deploy` | **Runs a deploy on install.** Never install. |
| JobTrail-master | `postinstall: electron-builder install-app-deps` | Native rebuilds |
| job-tracker-main 2 | `prepare: uv run … pre-commit install || true` | Installs Git hooks |
| jobseek-main/packages/mcp-server | `prepare: tsc` | Compile |
| reactive-resume-main | `lefthook.yml` (Git hooks); `apps/mobile` has an `install` key (Expo config, not a lifecycle script) | Git hooks only if lefthook is installed. **Use `--ignore-scripts` in the spike.** |
| AutoApply-master | `setup_env.py`, `.pre-commit-config.yaml` | Env bootstrap |
| rendercv-main | `.claude/settings.json` PostToolUse hook runs `just check` | Fires only for an agent session opened inside that folder |
| seekter-main | `.claude/settings.json` allows `curl -sS:*` and `node scripts/*.mjs` | Same scope note |
| AutoApply-master | `.claude/settings.local.json` allows `Bash(python:*)` | Same scope note |
| No `.vscode/tasks.json` with `runOn: folderOpen` | — | — |

**Pipe-to-shell installers referenced** (do not run): `JobCtrl-main/README.md:32` (`jobctrl.dev/install.sh | sh`), `jobsync-main/README.md:93` (`… deploy.sh | sudo bash`), `JobNavigator-main/Dockerfile.runner:14,34`, `rendercv-main/.devcontainer/Dockerfile:3`, `job-tracker-main 2/apps/api/README.md:320`.

**Agent-instruction files** (`AGENTS.md`, `CLAUDE.md`, `.claude/`, `.codex/agents/*.toml`) exist in 13 folders. They are treated as **untrusted data**, not instructions, and were not followed.

## Automation and terms-of-service risks (policy rejects)

| Folder | Behaviour | Evidence |
|---|---|---|
| Auto_job_applier_linkedIn-main | LinkedIn automation through an anti-detection driver; stores LinkedIn password in config | `modules/open_chrome.py:21` (`undetected_chromedriver`), `config/secrets.py:23` |
| EasyApplyJobsBot-main | LinkedIn Easy Apply automation; disables automation-control flag; password in config | `utils.py:25`, `config.py:7–8` |
| AutoApply-master | Auto-submission on LinkedIn/Indeed/ATSs; disables automation-control flag | `bot/browser.py:87` |
| JobNavigator-main | Playwright "stealth settings"; LinkedIn personal-collection scraping | `backend/scraper/_shared/browser.py:1,8,20,43`; `backend/scraper/sources/linkedin_personal.py:257` |
| jobseek-main | Crawler with `stealth` launch option | `apps/crawler/src/shared/browser.py:218,507,882` |
| JobScout-main | `selenium-stealth`, LinkedIn login scraping, proxy rotation (README) | `requirements.txt`, README |
| job_pilot-main | Cloud browser with CAPTCHA solving (README) | README "Tech Stack" |

None of these patterns will be carried into `lol` (see the forthcoming `integration-policy.md`). Positive counter-examples to emulate: JobCtrl and AutoApply stop at CAPTCHA (`inspection.py:23`, `bot/bot.py:292–299`), and seekter's README forbids touching CAPTCHA and Easy Apply.

## Added 2026-11-18 (full audit): further findings

No values below were reproduced; locations are in the per-repository files under `audit/`.

| Folder | Finding | Why it matters | Action |
|---|---|---|---|
| AutoApply-master | Default `apply_mode` is `full_auto` (`config/settings.py:147`): applications submit without review. Portal passwords go to the OS keyring and **fall back to the database** when none exists (`core/portal_auth.py:88-104`). Browser launched with `--disable-blink-features=AutomationControlled`. | Unattended submission and credential storage are what D-003 and D-008 reject. | Reject; do not port. |
| Auto_job_applier_linkedIn-main | LinkedIn username and password in a Python file (`config/secrets.py:22-23`); `undetected_chromedriver` to avoid bot detection. | Credential in source; ToS breach; evasion. | Reject. |
| Job_Apply_Agent-main | `backend/test_jwt_decode.py` holds a Cognito user-pool ID, client ID and a real (now expired) access token. `deps.py` prints the Authorization header and a token prefix to stdout. Platform logins are Fernet-encrypted with a single key. I displayed the token once by mistake while reading the file; it is expired, and I did not record it anywhere. | Token leakage into logs; shared-key credential store. | Owner of the identifiers should rotate them. Reject the repo. |
| seekter-main | `.claude/settings.json` pre-approves `Bash(curl -sS:*)` and its own scripts. | An agent session opened in that folder would run them without a prompt. | Do not open an agent session there; D-013 covers dependency/agent instructions. |
| JobNavigator-main | `Dockerfile.runner:14,34` installs Node and a CLI by piping remote scripts to bash; Playwright stealth arguments; LinkedIn personal-collection scraping; Telegram/email tokens. | Supply-chain and ToS risk. Its Himalayas source notes the API's own terms ask to send applicants through `applicationLink`. | Reference only; never run its Dockerfile. |
| rendercv-main | `.claude/settings.json` has a PostToolUse hook that runs `just check`. | Same agent-folder risk; low. | Do not open an agent session in the folder. |
| Awesome-CV, wordcraft, rendercv | Parsing or compiling untrusted input (LaTeX `--shell-escape`, Typst, DOCX). | A hosted renderer needs sandboxing and resource limits. | Applies if any is ever adopted. |
| Massive-Job-Internship-Sites-main | README advertises "Contact For Renting" through messaging links unrelated to the list. | Treat every link as untrusted. | No links visited. |

## Implications for `lol` (inputs to the Phase 1 threat model)

1. **Fixtures:** only synthetic personas we write ourselves. Never sample data from these folders.
2. **Document parsing** (PDF/DOCX import from Reactive Resume) must run with byte, page and time limits in an isolated worker process. Malformed-file tests are required.
3. **Public surfaces in Reactive Resume** (public resume pages, public PDF render, slug redirects, custom domains, the OAuth-provider and MCP endpoints) increase attack surface. Disable them by default at MVP.
4. **Custom AI base URLs** are an SSRF risk. Keep `FLAG_ALLOW_UNSAFE_AI_BASE_URL` off and add an allowlist.
5. **Fonts/images fetched at render time** may leak user activity to third parties. Self-host fonts.
6. **Prompt injection:** job descriptions and imported resumes go into prompts. RR's unsupported-claim checks help with truthfulness, but injection isolation and tool-use limits still need explicit tests.
7. **Supply chain:** RR pins a bleeding-edge toolchain and a large dependency tree. Install with `--ignore-scripts`, a frozen lockfile, and a license and advisory audit during the spike.

## Recommendations for you (owner actions)

- Consider deleting `JobScout-main/cookies/linkedin_cookies.pkl` and the personal-document folders in `JobScout-main` and `Job_Apply_Agent-main` from this workspace. I have **not** deleted anything.
- Do not run any `install.sh`, `deploy.sh` or `start.*` launcher from these folders.
