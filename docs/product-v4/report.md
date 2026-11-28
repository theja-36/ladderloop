# Product-v4 report: competitor parity

**2026-11-27.** lol has **23 features at Yes, 5 at Part, 0 at No**, from 7 / 16 / 5 at the start. **None is
live-verified**: no real job source, language model, email account, GitHub reader, host, organisation or expert has been
used. Evidence paths and tests for every row are in `feature-parity-matrix.md`; test results are in `verification.md`.

"Rivals" is how many of the seven competitors state the feature on their homepage, from your matrix. Those are their
claims. None of their products was used.

## Parity matrix

| #   | Feature                        | Rivals | Start | Now      | Live-verified |
| --- | ------------------------------ | ------ | ----- | -------- | ------------- |
| 1   | Resume builder / editor        | 6      | Yes   | Yes      | No live part  |
| 2   | AI tailoring to a job          | 6      | Part  | Yes      | AI path: no   |
| 3   | ATS / match score              | 5      | Part  | Yes      | No            |
| 4   | Cover-letter generator         | 5      | Part  | Yes      | AI path: no   |
| 5   | Application tracker            | 6      | Yes   | Yes      | No live part  |
| 6   | Save-from-page extension       | 5      | Yes   | Yes      | No (no store) |
| 7   | Application form autofill      | 5      | No    | Yes      | No            |
| 8   | Bulk auto-submit               | 1      | No    | **Part** | No            |
| 9   | Own live job discovery         | 4      | Part  | **Part** | No            |
| 10  | Ghost-job / quality signals    | 1      | Part  | Yes      | No            |
| 11  | Referrals / contact tracking   | 5      | Part  | Yes      | No live part  |
| 12  | Outreach email drafting        | 1      | Yes   | Yes      | No (no send)  |
| 13  | Inbox-based status tracking    | 1      | Part  | Yes      | Mailbox: no   |
| 14  | LinkedIn optimise / import     | 2      | Part  | Yes      | Not connected |
| 15  | Interview prep / practice      | 4      | Part  | Yes      | AI path: no   |
| 16  | AI assistant / copilot chat    | 3      | Part  | Yes      | Open chat: no |
| 17  | Portfolio site from resume     | 1      | Yes   | Yes      | Not hosted    |
| 18  | GitHub project analysis        | 1      | Part  | Yes      | Reader off    |
| 19  | Multi-language resume (30+)    | 1      | Part  | Yes      | No            |
| 20  | Skill-gap analysis             | 1      | Part  | Yes      | AI path: no   |
| 21  | Salary / offer tools           | 1      | Yes   | Yes      | No live part  |
| 22  | Sponsorship evidence           | 0      | Part  | Yes      | No register   |
| 23  | Student-first onboarding       | 0      | Yes   | Yes      | No live part  |
| 24  | Local-only AI / spend cap      | 0      | Part  | **Part** | No            |
| 25  | Assistant integration (MCP)    | 1      | Part  | Yes      | No            |
| 26  | Native mobile app              | 1      | No    | **Part** | No            |
| 27  | Org / B2B plans                | 2      | No    | Yes      | No            |
| 28  | Expert human review / coaching | 2      | No    | **Part** | No            |

Read two of the Yes rows narrowly. Row 16 without a model answers English questions on five topics from your records; it
is not open chat. Row 27 is team workspaces; no plan can be bought.

## The five rows still at Part

| Row | What works                                           | What is missing                                     | Whose move      |
| --- | ---------------------------------------------------- | --------------------------------------------------- | --------------- |
| 8   | A queue with approval, limits, pause and a log       | Submitting. No destination permits it               | Third parties   |
| 9   | Registry, five parsers, scheduler, dedupe, closing   | Real listings. No source is approved                | You, in writing |
| 24  | Local-only mode, caps, health check, cost report     | A local model installed and evaluated               | You (O-17)      |
| 26  | An installable web app with an offline page          | A native app. `apps/mobile` is upstream and unbuilt | You (O-25)      |
| 28  | Ask, assign, comment, approve, deliver inside a team | Experts. lol has none and supplies nobody to review | You (O-24)      |

The plan for these five, with gates and what earns each Yes, is `part-to-yes.md`.

**Fixed after this report's checks:** a refused or failed session check on page load now shows a message with a retry
button instead of an endless spinner (`verification.md`).

## Where lol goes further than the matrix shows rivals stating

This compares lol's tested behaviour with homepage statements only. It does not show that a rival lacks these.

- **Sponsorship evidence, student-first multi-country onboarding, local-only AI with a spend cap:** no rival states them.
- **Tailoring and letters work without a model**, from facts you confirmed, with before and after and accept or reject.
- **Posting checks give reasons**, with no scam or ghost verdict and no eligibility judgement.
- **Autofill shows every field first**, refuses sensitive questions and never submits.
- **Application updates without mailbox access:** paste or open a saved message, then confirm.
- **Assistant access (MCP) has limits you set:** per-tool approval, redacted contacts, a call log.
- **Added beyond the matrix:** download of deadlines and follow-up dates for your calendar, private offer negotiation
  notes. The scoring of other ideas, including rejected ones, is in `leadership.md`.

## Tested against fixtures only, or not at all live

- **Fixtures or stand-ins only:** job source parsers, Gmail reader, GitHub reader, local model evaluation, inbox rules
  (synthetic mail), ATS labelled set.
- **Read-only dry run:** autofill field matching on one public Greenhouse, Lever and Ashby posting. No form was filled.
- **Never exercised:** any language model, sending email, submitting an application, hosting, billing, a physical phone,
  a third-party MCP client, a real organisation.

## Checks

On the final code: 12 of 12 integrated steps pass (6,972 package tests, 9 skipped; build; Chromium 106 passed, 12
skipped), WebKit 105 passed and 13 skipped, sample-listing journeys pass in both engines, and the two real-extension
journeys pass. The font-mirror journey was not run. Details and what failed first: `verification.md`.

## What needs you

Full list: `../product-v2/owner-actions.md`. New or newly pressing:

- **Before any push (O-22):** see `automation-triggers.md`. Only CI tests still start on their own.
- **Committed locally only (O-23).** `main` has no remote; nothing is pushed.
- Model (O-17), AI spend (O-18), helper distribution (O-19), reviewers (O-24), native app (O-25), Gmail (O-26),
  submission permission (O-27), and written approval for job sources.

## Remaining defects and limits

- Posting checks, records answers, the STAR check and the sensitive-question list are English keyword rules.
- The helper blocks its own submit clicks, not a page script that calls `form.submit()`.
- MCP approval is per tool, not per call, and does not cover the REST API. Existing full-access connections can no
  longer change, delete or publish until you allow it.
- Teams: deleting the owner's account deletes their teams; contact details typed into body text are copied into a
  review; no comment moderation; no notifications.
- Skill matching is word matching and can miss or over-report.
- No screen-reader pass, no user testing, and the visual design has not been judged by anyone but its author.

## Review it

http://localhost:3100 on this machine. Steps: `review-walkthrough.md`. Screenshots: `screens/`.
