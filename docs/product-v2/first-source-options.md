# First live job source: options, evidence and the owner action each needs

Researched 2026-11-19 from the official pages named below, fetched with a summarising tool. Where a page does not say
something, this document says **not stated** and does not infer it. **Nothing here is approved, activated or bought.** A
source stays off until the owner names it in writing (D-020) and the three gates pass. "Publicly readable" is not
"licensed": an open endpoint tells us a request will be answered, not that lol may store and redisplay what it returns.

A licence or payment is needed **only where the selected source's own terms require it**. Adzuna's do; USAJOBS's do not;
the ATS board endpoints state no terms at all. There is no blanket requirement.

## Summary

| Source                            | Terms say reuse is allowed?                                                                             | Key or approval                                                      | Cost                               | Fit for lol's students                                 | Adapter in repo                    |
| --------------------------------- | ------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- | ---------------------------------- | ------------------------------------------------------ | ---------------------------------- |
| **USAJOBS** (US federal)          | **Yes, stated: lawful commercial or noncommercial use, redistribution allowed, no OPM approval needed** | Free API key by request form; owner's email goes in the `User-Agent` | Not stated (no charge mentioned)   | Narrow: US federal jobs, many open only to US citizens | Yes, disabled, fixture-tested only |
| Greenhouse boards                 | **Not stated**                                                                                          | None for reads                                                       | Not stated                         | Good for named employers                               | Yes, disabled                      |
| Lever boards                      | Only: "These jobs may be scraped by third parties." No licence or terms                                 | None for reads                                                       | Not stated                         | Good for named employers                               | Yes, disabled                      |
| Ashby boards                      | Not stated beyond "you can use this data to populate [your own] careers page"                           | None shown                                                           | Not stated                         | Good for named employers                               | Yes, disabled                      |
| Adzuna                            | **Licence required** for any product that generates revenue or leads, after a 14-day coverage trial     | App id and key                                                       | Licence fee not published          | Broad (UK confirmed; country list not on page read)    | No                                 |
| Reed (UK)                         | **Not stated** on the API page; no terms page found                                                     | API key by registration                                              | Not stated                         | UK only                                                | No                                 |
| Arbeitnow                         | Not stated                                                                                              | None                                                                 | Free; paid private endpoint exists | Mostly Europe; `visa_sponsorship` flag is undefined    | No                                 |
| Remotive                          | Stated, restrictive: attribution required, must not pass jobs to other job sites; 24-hour delay         | None                                                                 | Free                               | Remote only                                            | No                                 |
| Bundesagentur für Arbeit Jobsuche | **No**: portal terms prohibit automated reading and bar reuse without a signed agreement                | n/a                                                                  | n/a                                | n/a                                                    | No, **do not use**                 |

## Per source

### USAJOBS (US federal government jobs)

- **Official access path:** `https://data.usajobs.gov/api/search`; documentation `developer.usajobs.gov`. Search needs
  headers `Host: data.usajobs.gov`, `User-Agent: <the email used to request the key>`, `Authorization-Key: <key>`. The
  code-list endpoints need no key.
- **Terms read:** `developer.usajobs.gov/guides/terms-of-service`. Public Data (Search, historic announcements, announcement
  text, code lists) "may be used for lawful commercial or noncommercial purposes", may be copied, stored, reformatted and
  redistributed, and prior OPM approval is not required. Credentials govern access to the API, not downstream reuse.
- **Conditions that bind lol:** do not present altered data as official or unaltered; do not imply OPM sponsorship or use
  its seals; **do not claim an application was submitted to USAJOBS or an agency when it was not** (lol only prepares;
  the person applies on USAJOBS); keep registration contact details current and the key confidential; no circumventing
  rate limits; OPM provides no archive, so lol keeps its own copies and must verify against the official announcement.
  Attribution is encouraged, not required; lol would do it anyway (source, link, retrieved-at).
- **Fields and coverage:** salary range and interval, location (country, city, coordinates), `ApplicationCloseDate`,
  `PositionEndDate`, `UserArea.Details.WhoMayApply`. US federal jobs only. A `HiringPath` filter has `student` and
  `graduates` values; a dedicated internship or Pathways filter is **not stated**. Whether a role needs US citizenship is
  only partly exposed (`WhoMayApply`); citizenship-specific fields are **not stated**, so lol must show "who may apply" as
  the announcement words it and never infer eligibility.
- **Limits documented:** at most 500 rows a page and 10,000 a query; default is Public jobs only. Request-rate numbers
  and penalties are **not stated** on the rate-limit page; OPM may impose limits without notice. lol would poll
  conservatively (hourly at most) and honour backoff.
- **Ingestion versus submission:** ingestion only. The API gives no applicant profiles or applications; applications go
  through the official process.
- **Cost:** not stated; no charge is mentioned. Key eligibility and approval time are **not stated**.
- **Owner action:** request a key on the USAJOBS developer site under an address you control (a shared role address is
  better than a personal one, because it appears in every request header), read the terms yourself, then tell us in
  writing to approve source "usajobs" for ingestion and display. Do not paste the key into chat: it goes into the
  deployment's secret store.
