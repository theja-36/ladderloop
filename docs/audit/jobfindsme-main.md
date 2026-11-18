# Audit: jobfindsme-main

Verdict: **Reference only.** Its data model has several structures `lol` needs; its sources are China-market sites reached by scraping and a built-in browser.

| # | Field | Finding | Status |
|---|---|---|---|
| 1 | Path / origin | `jobfindsme-main/`, no Git metadata or origin. Numbered SQL migrations 0001–0045. | V |
| 2 | Verified purpose | Desktop workspace for jobs and interview prep: search BOSS Zhipin, Liepin, Zhaopin and 51job together, read the JD, tailor a resume, practise interviews, research companies, record applications (`README.en.md`). README: the supported boards "primarily serve China-based jobs". | V |
| 3 | Stack | Python FastAPI service (`src/jobfindsme/`), SQLite with SQL migrations, Electron + React + TipTap desktop app (`apps/desktop`), Playwright; `pypdf`, `python-docx`. | V |
| 4 | Main modules / paths | `src/jobfindsme/{app.py,desktop_api/,importing/,migrations/}`; 79 HTTP routes under `/v1/…` (application-records, application-attempts, job-tracking, matching, bootstrap, chat attachments); `evaluation/cli.py`; `apps/desktop/main`. | V |
| 5 | Real vs placeholder | Substantial and tested: 233 non-test source files, 127 test files, no TODO markers. | V |
| 6 | Auth / authorization | Local single user; a local API with a `workspace_id` on rows. | P |
| 7 | Data model | `job_source_records` (`migrations/0009_job_source_records.sql`: record_id, workspace_id, job_id → `jobs`, source_name, external_id, source_url, apply_url, **liveness** active/stale/closed/unknown, observed_at, UNIQUE(workspace, source, external_id), cascade from job), `jobs`, `application_records` (0041), **`application_attempts`** (0045: one per record, target_url, **file_name + file_sha256**, state running/completed/blocked/failed/cancelled/uncertain, phase), `original_resume` (0044), `resume_document` (0042), `deletion_audit` and `deletion_tokens`, `job_state_events`, `search_job_versions` (0037). | V |
| 8 | External integrations | The four China job boards (web pages and internal endpoints such as `fe-api.zhaopin.com`), DuckDuckGo/Bing HTML search, LLMs (DeepSeek, Zhipu, Moonshot, Qwen/DashScope, SiliconFlow, OpenAI, Anthropic). | V |
| 9 | AI providers | User-configured model service; many China-market providers. | V |
| 10 | Resume | Import PDF/DOCX, **keep the original, edit a copy**, AI suggestions against the JD saved as a separate version; Word/PDF export; TipTap editor with unsaved-draft recovery. | V (README + migrations) |
| 11 | Discovery / application | Search of the four boards; for applying, prepares an opening message and records outcomes. | P |
| 12 | Tracking | Application records, attempts, job states, next-action. | V |
| 13 | Tests / build | 127 test files; CI for CI and Windows/macOS releases. **Not run.** | N |
| 14 | Deployment | Desktop installers. | V |
| 15 | Maintenance | 45 migrations; four workflows. | P |
| 16 | Security / privacy | A sign-in, verification and browsing window for the boards (user's own session). The scraping of Chinese boards is outside our markets. | P |
| 17 | Licence | MIT (`LICENSE`; `LICENSE-MIT-PRIOR` is byte-identical, `diff -q` silent). | V |
| 18 | Exact reusable files | **Ideas for D-006 and D-007:** source records separate from normalized jobs with liveness and observed-at; `file_sha256` of what was sent; a unique attempt per record with an explicit `uncertain` state for submissions whose result is unknown; deletion tokens and an audit table. | V |
| 19 | Integration effort / coupling | Python + SQLite; reimplement in Drizzle/PostgreSQL. | P |
| 20 | Recommendation | **Reference only.** | — |
