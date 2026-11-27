# USAJOBS: what is built, and what turns it on

Status 2026-11-19: **adapter built and fixture-tested; nothing is switched on.** The owner chose USAJOBS as the first
live source to pursue. That choice starts this work; it is not the written approval D-020 requires, so the registry entry
`usajobs` is still `unreviewed` and cannot fetch. No request has been made to USAJOBS by any part of this work, no key
exists, and nothing was run against the live API.

## What exists (verified by tests on synthetic fixtures only)

| Piece                      | Where                                                                    | What the tests show                                                                                                                                                                                                                                                                  |
| -------------------------- | ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Parser and request builder | `packages/api/src/features/listings/adapters/usajobs.ts`                 | Documented fields only; announcements without an id, title or https link are skipped; pay kept as published (annual and hourly only, USD, never converted); "who may apply" quoted as the announcement words it; no eligibility inference; applicant count always null               |
| Synthetic fixture          | `adapters/fixtures/usajobs.json`                                         | Invented employers, example.test links. **Shaped after the documented field names (read 2026-11-19), not recorded from the live API**                                                                                                                                                |
| Registry entry             | `packages/schema/src/job-sources.ts` (`usajobs`, kind `government-feed`) | `unreviewed`, with the terms evidence and restrictions recorded; still refused by `canFetchFrom`                                                                                                                                                                                     |
| Poll integration           | `poll.ts`                                                                | Reads nothing while unreviewed; nothing when approved but credentials are missing (skipped `not-configured`, no failure counted); an unknown query name pauses the source; headers carry the key and contact address; an incomplete read (more results than one page) closes nothing |
| Credentials                | `USAJOBS_API_KEY`, `USAJOBS_CONTACT_EMAIL` (server env, optional)        | Used only inside the poller and only after the three gates pass; not stored in the database, not logged                                                                                                                                                                              |

Query names ("boards") are `student` and `graduates`: one documented `HiringPath` value each, so no unverified
multi-value syntax is relied on. Page size is 500 with page 1 only; if USAJOBS reports more results than were returned, the
read is marked incomplete and **no listing is closed** (it can only add and update). Paging is not built.

## What still has to be true before a live read

Owner actions, in order (nothing here is done for you, and nothing is bought: the key is free per the terms page):

1. Request a key on the USAJOBS developer site under a **role address you control**, because that address is sent in every
   request's `User-Agent`. Read the terms yourself.
2. Put the key and address in the deployment's secret store as `USAJOBS_API_KEY` and `USAJOBS_CONTACT_EMAIL`. Do not paste the key into chat.
3. Tell us in writing to approve source `usajobs` for ingestion and display. We then fill `status: "permitted"`, `scope`,
   `authorizedBy` and `authorizedOn` with your name and the date, and nothing before.
4. Register the boards (`student`, `graduates`) and turn `FLAG_ENABLE_JOB_SOURCE_FETCH` on in the deployment, with the
   scheduler (`CRON_SECRET`) running.
5. **Compare one real response with the fixture** (field names, `RateIntervalCode`, `ApplicationCloseDate` format,
   `WhoMayApply`, `PositionLocation`) and fix the adapter where they differ. Until this is done the parser is unverified
   against the real API and `VERIFIED_JOB_SOURCES` stays empty.

## Limits that stay true after activation

- US federal announcements only; many are limited to US citizens. lol shows the announcement's own "who may apply" and
  never decides eligibility. Little help to a student who needs employer sponsorship.
- lol reads; the person applies on USAJOBS. No copy may say an application was submitted to USAJOBS or an agency.
- Request-rate limits are not stated by USAJOBS; polling stays conservative (minimum 15 minutes by the registry
  function, default 6 hours) and honours backoff.
- Location: only the first listed place is parsed; country is set only when the text names one. Overseas or multi-location
  announcements may have no country filter match.
- Not built: paging beyond 500 results, closing announcements that left the feed when a read is incomplete, announcement
  text beyond the summary and qualification summary.