- **Build:** adapter and synthetic fixtures are built (2026-11-19; `usajobs-activation.md`), disabled, not checked against the live API. The three gates remain.
- **Honest limit:** useful to prove the live pipeline (freshness, expiry, de-duplication, health) under clear terms. Of
  little use to a student who needs employer sponsorship, because many federal roles are restricted to US citizens.

### Greenhouse, Lever and Ashby boards (curated employers)

- **Official access paths:** Greenhouse `boards-api.greenhouse.io` (docs `docs.greenhouse.io/job-board.html`), Lever
  `api.lever.co/v0/postings/<site>` and `api.eu.lever.co` (docs `github.com/lever/postings-api`), Ashby
  `api.ashbyhq.com/posting-api/job-board/<board>` (docs `developers.ashbyhq.com/docs/public-job-posting-api`).
- **Terms read:** none of the three pages states a licence or terms for third-party reuse. Greenhouse describes the API for
  building a company's own careers page and says reads need no auth and "may be rate limited". Lever says published
  jobs "may be scraped by third parties" and that other states are hidden; the repository has no licence file in what was
  read. Ashby says the data can populate your own careers page.
- **What that means:** the strongest statement is Lever's; it is still not a licence. This is the case where the
  vendor's or the employer's written confirmation is needed before activation, not a payment.
- **Fields and countries:** per employer board; any country the employer hires in. Pay only where the employer publishes it
  (Greenhouse `pay_transparency`, Lever `salaryRange`, Ashby `includeCompensation`). Ashby's `isListed` and `employmentType`
  (including `Intern`) are modelled.
- **Limits:** Greenhouse "may be rate limited", no numbers; Lever documents only an application-POST limit (more than 2 a
  second returns 429) and says limits may change without warning; Ashby not stated. lol would poll each board at most
  hourly with backoff.
- **Ingestion versus submission:** reads here. Submission needs the **employer's** API key (Greenhouse, Lever); lol has no
  such key and will not ask a student for one (D-037). Ashby documents no submit endpoint.
- **Cost:** not stated.
- **Owner action:** pick 10 to 20 named employers that hire interns, then either (a) write to each vendor's partnerships or
  support address asking whether third-party display of public board data is permitted and on what terms, or (b) ask each
  employer. Record the answer in the registry entry with who said it and when.

### Adzuna

- **Access:** register for an `app_id` and `app_key`, sent as query parameters. Free key is for evaluation.
- **Terms read** (`developer.adzuna.com/docs/terms_of_service`): 14-day trial limited to checking coverage, quality and
  usability; afterwards "a licence agreement is required" for any product or service that generates revenue or leads; resale
  of data and lead generation need written agreement. Every displayed advert carries an "Adzuna" label, at least 116 by
  23 pixels and linked. Contacting third-party content providers is a breach. On termination all data acquired must be
  removed. Caching and storage rules and rate limits are **not stated** (shown in the account).
- **Coverage:** the page read shows the UK only by example; a country list is **not stated** there.
- **Ingestion versus submission:** ingestion only.
- **Cost:** licence fee not published.
- **Owner action:** only if you want broad coverage: run the 14-day trial for coverage, then ask Adzuna for a licence quote
  and the storage and country terms in writing. This is the one source where an aggregator licence is certainly required.

### Reed (UK)

- **Access:** register for a key; key is the Basic-auth username. Search returns up to 100 results per request.
- **Terms:** the API page says nothing on reuse, caching, attribution, commercial use or rate limits, and no API terms page
  was found. Treat as **not stated**; do not assume.
- **Fields:** salary (min and max, currency, type) only when the employer shows it; contract and job type; expiry; external
  apply URL when the job is not applied for on Reed.
- **Owner action:** ask Reed in writing whether a student job-discovery product may store and redisplay results, with
  attribution and caching terms. UK-only.

### Not recommended now

- **Bundesagentur für Arbeit (Germany):** its portal terms prohibit robots, spiders and using interfaces to read out content,
  allow API-style access only under a signed agreement, and do not grant third parties reuse rights. The community-documented
  `rest.arbeitsagentur.de` endpoint is unofficial. Do not use.
- **Remotive:** remote-only, 24-hour delay, about four requests a day, and its terms forbid passing jobs on to other job
  sites. Usable in principle for display with attribution, but weak coverage for students.
- **Arbeitnow:** no terms stated; the sponsorship filter's meaning is undefined, so it could mislead.
- **SmartRecruiters, Jooble, Careerjet, Indeed, Google for Jobs, EURES, The Muse, France Travail:** not read to the level
  needed here.

## Recommendation (not activated)

1. **To prove the live pipeline first: USAJOBS.** It is the only candidate whose own terms explicitly permit commercial
   storage and redisplay with no approval and no stated cost, so it needs only the owner's key request and a written
   approval. Label every record "US federal; check who may apply", and accept that it will not serve students who need
   sponsorship.
2. **For the audience that matters: start the written-confirmation requests for Greenhouse, Lever and Ashby now**, with a
   short employer list. Adapters already exist and are fixture-tested, so activation is configuration plus approval once
   an answer is in hand.
3. **Defer Adzuna and Reed** until the owner decides on UK or broad coverage; each needs a written answer or a licence
   first.

Until step 1 or 2 is approved, every listing in the product is a labelled sample, and the product says so.
