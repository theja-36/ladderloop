# Product v2: acceptance reconciliation (corrected 2026-11-19)

An earlier version of this document, and the review message built on it, said too much was complete and named one
barrier ("no live job source is approved") where there are several. This version separates five layers and does not use a
general "complete" for anything that has a deferred or unavailable part. Method: each journey is judged from code and
tests, not from a settings panel or a backend table.

## The five layers

| Layer                                    | What it means here                                      | State today                                                                                                                                                                                                                                                                                             |
| ---------------------------------------- | ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **1. Implemented user experience**       | A person can do it from the interface                   | Built for all eleven journeys, except where layer 4 says otherwise                                                                                                                                                                                                                                      |
| **2. Fixture and synthetic validation**  | Tested against made-up data, stubs or constructed files | Everything that has tests: parsing and alignment rubrics (14 constructed PDFs), source adapters (recorded-shape fixtures), polling, de-duplication, sponsorship evidence, digest generation (local outbox), the AI paths (stubbed model), the profile and LinkedIn consistency check (synthetic export) |
| **3. Verified live integrations**        | Checked against the real external system                | **None.** No live job source has been read, no live model has been called, no email has left this machine, no real sponsor register is loaded, nothing has touched LinkedIn, nothing is deployed                                                                                                        |
| **4. Unavailable capabilities**          | Deliberately absent or not built                        | Automatic application submission; any send to an employer, including follow-ups; any LinkedIn connection; applicant counts (no source supplies them); a combined resume "score"; per-employer ATS simulation                                                                                            |
| **5. Production operating requirements** | What must exist before real users rely on it            | An approved and configured job source; a deployed scheduler and worker with `CRON_SECRET`; an email provider and approval to send; a model provider and budget; imported sponsor registers; backups, monitoring and a deployment target; legal review of sponsorship and registration wording           |

The separate gaps that stop real use are therefore all of these, not only the first: no live source (layers 3 and 5),
live AI unvalidated (3), monitoring not deployed (5), email delivery not enabled (3 and 5), sponsor data only samples
(3 and 5), and automatic submission absent by decision (4).

Four statuses are used for each part of a journey below:

- **Verified**: implemented, with the named test or browser check (against synthetic data unless stated).
- **Unverified**: implemented, but not covered by an automated or recorded check.
- **Missing, local**: not built, and could be built here without anyone's approval.
- **Blocked**: needs a named external dependency (owner decision, licence, credential, deployment).

"Sample data" means the labelled, made-up listings (`FLAG_ENABLE_SAMPLE_LISTINGS`) and sample register rows. **Every
listing and sponsor record a person can see today is a labelled sample.** Test and run results, and which revision each
covers, are in `verification.md`.

## Original expectations, marked one by one

| Expectation                                | State                                               | Detail                                                                                                                                                                                                                                                                                                                                                                                            |
| ------------------------------------------ | --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Automated application submission           | **Absent.** Approval ledger deferred (D-037)        | No code path submits to an employer; a guard test fails if one appears. Needs a verified integration and the exact-payload approval and audit mechanism first (`external-actions-and-approval.md`)                                                                                                                                                                                                |
| Employer follow-up sends                   | **Absent**                                          | A follow-up is a date and a reminder to the person. Nothing is sent to an employer, and it would need the same approval mechanism and separate approval                                                                                                                                                                                                                                           |
| LinkedIn API connection                    | **Absent.** Provided-data tools are not a connector | The capability page, export import and consistency check work only on files or text the person provides. Nothing reads, posts to or connects with LinkedIn. Partner products are O-10                                                                                                                                                                                                             |
| ATS scoring                                | **Two measured checks, neither an ATS score**       | `lol-pdf-parse` v1 asks whether software can recover the words in reading order (findings plus a 0 to 100 integer valid only inside that rubric). `lol-jd-terms` v1 compares terms in a pasted posting with the resume text, lexically. Validated on 14 PDFs we constructed. No evidence about any employer's system exists and none is claimed. No combined score. No OCR. See `ats-analysis.md` |
| Applicant counts                           | **Unavailable**                                     | A nullable field and the copy "Applicant count unavailable." exist. No source we can use supplies one, so none is shown                                                                                                                                                                                                                                                                           |
| Continuous discovery                       | **Not operational**                                 | Polling, leases, backoff, de-duplication and expiry are built and tested on fixtures. Nothing runs continuously until a deployment, worker, `CRON_SECRET` and an approved source exist                                                                                                                                                                                                            |
| Live AI tailoring, drafts, parsing quality | **Unvalidated**                                     | Everything that calls a model has been exercised with a stub only. Quality, cost and refusal behaviour of a live model are unmeasured                                                                                                                                                                                                                                                             |
| Email digests                              | **Built; delivery disabled**                        | Generation, opt-in, one a day, unsubscribe and a local outbox are tested. Default mode `off`; sending needs your approval and credentials                                                                                                                                                                                                                                                         |
| Sponsorship data                           | **Mechanism only**                                  | Four separate states and a register importer exist. No licensed register has been imported                                                                                                                                                                                                                                                                                                        |

