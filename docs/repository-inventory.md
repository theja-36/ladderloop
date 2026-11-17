# Repository Inventory (Phase 0)

Audit date: 2026-11-17. Workspace root: `/Users/sara/Downloads/arcatic jobs/`.

## How this was produced

- Static inspection only. **No dependencies were installed and no repository code was executed.**
- File counts, extensions, LOC and test-file counts were computed by a read-only script (it opens files, never imports or runs them). Paths under `node_modules/`, `.git/`, `dist/`, `.next/`, `__pycache__/`, `vendor/`, `.venv/` and `build/` were excluded.
- "Code LOC" counts newline characters in `.py .ts .tsx .js .mjs .cjs .rb .go .rs .jsx .vue .svelte` files. It includes tests and generated code, so treat it as a size signal, not a quality measure.
- **No folder contains `.git` metadata.** Origin URLs below come from `package.json` `repository` fields or README clone instructions, where present. They are *claimed* origins and were not verified against a remote. Commit hashes are unavailable for every repository.

## Name resolution

All 27 requested names resolved to folders with the **exact** expected spelling. No folder is missing and no substitutions were made.

| Requested name | Actual folder | Status |
|---|---|---|
| Auto_job_applier_linkedIn-main | `Auto_job_applier_linkedIn-main/` | present |
| AutoApply-master | `AutoApply-master/` | present |
| awesome-ai-startups-hiring-main | `awesome-ai-startups-hiring-main/` | present |
| Awesome-CV-master | `Awesome-CV-master/` | present |
| CareerDesk-main | `CareerDesk-main/` | present |
| dossier-main | `dossier-main/` | present |
| EasyApplyJobsBot-main | `EasyApplyJobsBot-main/` | present |
| Eregion-Job-Finding-Agent-main | `Eregion-Job-Finding-Agent-main/` | present |
| Job_Apply_Agent-main | `Job_Apply_Agent-main/` | present |
| job_pilot-main | `job_pilot-main/` | present |
| job-tracker-main | `job-tracker-main/` | present |
| job-tracker-main 2 | `job-tracker-main 2/` (contains a space) | present; **not a duplicate**, see below |
| JobCtrl-main | `JobCtrl-main/` | present |
| jobfindsme-main | `jobfindsme-main/` | present |
| JobNavigator-main | `JobNavigator-main/` | present |
| JobScout-main | `JobScout-main/` | present |
| jobseek-main | `jobseek-main/` | present |
| jobsync-main | `jobsync-main/` | present |
| JobTrail-master | `JobTrail-master/` | present |
| jobtriage-master | `jobtriage-master/` | present |
| lol | `lol/` | present; **was empty (0 files)** before this audit |
| Massive-Job-Internship-Sites-main | `Massive-Job-Internship-Sites-main/` | present |
| OpenApply-master | `OpenApply-master/` | present |
| reactive-resume-main | `reactive-resume-main/` | present |
| rendercv-main | `rendercv-main/` | present |
| seekter-main | `seekter-main/` | present |
| wordcraft-main | `wordcraft-main/` | present |

There are no extra repository folders beyond this list. The only other workspace entry is `.DS_Store`.

### Is `job-tracker-main 2` a duplicate of `job-tracker-main`? No. (verified)

- `job-tracker-main/package.json` declares repository `github.com/DragonSenses/job-tracker`. It is a small MERN app (Express + Mongoose + React 18, 72 JS files, about 3.5k LOC).
- `job-tracker-main 2/package.json` declares repository `github.com/Muatasim-Aswad/job-tracker`. It is a pnpm monorepo with a FastAPI API, a React 19 web app and a browser extension (about 86k LOC, 159 test files).
- Of all relative file paths, they share only `.gitignore`, `README.md` and `package.json`, and the contents of those differ.
- They are two unrelated projects that happen to share the name "job-tracker".

## Inventory table

