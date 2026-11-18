# Audit: EasyApplyJobsBot-main

Verdict: **Reject and quarantine (non-commercial licence).** Status labels: V verified, P partial, N not run.

| # | Field | Finding | Status |
|---|---|---|---|
| 1 | Path / origin | `EasyApplyJobsBot-main/`, no Git metadata. README images point at `github.com/wodsuz/EasyApplyJobsBot`; README says the project became "Apllie" (apllie.com). | V |
| 2 | Verified purpose | A LinkedIn Easy Apply bot ("free version"; the README advertises a paid Pro version and a Chrome extension). | V |
| 3 | Stack | Python, Selenium + `selenium-stealth`; Dockerfile and `docker-compose.yml`. | V |
| 4 | Main modules / paths | `linkedin.py` (518 lines: `Linkedin.linkJobApply`, `applyProcess`, cookie load/save), `utils.py` (driver setup), `config.py`, `constants.py`. Entry: `Linkedin().main()` at `linkedin.py:509`. | V |
| 5 | Real vs placeholder | Working script. Many options are marked "PRO FEATURE" in `config.py` and are not in this free version. | V |
| 6 | Auth / authorization | None; a script. | V |
| 7 | Data model | None; results written to text/CSV. | P |
| 8 | External integrations | LinkedIn only. | V |
| 9 | AI providers | None in this version (README says AI answers are Pro). | V |
| 10 | Resume | Chooses an uploaded resume; no editing or parsing. | V |
| 11 | Discovery / application | LinkedIn Easy Apply search and submit. | V |
| 12 | Tracking | A results file. | P |
| 13 | Tests / build | None (0 test files). Not run. | V / N |
| 14 | Deployment | Dockerfile + compose. | V |
| 15 | Maintenance | README redirects to a commercial product; no CI. | V |
| 16 | Security / privacy | LinkedIn **email and password in `config.py:7-8`** (placeholders; the file warns not to commit them). Anti-automation flag disabled at `utils.py:25`; `selenium-stealth` dependency. Saves cookies to disk (`linkedin.py:81-104`). README warns of look-alike forks "using scam, phishing donation links". | V |
| 17 | License / obligations | **CC BY-NC-SA 4.0** (`LICENSE`): non-commercial, share-alike. The README also says forks must keep the authors' donation links. Incompatible with a commercial product. | V |
| 18 | Reusable files | None. | — |
| 19 | Integration effort | Not applicable. | — |
| 20 | Recommendation | **Reject / quarantine.** | — |
