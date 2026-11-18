# Audit: JobScout-main

Verdict: **Reject and quarantine.** No licence, a stored LinkedIn session cookie, and committed documents of a private individual. Nothing here was run, and no personal file or the cookie file was opened.

| # | Field | Finding | Status |
|---|---|---|---|
| 1 | Path / origin | `JobScout-main/`, no Git metadata, no origin in README or manifests. | V |
| 2 | Verified purpose | Scrapes LinkedIn jobs, analyses them with GPT, generates tailored resumes and cover letters (DOCX/PDF) and syncs rows to Notion (`README.md`). | V |
| 3 | Stack | Python, Selenium + `selenium-stealth`, BeautifulSoup, OpenAI, Notion API (`requirements.txt`). | V |
| 4 | Main modules | `src/scraper_linkedin/{linkedin_manager,linkedin_scraper}.py`, `src/processor/gpt_processor.py` (241 lines), `src/document_generator/`, `src/notion_integration/`, `src/utilities/proxies.py`, `utils/proxies.py`. About 1.8k source lines. | V |
| 5 | Real vs placeholder | **`main.py` is not runnable as shipped:** it contains a leftover merge-conflict marker (`>>>>>>> new_branch`) and the body is commented out (`main.py:~60-80`). Hand-run script, no tests. | V |
| 6 | Auth / authorization | None. LinkedIn login uses an email and password read from environment variables (commented code in `main.py`). | V |
| 7 | Data model | CSV files and a Notion database whose ID is hard-coded in comments. | P |
| 8 | External integrations | LinkedIn (logged-in scraping), OpenAI, Notion, and **free-proxy-list.net** (scraped to rotate proxies, `src/utilities/proxies.py`). | V |
| 9 | AI | `gpt-4o-mini` primary and `gpt-3.5-turbo` secondary (`src/config/settings.py:58-59`). | V |
| 10 | Resume | DOCX templates and generated per-job documents. | P |
| 11 | Discovery / application | LinkedIn search and scrape only. It does not apply. | V |
| 12 | Tracking | Notion rows. | P |
| 13 | Tests / build | 0 test files. Not run. | V / N |
| 14 | Deployment | None. | V |
| 15 | Maintenance | Dated outputs in file names are from July–August 2024; likely abandoned. No CI. | P |
| 16 | Security / privacy | **`cookies/linkedin_cookies.pkl`**: a stored LinkedIn session cookie in Python `pickle` form (unpickling runs code). **About 120 PDFs and 117 DOCX** of resumes and cover letters naming a private individual, plus run logs (`linkedin_scraper.log`, `linkedin_search.log`). Stealth browsing and rotating free proxies to evade detection. | V |
| 17 | Licence | **None.** All rights reserved by default. | V |
| 18 | Reusable files | None. | — |
| 19 | Integration effort | Not applicable. | — |
| 20 | Recommendation | **Reject and quarantine.** Recommend the owner deletes the cookie file and the personal documents. | — |