| Folder | Claimed origin | Primary languages (file counts) | Code LOC | Test files | Size | License (see license-review.md) |
|---|---|---|---:|---:|---:|---|
| Auto_job_applier_linkedIn-main | README (YouTube demo); NOTICE | py 29 | 7.3k | 13 | 676K | MIT (relicensed from AGPL-3.0 in Aug 2026 per NOTICE) |
| AutoApply-master | github.com/AbhishekMandapmalvi/AutoApply (README) | py 115, js 26 | 38k | 54 | 3.8M | MIT |
| awesome-ai-startups-hiring-main | none stated | md 1 | 0 | 0 | 60K | **none** |
| Awesome-CV-master | github.com/posquit0/Awesome-CV (README) | tex 24 | ~0 | 1 | 1.4M | LPPL 1.3c |
| CareerDesk-main | none stated | py 335, ts 90, mjs 73, tsx 34 | 149k | 180 | 7.8M | MIT |
| dossier-main | github.com/AienTech/dossier (README) | ts 539, tsx 269 | 90k | 305 | 21M | **AGPL-3.0-only** |
| EasyApplyJobsBot-main | github.com/wodsuz/EasyApplyJobsBot (README assets) | py 4 | 1k | 0 | 164K | **CC BY-NC-SA 4.0** |
| Eregion-Job-Finding-Agent-main | ethany14.github.io (README) | py 764 | 131k | 266 | 12M | MIT |
| Job_Apply_Agent-main | none stated | py 43, tsx 10 | 2.6k | 4 | 6.1M | **none** |
| job_pilot-main | JavaScript Mastery tutorial (README) | tsx 39, ts 23 | 6.4k | 0 | 28M | **none** |
| job-tracker-main | github.com/DragonSenses/job-tracker | js 72 | 3.5k | 0 | 2.0M | **no LICENSE file** (package.json says ISC) |
| job-tracker-main 2 | github.com/Muatasim-Aswad/job-tracker | py 239, ts 189, tsx 144 | 86k | 159 | 18M | MIT |
| JobCtrl-main | github.com/ebarti/JobCtrl (README) | tsx 397, ts 362, py 299, go 54 | 238k | 21* | 28M | **AGPL-3.0-only** |
| jobfindsme-main | none stated | py 164, ts 85, mjs 78 | 60k | 127 | 5.7M | MIT (+ `LICENSE-MIT-PRIOR`, identical) |
| JobNavigator-main | vesaias.github.io/JobNavigator-demo (README) | py 453, jsx 46, js 44 | 130k | 338 | 19M | MIT |
| JobScout-main | none stated | py 22 (+122 pdf, 117 docx) | 1.8k | 0 | 15M | **none** |
| jobseek-main | jseek.co (README) | go 1772, py 1285, ts 750, tsx 336 | 988k | 2013 | 128M | MIT (code) + **CC BY-NC 4.0 (job data)** |
| jobsync-main | github.com/Gsync/jobsync (README) | ts 672, tsx 429 | 146k | 363 | 18M | MIT |
| JobTrail-master | none stated | ts 315, mjs 44, vue 29, rs 13 | 91k | 113 | 9.1M | MIT |
| jobtriage-master | github.com/jobtriage/jobtriage (README) | js 74, rb 54 | 6.6k | 40 | 1.6M | MIT |
| lol | — | — | 0 | 0 | 0 | — (target product) |
| Massive-Job-Internship-Sites-main | none stated | md 2 | 0 | 0 | 180K | Apache-2.0 |
| OpenApply-master | github.com/SergeyKhval/OpenApply (README) | ts 324, vue 220, astro 23 | 51k | 164 | 10M | MIT |
| reactive-resume-main | github.com/reactive-resume/reactive-resume (package.json) | ts 1293, tsx 835 | 350k | 633 | 153M | MIT |
| rendercv-main | rendercv.com (README) | py 153, typ 44 | 21k | 58 | 59M | MIT |
| seekter-main | github.com/selfishprimate/seekter (README) | md 75, mjs 24 | 5k | 1 | 2.8M | MIT |
| wordcraft-main | ArtCraft team (NOTICE) | rs 727 | 333k | 138 | 29M | MIT OR Apache-2.0 (brand assets excluded) |

\* JobCtrl's test-file count is probably undercounted: its tests use naming conventions this script did not match. Treat it as unknown.

## Maintenance signals available without Git

There is no commit history. The only available signals are in-repo version files, changelog headings, dated migrations, and CI workflow counts. These were read from files; none was verified against upstream.

| Folder | Signal |
|---|---|
| reactive-resume-main | package version 6.1.1; DB migrations dated up to 2026-11-13; 6 CI workflows |
| jobseek-main | VERSION 0.7.5; 47 CI workflows; live service jseek.co claimed |
| jobsync-main | CHANGELOG top 1.2.1; 3 CI workflows |
| dossier-main | Prisma migrations dated to 2026-11-02; 5 CI workflows |
| JobCtrl-main | 17 CI workflows; release notes v0.2.0 |
| seekter-main | CHANGELOG v0.16.1 (12 Nov 2026) |
| AutoApply-master | CHANGELOG 2.3.3 (2026-03-12) |
| job-tracker-main 2 | VERSION 2.0.2 |
| jobtriage-master | `.travis.yml`, React 16, Ruby/Rails; folder mtime Oct 2020. **Likely unmaintained.** |
| JobScout-main | folder mtime Aug 2024; contains committed logs/outputs. **Likely abandoned personal project.** |
| OpenApply-master | README: "openapply.app has been shut down". **Upstream inactive as a service.** |
| EasyApplyJobsBot-main | README redirects to a commercial product (Apllie). Free version only. |

## Local toolchain observed (read-only `--version` checks)

node v26.13.0, pnpm 12.18.0, npm 10.9.8, Python 3.9.6, uv 0.11.30, Docker 29.6.1. Not found: yarn, psql, typst, go, cargo.
Reactive Resume declares `node 26.x` and `pnpm@12.18.0`, which matches this machine. That match matters for the build-verification spike proposed in `repository-audit.md`.