## Summary by journey

"Live-verified" is "none" in every row; it is left out of the columns for that reason.

| #   | Journey                                         | Implemented experience                                        | Synthetic validation                                                               | Not available or blocked                                                     |
| --- | ----------------------------------------------- | ------------------------------------------------------------- | ---------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| 1   | Guided onboarding                               | Ten skippable questions, summary, resume step                 | Logic, e2e of the whole flow, resume facts review, unsupported and damaged files   | Screen-reader pass                                                           |
| 2   | Redesigned UI, responsive navigation            | New navigation and design system                              | axe on 21 screens, keyboard walk, phone width                                      | Your judgement of the result; real devices and assistive technology          |
| 3   | Personalised Discover, filters                  | Landing from the person's own answers, full filter set        | Filter and service tests, browser journey                                          | Any live data to personalise over                                            |
| 4   | Saved searches, monitoring                      | Saved searches, in-app digests, opt-in email                  | Polling, backoff, pause and resume, digest outbox                                  | Nothing runs continuously; no email sent                                     |
| 5   | Coverage, provenance, freshness, de-duplication | "What's covered", provenance on each listing, operator pause  | Adapters on fixtures, lifecycle and de-duplication tests, operator browser journey | Zero live sources                                                            |
| 6   | Sponsorship evidence                            | Four states, filters, evidence quoted                         | Evidence text tests, register import                                               | Live registers; legal wording review                                         |
| 7   | Job-specific resume and cover letter            | Start from a listing, Fit, proposals accepted one by one      | Proposal and immutability tests, stub model                                        | Live-model quality                                                           |
| 8   | Parsing and alignment checks                    | Explained findings, two rubrics                               | 14 constructed PDFs                                                                | Any real-world or per-employer validation; no OCR                            |
| 9   | Manual and assisted applications                | Packet, answers, record of what the person sent themselves    | Journey and intake tests                                                           | **Automatic submission absent**                                              |
| 10  | History, interviews, offers, follow-ups         | Timeline, interviews, `.ics`, offers, reminders to the person | Lane, interview, offer and schedule tests                                          | **Sends to employers absent**; reminders need a deployed scheduler and email |
| 11  | LinkedIn                                        | Capability page, export import, consistency check             | Importer and consistency tests                                                     | **No connection or API**; partner access (O-10)                              |

## 1. Student-first guided onboarding

| Part                                                                                                                                                                                      | Status                                                                                | Evidence                                                                       |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Ten skippable questions, stored step, resume where left off, offered once                                                                                                                 | Verified                                                                              | `apps/web/src/features/onboarding/setup.test.ts`                               |
| Unknown is never "no"; empty profile reports unanswered                                                                                                                                   | Verified                                                                              | same file ("reports an empty profile as unanswered everywhere, never as 'no'") |
| New account is sent to the welcome flow; "Skip setup for now" reaches Discover                                                                                                            | Verified                                                                              | `tests/e2e/specs/auth.spec.ts`, `discover.spec.ts`                             |
| Answering every question reaches a summary, and Discover then names what it is matching on                                                                                                | Verified                                                                              | `discover.spec.ts` "the welcome questions can be answered end to end…"         |
| Axe on the welcome screen and a keyboard walk                                                                                                                                             | Verified                                                                              | `accessibility-extended.spec.ts` (`welcome`)                                   |
| Resume step: facts pulled from a resume are reviewed, one corrected, one left out, saved, and still there after reload; step persists across reload                                       | Verified (deterministic, no AI)                                                       | `tests/e2e/specs/onboarding-resume.spec.ts`                                    |
| Resume step: unsupported file refused with a reason; Word file says it is not read when no AI connection exists; damaged PDF fails visibly and creates nothing; no resume to read says so | Verified                                                                              | same file                                                                      |
| Quality of a live model reading a resume                                                                                                                                                  | Blocked: no provider approved. **Not verified**; the facts review above uses no model |                                                                                |
| Real screen-reader pass (V-13)                                                                                                                                                            | Blocked on a person with a screen reader                                              | Axe and keyboard only                                                          |

