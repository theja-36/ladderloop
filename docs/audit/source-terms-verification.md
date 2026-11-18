# Job-source vendor documentation check (2026-11-18)

Purpose: replace secondhand claims (from Dossier, JobNavigator, job_pilot) about candidate job sources with what each vendor's own pages say. Method: fetched the vendor pages named below; the fetch tool returns a model-written summary of each page, not raw text, so **quotes below are as relayed by that summary and must be re-read at the source before any legal reliance**. Nothing was called with user data, no API key was requested, no integration was built.

Status labels: V = stated on the vendor page fetched; N = page fetched but silent; U = not verified.

| Source | Fact | Finding | Status |
|---|---|---|---|
| Greenhouse Job Board API (`docs.greenhouse.io/job-board.html`) | Public read access | "Job Board data is publicly available, so authentication is not required for any GET endpoints." Only application POST needs Basic Auth. | V |
| | Listing endpoint | `GET https://boards-api.greenhouse.io/v1/boards/{board_token}/jobs`, `?content=true` adds descriptions. | V |
| | Rate limits | Not mentioned. | N |
| | Terms / permitted purpose | No licence or terms on the page. Example purpose given: building a company's own careers page. Whether a third-party aggregator may reuse the data is **not stated**. | N |
| Lever Postings API (`github.com/lever/postings-api`) | Public read access | "All job postings in the `published` state are publicly viewable." Endpoint `GET https://api.lever.co/v0/postings/{site}`; EU instance `https://api.eu.lever.co/v0/postings/`. | V |
| | Rate limits | None stated for GET. Application POST: 429 above 2 requests/second, "may also be changed without warning". | V |
| | Reuse | Page says published postings "may be scraped by third parties". No terms section. Applying via API needs a company-issued key; Lever recommends sending candidates to the hosted form. | V |
| Ashby public job posting API (`developers.ashbyhq.com/docs/public-job-posting-api`) | Endpoint | `GET https://api.ashbyhq.com/posting-api/job-board/{JOB_BOARD_NAME}?includeCompensation=true|false`. | V |
| | Auth, rate limits, terms | Not stated. Intended use described as populating a company's own careers page. | N |
| Adzuna (`developer.adzuna.com`) | Access | `app_id` and `app_key` on every call; keys by registration. | V |
| | Country list | **Not on the pages fetched.** Only `gb` appears in examples. A search result says the Intelligence API supports the UK dataset only and that 18 other territories exist; an old blog says 20 countries. Dossier's list of 19 stays **unverified**; the API's `/api/v1.1/countries/` endpoint with our own credentials would be the authoritative check. | U |
| | Commercial use | ToS summary: permitted uses are personal job search, publishing Adzuna ad listings, and research; other uses (commercial analysis, resale, lead generation) "need written agreement". Commercial organisations get a 14-day trial for checking coverage only; a **licence is required for products or services that generate revenue or leads**. | V (via summary) |
| | Attribution | Each advert labelled "Adzuna", at least 116 x 23 px, hyperlinked to the Adzuna domain. | V (via summary) |
| | Rate limits | No numeric limits given; shown in the account and may change. Dossier's "~250 calls/day" is **unverified**. | N |
| | Storage / caching | No general limit; on termination all Adzuna data must be removed immediately. Descriptions are truncated snippets. | V (via summary) |
| | Contact | Must not contact third-party content providers; breach revokes access. | V (via summary) |

## What this changes

1. **Adzuna is not a free feed for a commercial SaaS.** Per its own terms summary, a revenue-generating product needs a licence after a 14-day trial. Using it is a business and legal decision for the owner, not an engineering default. Keep it out of the first slice.
2. **Greenhouse, Lever and Ashby publish read APIs designed for a company's own careers page.** Technically public, but none of the three pages grants third-party aggregators a licence, and none states a rate limit. "Publicly readable" is not the same as "licensed for redistribution". Lever's wording that postings "may be scraped by third parties" is a statement of fact, not a grant.
3. **Not found, therefore not claimed:** terms of service for the three ATS APIs beyond the developer pages, robots.txt, and any per-company opt-out. These need a read of each vendor's full terms (website footer links), and probably a short written question to each vendor, before shipping.
4. **No country gets job-source coverage from this check.** `VERIFIED_JOB_SOURCES` in `packages/schema/src/markets.ts` stays empty.

## Safe shape of a first slice (no external calls yet)

- A source registry record per source: id, kind (`ats_board`, `licensed_feed`, `user_pasted`), terms URL, terms status (`unreviewed`, `permitted`, `licence_required`, `prohibited`), attribution text, rate limit, last verified date. Only `permitted` sources can be enabled; the default is `unreviewed`.
- Job intake that needs no third-party licence: the user pastes a job URL or text, or saves a job from a page. This already fits the journey (save job, tailor, record sent version, track).
- Optional, owner-approved: employer-board connector for Greenhouse/Lever/Ashby, used with company tokens the user supplies, fetched server-side at low volume, sourced links shown with "apply on the employer's site". Enable only after terms review above.

## Sources

- https://docs.greenhouse.io/job-board.html
- https://github.com/lever/postings-api
- https://developers.ashbyhq.com/docs/public-job-posting-api
- https://developer.adzuna.com/overview
- https://developer.adzuna.com/docs/search
- https://developer.adzuna.com/docs/terms_of_service
- https://developer.intelligence.adzuna.com/doc-593840 (search-result snippet only, not fetched)
