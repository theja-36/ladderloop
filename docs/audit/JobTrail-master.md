# Audit: JobTrail-master

Verdict: **Reference only.** Windows desktop tracker for China-market boards; the data and backup ideas are modest.

| # | Field | Finding | Status |
|---|---|---|---|
| 1 | Path / origin | `JobTrail-master/`, no Git metadata, no origin stated. README in Chinese and English. | V |
| 2 | Verified purpose | A local Windows desktop app: companies, jobs, resumes, application progress, interview calendar, "job discovery (Beta)" across BOSS, Liepin, Zhilian, 51job, Nowcoder, NCSS and others, an AI assistant, backups. | V |
| 3 | Stack | Electron 43 + TypeScript, Vue 3 + Naive UI + Pinia, `better-sqlite3`, LangChain/LangGraph, MCP SDK, Playwright, Rust native bootstrap (`native/bootstrap`), Velopack updates, electron-vite. | V |
| 4 | Main modules / paths | `src/main`, `src/preload/index.ts`, `src/renderer/main.ts`, `native/bootstrap/src/lib.rs`, `tests/` (fixtures with versioned databases v1/v2). | V |
| 5 | Real vs placeholder | Substantial: 289 non-test files, 113 test files, no TODOs. | V |
| 6 | Auth / authorization | None (local). QR-code sign-in to the job boards uses the user's own sessions. | V |
| 7 | Data model | SQLite tables for companies, aliases, industries, locations, calendar events and reminders, agent conversations and usage, chat attachments, checkpoints, and **versioned discovery tables** (`discovery_jobs` … `discovery_jobs_v8`). | V |
| 8 | External integrations | China job boards, WeChat QR login, OpenAI-compatible APIs. | V |
| 9 | AI providers | User-configured; an old `gpt-3.5-turbo-0301` string appears. | P |
| 10 | Resume | Stores multiple resumes and records which one was used per application; no editor. | V (README) |
| 11 | Discovery / application | Beta job discovery through the boards (scraping with Playwright); no auto-apply. | P |
| 12 | Tracking | Applications linked to resumes and calendar events; backup export/import of all records. | V |
| 13 | Tests / build | 113 test files; no CI workflow. **Not run.** | V / N |
| 14 | Deployment | Windows installer only. | V |
| 15 | Maintenance | `postinstall: electron-builder install-app-deps` (`package.json:19`); no CI. | P |
| 16 | Security / privacy | Board sessions in a local profile; scraping with a real browser. | P |
| 17 | Licence | MIT (`LICENSE`, `package.json`). | V |
| 18 | Exact reusable files | None. Idea: a whole-account backup/restore of records, settings and attachments (we need data export and deletion anyway; `lol` inherits this from the Reactive Resume account export). | — |
| 19 | Integration effort | Not applicable. | — |
| 20 | Recommendation | **Reference only.** | — |