## 2. Premium redesigned UI and responsive navigation

| Part                                                                                             | Status     | Evidence                                                                                            |
| ------------------------------------------------------------------------------------------------ | ---------- | --------------------------------------------------------------------------------------------------- |
| One design system documented; primary navigation Discover, Applications, Documents, Plan, Career | Verified   | `design-system.md`; app shell                                                                       |
| No serious or critical axe findings on the major screens, no keyboard traps                      | Verified   | `accessibility-extended.spec.ts` (21 screens including Discover, LinkedIn, LinkedIn check, welcome) |
| Phone-width screens do not scroll sideways                                                       | Verified   | `accessibility-extended.spec.ts` "the major screens fit a phone-width screen…"                      |
| Whether it looks premium and calm                                                                | Unverified | A judgement; the review environment lets the owner decide                                           |
| Real devices, real assistive technology                                                          | Blocked    | Not available to this work                                                                          |

## 3. Personalised Discover and advanced filters

| Part                                                                                                                                                                                                                       | Status   | Evidence                                                           |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | ------------------------------------------------------------------ |
| Landing is built from the person's own answers, never guessed from the resume                                                                                                                                              | Verified | `service.integration.test.ts`; `discover.spec.ts` ("Matching on:") |
| Filters: roles, level, skills, countries and cities with radius, arrangement, type, pay (only like-for-like), sponsorship, posting age, deadline, internship duration and start, employer, excludes, tri-state for unknown | Verified | `filter.test.ts`, `service.integration.test.ts`                    |
| "Why matched" and named gaps, no score                                                                                                                                                                                     | Verified | `explain.ts`; `discover.spec.ts` ("There is no score.")            |
| Personalisation over live listings                                                                                                                                                                                         | Blocked  | No approved source (O-1, O-2)                                      |

## 4. Saved searches and durable monitoring

| Part                                                                                | Status                         | Evidence                                                                 |
| ----------------------------------------------------------------------------------- | ------------------------------ | ------------------------------------------------------------------------ |
| Save, rename, pause, delete, digest cadence per search; apply a saved search        | Verified                       | `service.integration.test.ts`                                            |
| One in-app digest per window; none for paused or sample-only matches                | Verified                       | `poll.integration.test.ts`                                               |
| Opt-in email digest, one a day, retries, unsubscribe, local outbox transport        | Verified locally               | `digest-email.md`; delivery itself is **blocked** on O-4                 |
| Polling with leases, backoff, bounded retries, pause and resume (future reads only) | Verified on synthetic fixtures | `poll.integration.test.ts`, `source-pause-resume.md`                     |
| Running continuously ("24/7")                                                       | Blocked                        | Needs a deployment, `CRON_SECRET`, a worker (O-7) and an approved source |

## 5. Source coverage, provenance, freshness, deduplication

| Part                                                                                           | Status                                                                                                           | Evidence                                           |
| ---------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| Three gates before any read (registry permission, adapter, operator switch)                    | Verified                                                                                                         | `adapters.test.ts`, `poll.integration.test.ts`     |
| Provenance (source, link, first seen, last checked) on every listing; many sources per listing | Verified                                                                                                         | `service.integration.test.ts`, `lifecycle.test.ts` |
| Expiry and closed detection; freshness labels                                                  | Verified                                                                                                         | `lifecycle.test.ts`                                |
| Deduplication with provenance                                                                  | Verified                                                                                                         | `poll.integration.test.ts`                         |
| "What's covered" says plainly when nothing is covered                                          | Verified                                                                                                         | `discover.spec.ts` (flag off)                      |
| Actual coverage                                                                                | **Zero live sources.** Blocked on O-1 (Greenhouse, Lever, Ashby written authorisation), O-2 (aggregator licence) |

## 6. Sponsorship evidence and unknown-data handling

