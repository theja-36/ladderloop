# LadderLoop: master plan (v6)

Written 2026-12-04 on the owner's instruction: "finish the whole product, decide everything yourself". Each decision
below has a one-line reason. Decisions that change an earlier rule are recorded in `docs/decisions.md` (D-076 to
D-080).

## What the owner wants

A student or early-career person gives a basic resume and a few details. LadderLoop then does the work: finds real
jobs (full-time, part-time, internships, visa-sponsoring employers), warns about fake postings, tailors the resume and
letter per job, coaches the LinkedIn profile, and tells the person the moment a matching job appears. The person only
says "I want this / I don't want that / change this". The resume editor is advanced and country-aware. The product is
named **LadderLoop**. The look is comic, minimal and premium.

## Decisions

| #     | Decision                                                                                                                                                                                                                                                                                                                                                                                                                                 | Why                                                                                                                                                                                                  |
| ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D-076 | The product is named **LadderLoop** (`APP_NAME` in `packages/utils/src/brand.ts`). The mark is a ladder bent into a loop.                                                                                                                                                                                                                                                                                                                | Owner's choice.                                                                                                                                                                                      |
| D-077 | **Autopilot = prepare everything, one tap to send.** It finds, scores, tailors and fills a complete application packet in the background and queues it as "Ready to send". The person approves a packet (or a batch) with one tap. Final submission stays a person's action, on the employer's site or from their own mailbox.                                                                                                           | Job boards and LinkedIn ban bots and suspend accounts; many forms need CAPTCHA or sensitive answers; a wrong auto-answer (visa, authorisation) can cost an offer. D-003, D-008, D-035 stay in force. |
| D-078 | **LinkedIn is coached, never operated.** The person pastes text or uploads their LinkedIn data export; LadderLoop scores it, rewrites each section as proposals, and keeps it consistent with the resume. No login, no scraping, no posting.                                                                                                                                                                                             | LinkedIn's terms forbid automation; D-003.                                                                                                                                                           |
| D-079 | **Fake-job screening on every listing**, shown as a clear label (Looks genuine / Check first / Likely fake) with the reasons. Signals: no named employer or domain mismatch, fee or payment requests, messaging-app contact, too-good pay, vague duties, free-mail contact, copy found under several names, employer not on a registry, posting age.                                                                                     | Owner's requirement. Reasons are shown so the person can judge; the system never says "guaranteed safe".                                                                                             |
| D-080 | **Job coverage comes from licensed or open sources only**: public ATS board APIs (Greenhouse, Lever, Ashby) for employers that opt in or whose terms allow it, government feeds (USAJOBS, UK Find a job where licensed), UK Register of Licensed Sponsors and US DOL H-1B disclosure data for visa sponsorship, Himalayas and Adzuna under licence, plus the person's own pasted links. No scraping of LinkedIn, Indeed or other boards. | Legal and account-safety; E-1 and E-2 in `external-dependencies.md`.                                                                                                                                 |
| D-081 | **The interface is comic + minimal + premium**: warm off-white paper, near-black ink outlines, flat offset "sticker" shadows, one yellow accent, rounded corners, Bricolage Grotesque headlines and Figtree text, small speech-bubble and burst shapes for moments. The watercolour desk painting and the pastel doodles are retired. Supersedes D-075.                                                                                  | Owner found the watercolour look "too artistic, not good to look at".                                                                                                                                |

## Build order

1. Rename and brand (done in this pass: text, constant, locale catalogs, PWA and share images are next).
2. New look (D-081): tokens, buttons, cards, stamp replaced by a ladder-loop mark, Today and sign-in first.
3. Fake-job screening engine, used by Discover, saved searches and the queue (D-079).
4. Sponsor register data (UK and US) and the "sponsors visas" filter, by part-time, full-time, internship, country.
5. Instant alerts for new matches: in-app and email now; push when the owner supplies a provider.
6. Autopilot queue: tailored packet per match, "Ready to send" inbox, each packet approved on its own (D-077, D-082).
7. LinkedIn coach (D-078): section scores, rewrite proposals, consistency with the resume.
8. Resume editor upgrades: country formats (US one page no photo, UK CV, DE Lebenslauf, India, UAE, Canada), regional section
   names, ATS check per market.
9. Integrations and credentials: see `external-dependencies.md` (updated: names, keys and where to put them).

## What only the owner can supply

An AI provider key and spend cap; written permission or API keys for each job source; a payment provider; a domain,
hosting, email delivery; legal review. None of these is faked. Each is a named, empty setting with a checklist in
`docs/external-dependencies.md`, so nothing needs code changes when the keys arrive.

## Status, 2026-12-04 (after the audit pass)

| Step                 | State                                                                                                                                                                                            |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1 Rename             | Done in the interface, server pages, emails, catalogs and PWA. Mobile still carries the upstream identity (owner decision)                                                                       |
| 2 Look               | Done on the web (D-081). Mobile still has the superseded "morning post" look                                                                                                                     |
| 3 Fake-job screening | Built on every Discover row, instant alerts, digests and autopilot. Missing signals: domain mismatch, too-good pay, vague duties, the same text under several employers, employer on no registry |
| 4 Sponsor data       | UK importer and filter built; no real file imported (E-9). US DOL importer not built (the file is xlsx)                                                                                          |
| 5 Instant alerts     | Built: in-app and email (email off until SMTP). Push waits for a provider                                                                                                                        |
| 6 Autopilot          | Built, web and API. No mobile screens                                                                                                                                                            |
| 7 LinkedIn coach     | Built, web and API. No browser journey yet                                                                                                                                                       |
| 8 Resume markets     | Engine and the editor's Market tab built. Not saved per resume; messages English only; "ATS check per market" not built; no local reviewer has checked any rule                                  |
| 9 Credentials        | Checklist in `../external-dependencies.md` ("Where each setting goes")                                                                                                                           |
