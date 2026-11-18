# Audit: job-tracker-main

Verdict: **Reject (no licence file).** A small MERN tutorial-style tracker.

| # | Field | Finding | Status |
|---|---|---|---|
| 1 | Path / origin | `job-tracker-main/`, no Git metadata. `package.json` repository `github.com/DragonSenses/job-tracker`. | V |
| 2 | Verified purpose | A MERN job-application tracker with JWT auth, a stats page, filters, and a seeded demo account (README includes demo credentials `test@test.com` / `test`). | V |
| 3 | Stack | Node, Express 4, Mongoose 7 (MongoDB), React 18 client (Context + `useReducer`), Axios, JWT. | V |
| 4 | Main modules / paths | `server.js`, `controllers/`, `models/` (Job, User), `routes/`, `middleware/`, `client/`, `populate.js` (loads `MOCK_DATA.json`). About 3.5k lines, 72 JS files. | V |
| 5 | Real vs placeholder | Complete small app; seed/mock data included. | V |
| 6 | Auth / authorization | JWT and bcrypt (7 and 8 grep hits); jobs are scoped to the creating user (24 owner-filter hits). Not traced in detail. | P |
| 7 | Data model | Mongoose `Job` and `User` (two collections). | V |
| 8 | External integrations | None. | V |
| 9 | AI providers | None. | V |
| 10 | Resume | None. | V |
| 11 | Discovery / application | Manual entry only. | V |
| 12 | Tracking | List, filters, pagination, stats. | V |
| 13 | Tests / build | 0 tests, no CI. | V |
| 14 | Deployment | Render demo; no Docker. | P |
| 15 | Maintenance | `architectural-decision-log.md` present; otherwise tutorial-grade; no CI. | P |
| 16 | Security / privacy | A **published demo password in the README**. No rate-limit review done. | V |
| 17 | Licence | **No LICENSE file.** `package.json` says `"license": "ISC"` (likely a default), which is weak evidence of permission. | V |
| 18 | Exact reusable files | None. | — |
| 19 | Integration effort | Not applicable. | — |
| 20 | Recommendation | **Reject** (also quarantined for licence). | — |