| Part                                                                                        | Status   | Evidence                                                                     |
| ------------------------------------------------------------------------------------------- | -------- | ---------------------------------------------------------------------------- |
| Four separate states (offers, on a register, does not refuse, unknown); unknown is not "no" | Verified | `text.test.ts`, `filter.test.ts`                                             |
| Register import CLI, atomic replace, refuses empty files                                    | Verified | `register-import.test.ts`                                                    |
| Copy says evidence, not an immigration decision                                             | Verified | `discover.spec.ts` / filter panel text                                       |
| Live registers (UK, NL, others)                                                             | Blocked  | Owner downloads and confirms the licence (O-6, O-11); only sample rows exist |
| Legal wording review                                                                        | Blocked  | O-8                                                                          |

## 7. Job-specific resume and cover-letter preparation

| Part                                                                                              | Status   | Evidence                                                                                                        |
| ------------------------------------------------------------------------------------------------- | -------- | --------------------------------------------------------------------------------------------------------------- |
| "Start an application" from a listing creates a `saved` application with provenance and opens Fit | Verified | `discover.spec.ts`                                                                                              |
| Tailoring is a set of proposals the person accepts or rejects one by one; nothing invented        | Verified | `packages/resume/src/proposals.test.ts`, `claims-evaluation.test.ts`, `applications/ai.test.ts` (stubbed model) |
| A version sent with an application never changes or disappears (D-007)                            | Verified | `journey.integration.test.ts` ("keeps what was sent while the resume moves on…"), `trash.integration.test.ts`   |
| Cover letter lineage and editor                                                                   | Verified | `apps/web/src/features/letters/*.test.*`, axe on `letter-editor`                                                |
| Quality with a live model                                                                         | Blocked  | No provider or budget approved (O-5); stub only                                                                 |

## 8. Explained document parsing and job-alignment checks

| Part                                                                                                        | Status   | Evidence                                           |
| ----------------------------------------------------------------------------------------------------------- | -------- | -------------------------------------------------- |
| Parsing check (`lol-pdf-parse` v1) and keyword alignment (`lol-jd-terms` v1) kept separate, never one score | Verified | `packages/resume/src/ats-pdf/*`, `ats-analysis.md` |
| Each finding explained, uncertainty stated, rubric version shown                                            | Verified | same                                               |
| "Plain layout" wording instead of "ATS-safe"                                                                | Verified | D-038                                              |
| Validated on real employers' systems                                                                        | Blocked  | None exists; fixtures are synthetic only           |

## 9. Manual and assisted application workflow

| Part                                                                                                                   | Status                                                                                                                                                | Evidence                                                                     |
| ---------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| Packet and answers prepared in the application workspace; the person submits on the employer's own page and records it | Verified                                                                                                                                              | `packet-router.test.ts`, `journey.integration.test.ts`, `job-intake.spec.ts` |
| Duplicate warning without blocking; another account sees none                                                          | Verified                                                                                                                                              | `intake.integration.test.ts`, `job-intake.spec.ts`                           |
| Submission by lol, or any follow-up send to an employer                                                                | **Absent on purpose**; blocked on a verified integration plus the approval ledger. See `external-actions-and-approval.md`; the guard test enforces it |

## 10. Application history, interviews, offers, follow-ups

| Part                                                 | Status                               | Evidence                                                                                                                           |
| ---------------------------------------------------- | ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------- |
| Stage history with lanes, undo, bulk moves, timeline | Verified                             | `lanes.integration.test.ts`, `applications-keyboard-triage.spec.ts`                                                                |
| Interviews, calendar and `.ics` export               | Verified                             | `interviews.test.ts`, `ics.test.ts`, `calendar.test.ts`                                                                            |
| Offers comparison and debrief screens                | Verified                             | `apps/web/src/features/career/offer-compare.test.ts`, `career/service.integration.test.ts`; axe on `offers`, `application-debrief` |
| Follow-up as a date and a reminder to the person     | Verified (records and schedule rows) | `lanes.integration.test.ts`, `career/service.integration.test.ts`, `career/jobs.integration.test.ts`, `career/scheduling.test.ts`  |
| Reminders actually arriving                          | Blocked                              | Needs a deployed scheduler and email provider (O-4, O-7)                                                                           |

## 11. LinkedIn-related functionality within verified access

| Part                                                                                | Status                                               | Evidence                                                    |
| ----------------------------------------------------------------------------------- | ---------------------------------------------------- | ----------------------------------------------------------- |
| Capability page that states plainly what is and is not possible                     | Verified                                             | axe on `linkedin`; D-030, D-035                             |
| Import from the person's own data export                                            | Verified                                             | `packages/import/src/linkedin.test.ts`                      |
| Resume-versus-LinkedIn consistency check from a user-provided export or pasted text | Verified                                             | `linkedin-consistency.md`; unit, importer and browser check |
| Reading, posting or connecting to LinkedIn                                          | Not built, by rule. Partner products would need O-10 |

