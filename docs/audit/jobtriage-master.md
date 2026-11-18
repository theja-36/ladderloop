# Audit: jobtriage-master

Verdict: **Reject.** An old Rails/Mongo/React 16 beta; unmaintained signals.

| # | Field | Finding | Status |
|---|---|---|---|
| 1 | Path / origin | `jobtriage-master/`, no Git metadata. README links `github.com/jobtriage/jobtriage` and `www.jobtriage.org`. | V |
| 2 | Verified purpose | "Interactive way to manage your job applications": a Kanban board of applications with notes and a time log (README says "still in beta"). | V |
| 3 | Stack | Ruby on Rails with Mongoid (MongoDB) API; React 16 front end (`frontend/`, react-trello, Material UI, react-quill, Puppeteer 2); Capistrano deploy, Procfile; Travis CI file. | V |
| 4 | Main modules / paths | `app/models/{analysis,application,note,pitch,timelog,user}.rb`, `app/controllers`, 18 routes, `frontend/`. About 6.6k lines. | V |
| 5 | Real vs placeholder | Working beta; 40 test files and Cucumber features. | V |
| 6 | Auth / authorization | JWT (9 grep hits) and some password-hashing references (2 hits); records appear scoped to the user (22 hits). Not traced. | P |
| 7 | Data model | Mongoid models above. | V |
| 8 | External integrations | None of note. | V |
| 9 | AI providers | None. | V |
| 10 | Resume | None ("pitch" notes). | V |
| 11 | Discovery / application | Manual entry only. | V |
| 12 | Tracking | Kanban board, notes, time log. | V |
| 13 | Tests / build | 40 test files; `.travis.yml` (Travis CI is long defunct for open source). **Not run.** | N |
| 14 | Deployment | Capistrano / Heroku Procfile. | V |
| 15 | Maintenance | Folder dated October 2020, React 16, Travis CI: **likely unmaintained.** | P |
| 16 | Security / privacy | **`package.json:14` `postinstall` runs `yarn run build && yarn run deploy`** (a deploy on install); old dependency versions with known advisories are likely (not checked). | V / P |
| 17 | Licence | MIT (`LICENSE`, "2020 Job Triage"; `package.json` says ISC: inconsistent). | V |
| 18 | Exact reusable files | None. | — |
| 19 | Integration effort | Not applicable. | — |
| 20 | Recommendation | **Reject.** | — |
