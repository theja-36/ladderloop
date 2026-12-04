# UK and European job sources

Checked against each source's official pages on 2026-12-04. "Not found" means the page did not say. Every source
stays off until the owner approves it in `packages/schema/src/job-sources.ts` (scope, who authorised, when) and turns
on `FLAG_ENABLE_JOB_SOURCE_FETCH`. Nothing here is legal advice; re-read the terms before approving.

## Built (adapter exists, off)

| Source                                 | Countries                                   | Key                                | Terms in short                                                                   | Adapter notes                                                                                                                                        |
| -------------------------------------- | ------------------------------------------- | ---------------------------------- | -------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Find an apprenticeship (DfE)           | England                                     | Free self-serve key                | OGL v3.0; 150 requests per 5 minutes; do not mislead                             | `apprenticeships.ts`; list container name unverified                                                                                                 |
| Jobicy                                 | Remote, UK and 30 European slugs            | None                               | Commercial use allowed; credit Jobicy, apply via Jobicy's link, mark closed jobs | `jobicy.ts`; field names from a live response                                                                                                        |
| JobTech JobSearch (Arbetsförmedlingen) | Sweden                                      | None needed in a test              | Ads under CC0                                                                    | `jobtech.ts`; times converted from Swedish local time                                                                                                |
| Recruitee                              | Per employer (common in NL and Europe)      | None                               | Not stated                                                                       | `recruitee.ts`; from the reference                                                                                                                   |
| Workable                               | Per employer                                | None                               | Not stated                                                                       | `workable.ts`; from the reference                                                                                                                    |
| SmartRecruiters                        | Per employer (large European employers)     | None for public postings           | Not stated; 10 requests a second per credential                                  | `smartrecruiters.ts`; one detail call per new posting, at most 20 per read; shape checked live                                                       |
| Personio                               | Per employer (common in Germany and Europe) | None                               | Not stated                                                                       | `personio.ts`; read as XML (`listings/xml.ts`); shape checked against Personio's own feed                                                            |
| NAV pam-stilling-feed                  | Norway                                      | Production token from NAV by email | Free; republishing allowed; remove inactive ads at once; apply via the source    | `nav.ts`; a change log read from 12 hours back, ads fetched one by one (20 a read), contact details never read; shapes checked with NAV's test token |
| Le Forem open data                     | Wallonia (Belgium)                          | None                               | CC BY-SA 4.0; anonymous daily cap on the portal                                  | `le-forem.ts`; from the dataset metadata (records were rate limited); no job text                                                                    |
| NHS Jobs Self-Serve XML                | England and Wales                           | None                               | Not found for third-party products                                               | `nhs-jobs.ts`; shape checked live; 10 a page; adverts close on their closing date                                                                    |
| Jooble                                 | UK and 25 European country sites            | One key per country                | API terms not stated; site terms forbid republishing without written permission  | `jooble.ts`; POST search, key in the URL path; from the docs only                                                                                    |

Built earlier: Reed (UK), Adzuna (UK and Europe), Arbeitnow (Germany and Europe), Himalayas, Greenhouse, Lever, Ashby.

## Recorded, not built

| Source                              | Why not yet                                                                |
| ----------------------------------- | -------------------------------------------------------------------------- |
| France Travail                      | Restricted access, currently not exposed while reuse terms are reviewed    |
| EURES                               | Members and partners only                                                  |
| Careerjet                           | Live per-user search only (user IP and browser sent), no storing as a feed |
| Teamtailor, JOIN, Homerun, Pinpoint | Need a key each employer creates; possible later as an employer opt-in     |

## No public route found

Civil Service Jobs (bot check on the site), DWP Find a job (read API not listed), NHS Scotland, Prospects,
Gradcracker, TARGETjobs, Bright Network, RateMyPlacement, StepStone, Totaljobs, Indeed (publisher API retired),
Welcome to the Jungle, AMS (Austria), Jobnet (Denmark), UWV werk.nl (Netherlands: no API planned), SEPE (Spain), Jobs
Ireland, VDAB (contract after evaluation). Remotive and We Work Remotely forbid passing jobs to other sites or storing
them. LadderLoop does not scrape any of these (D-003).

## UK visa data worth adding later

The Skilled Worker going rates, eligible occupations and Immigration Salary List are on gov.uk as HTML tables only
(OGL v3.0), with no CSV. An importer could read the saved pages the way the sponsor importer reads saved HTML.