## 12. Multi-market discovery and premium product (M1–M8), reconciled 2026-11-19

Results and the tree they cover are in `verification.md` ("Results for the current tree"). Browser results are **Chrome
only**; WebKit was not run on this tree.

| Part                                                                                                                                                                                                                             | Status                                         | Evidence                                                                                                                                      |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Guided onboarding redesign: sections with progress, "your search so far" panel, sticky phone footer                                                                                                                              | Verified (Chrome)                              | `discover.spec.ts` welcome flow, `accessibility-extended.spec.ts` at desktop and phone width, screenshot 01                                   |
| Plan: personalised "From Discover" briefing (counts, three matches, source and last-checked on each, sample label)                                                                                                               | Unverified by a dedicated test                 | Plan loads in the full browser suite; seen in screenshot 02. No spec asserts the briefing's content                                           |
| Discover redesign: toolbar, quick views, master-detail with sticky detail, filters sheet, phone bottom sheet                                                                                                                     | Verified (Chrome)                              | `discover.spec.ts`, `discover-preferences.spec.ts`, screenshots 03 to 06                                                                      |
| Job-specific document workspace: "Documents for this job" panel (which resume and letter version was sent, kept as sent)                                                                                                         | Unverified by a dedicated test                 | Workspace specs pass; seen in screenshot 08                                                                                                   |
| Application pipeline: stage summary tiles, list, board                                                                                                                                                                           | Unverified by a dedicated test                 | Applications specs pass; seen in screenshots 07 and 12. A phone defect (truncated stage labels, cramped filter) was found in review and fixed |
| Monitoring and notification preferences page (Settings → Alerts)                                                                                                                                                                 | Verified (Chrome)                              | `discover-preferences.spec.ts` (page says Follow sends no alerts), axe in `accessibility-extended.spec.ts`, screenshot 09                     |
| Follow, hide, not relevant (with and without a private reason), undo, clear, persistence after reload                                                                                                                            | Verified (Chrome)                              | `discover-preferences.spec.ts`; what each does: `discover-preferences.md`                                                                     |
| Those choices are private (second account sees none; list endpoint returns none)                                                                                                                                                 | Verified (Chrome)                              | `discover-preferences.spec.ts`; owner filter in `service.integration.test.ts`                                                                 |
| Keyboard and phone use of those controls; phone tab bar (five destinations, 44 px targets)                                                                                                                                       | Verified (Chrome)                              | `discover-preferences.spec.ts`, `phone-navigation.spec.ts`                                                                                    |
| Ingestion hardening: conditional requests and 304, host budgets, bounded retries and backoff, quarantine, run history and reason codes, lease against overlap, stale and closed handling, partial or failed reads delete nothing | Verified on **fixture servers and fakes only** | `ingestion-architecture.md` evidence table; `poll.integration.test.ts`                                                                        |
| The same behaviour against a real vendor endpoint                                                                                                                                                                                | **Not done**                                   | No live read has ever happened                                                                                                                |
| All-market live coverage                                                                                                                                                                                                         | **Zero. Not complete.**                        | Every listing shown is a labelled sample. Per-source blockers and owner decisions: `source-blockers.md`                                       |
| Follow-based alerts or background monitoring                                                                                                                                                                                     | **Absent by design**                           | Follow only reorders the person's own lists; the Alerts page says so                                                                          |

## Missing but locally executable

Both items previously listed here are now built and verified: the operator pause and resume browser journey
(`tests/e2e/specs/operator-sources.spec.ts`) and the onboarding resume step (`tests/e2e/specs/onboarding-resume.spec.ts`).
Nothing else material is left that can be done here without an owner decision, a credential or a deployment.

## Blocked on an external dependency (all of them)

O-1 first-source authorisation (which source depends on the choice; see `first-source-options.md`) · O-2 a licence only if the chosen source's own terms require one (Adzuna does; USAJOBS does not) · O-3 workflow service choice · O-4 email provider and approval to
send · O-5 model provider and budget · O-6 and O-11 register licence and import · O-7 deployment, worker and
`CRON_SECRET` · O-8 legal review of sponsorship and registration wording · O-9 unresearched sources · O-10 LinkedIn
partner products · a person with a screen reader (V-13).
