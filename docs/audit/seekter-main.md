# Audit: seekter-main

Verdict: **Reference only (policy text and process).** Not an application: a set of Claude Code commands, Node scripts and a manifesto. Its principles line up with `lol`'s rules.

| # | Field | Finding | Status |
|---|---|---|---|
| 1 | Path / origin | `seekter-main/`, no Git metadata. README: `github.com/selfishprimate/seekter`; `CHANGELOG.md` top v0.16.1 (12 November 2026). | V |
| 2 | Verified purpose | A job-search agent for Claude Code: searches job sources daily, filters postings against the user's rules (location, visa, sectors, seniority, language), fills application forms in the user's own Chrome, keeps every application and skip on file. | V |
| 3 | Stack | Markdown slash-commands (`.claude/`, `/seekter-init`, `/seekter-run`), Node ≥ 20 `.mjs` scripts (`scripts/*.mjs`), the Claude in Chrome extension. No package manifest. | V |
| 4 | Main modules / paths | `scripts/{seekter,posting,resume,claims,catalog,live,employer_sweep,freehire_sweep,import_csv}.mjs`, `scripts/providers/`, `reference/{ats,employers,sources}`, `profile/` (git-ignored), `applications/`, `templates/`. | V |
| 5 | Real vs placeholder | Working scripts (about 5k lines, 1 test file) and many prompts. | P |
| 6 | Auth / authorization | None; runs inside the user's own Claude session and browser. | V |
| 7 | Data model | Markdown and JSON files in `profile/`, `applications/`, `runs/`. | V |
| 8 | External integrations | Job sources and employer pages, FreeHire sweeps, Claude. | P |
| 9 | AI providers | Claude only (Claude Code). | V |
| 10 | Resume | A resume script and templates. | P |
| 11 | Discovery / application | Daily search and form fill. **"Seekter never fills LinkedIn Easy Apply. Reading LinkedIn is off by default"** (README). | V |
| 12 | Tracking | A file per application, including `## Answers submitted`. | V |
| 13 | Tests / build | 1 test file; CI present (3 workflows). **Not run.** | N |
| 14 | Deployment | `npx seekter init`. | V |
| 15 | Maintenance | Active changelog (v0.16.1). | P |
| 16 | Security / privacy | `.claude/settings.json` pre-approves `Bash(curl -sS:*)` and its own scripts, so opening a Claude session in this folder would run them without a prompt (inside this folder only). `DISCLAIMER.md`: every application goes out in the user's name; users must follow each site's terms. | V |
| 17 | Licence | MIT (`LICENSE`, "2026 Halil İbrahim Çakıroğlu"). | V |
| 18 | Exact reusable files | **Policy text, not code:** `MANIFESTO.md` ("Automate the labour, never the truth"; "Fit before volume"; "Respect the rules that are written down": no CAPTCHA solving, no account creation, no passwords, no accepting terms on the user's behalf, no hiding from bot detection; "The person decides"). Mirror these in `docs/integration-policy.md`. | V |
| 19 | Integration effort | Not applicable. | — |
| 20 | Recommendation | **Reference only.** | — |
