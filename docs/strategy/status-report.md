# Status after the strategy pass

Date **2026-11-27**. Uncommitted working tree. Nothing was committed, pushed, bought, deployed, applied or emailed, and no
live job source was switched on.

## 1. Built and verified locally

Real PostgreSQL, real browser, production build, synthetic accounts.

| Area                         | What a person can do                                                                        | Detail                                               |
| ---------------------------- | ------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| Competitor study             | 52 products with evidence links and dates; vendor claims marked unverified                  | `competitor-study.md`, `competitors.json`            |
| Backlog and automation model | Scored items; manual, assisted and approval-based levels                                    | `gap-analysis-and-backlog.md`, `automation-model.md` |
| AI controls                  | Local-only mode, monthly cap, token counts, per-task time limits, honest unavailable states | `ai-architecture.md`, D-045, D-046                   |
| Described search             | A sentence becomes filters read back first, with undo                                       | word rules                                           |
| Guide and readiness          | Next step on Plan; "Before you apply" on a saved job; set aside and bring back              | `guide-and-readiness.md`, D-047                      |
| Save from a page             | Renamed capture-only helper; real-extension browser test passed                             | `../integration-policy.md`                           |
| Source health                | Stale-open and closed counts per source                                                     | coverage panel                                       |
| Evaluation harness           | 78 synthetic cases with known failures pinned                                               | `evaluation-report.md`                               |
| Phone layout                 | Plan listing titles no longer squeezed                                                      | `../product-v2/screens/strategy`                     |

Final tree: all 12 verification steps pass; Chromium 80 passed and 10 skipped; WebKit 79 passed, 1 failed (an
intermittent contrast report on Career that passed alone), 10 skipped. Detail: `../product-v2/verification.md`.

On a phone, the job page shows "Before you apply" below the work list.

**Not redesigned:** Documents, Career, most Settings pages and the résumé builder. Onboarding, Plan, Discover, the job
page, pipeline, alerts and phone navigation were.

## 2. Fixture or synthetic only

| Area                                              | What the evidence is                                                                                            |
| ------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Ingestion, closing, stale handling                | Built fixtures. No real source has been read                                                                    |
| Sponsorship                                       | Wording rules on written sentences; a made-up register                                                          |
| Parsing, ATS checks, matching, truthfulness check | Written cases: 69 of 78 pass after fixing the cases that drove the fixes, so it says nothing about unseen input |
| AI routing, caps, metering, local query path      | Fake model servers                                                                                              |
| Form-filling engine (not shipped, D-049)          | Synthetic forms                                                                                                 |

**The truthfulness check misses recombined facts** ("Mentored the finance team" passes). It is not proof that an edit is
true.

## 3. Live sources and live AI: unverified

- No job source is approved or switched on. Live coverage is zero.
- No model, local or paid, has been called. Ollama is not installed. Nothing here says any AI output is good.
- No email has been delivered.
- No real user has tried the guide, the onboarding or the redesign. No screen-reader pass has been done.

## 4. Gates that are yours

Full list with reasons: `../product-v2/owner-actions.md`. The ones that decide the next step:

| Decision                                                        | Ref       |
| --------------------------------------------------------------- | --------- |
| Approve a first live source in writing                          | O-1, O-13 |
| Approve installing Ollama and downloading two models            | O-17      |
| Approve a provider and a monthly AI budget; set prices and caps | O-5, O-18 |
| Review the capture helper; decide on store publishing           | O-19      |
| Legal review of sponsorship wording, terms and privacy          | O-8       |
| Hosting and email delivery                                      | O-4, O-7  |
| Judge the screens by eye                                        | O-16      |

## 5. Deployment and cost assumptions

Assumptions, not quotes; no price page was read and nothing was bought. Detail: `ai-architecture.md`.

| Item                                                   | Per month                       |
| ------------------------------------------------------ | ------------------------------- |
| App, database, Redis, storage, email, no AI            | about US$30–135                 |
| Optional always-on GPU server for a hosted local model | US$150–600                      |
| Paid AI per active person, by assumed model price      | about US$0.50, US$3.30 or US$11 |

Local tier sizing (not measured): a 3 B model needs about 3–4 GB and a 7–8 B model about 6–8 GB; the development machine
has 16 GB.

## Review environment

http://localhost:3100, this machine only. Demo sign-in and steps: `../product-v2/review-walkthrough.md`.
