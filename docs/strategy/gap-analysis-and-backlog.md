# Gap analysis and scored backlog

Evidence date **2026-11-27**. Market side: [`competitor-study.md`](competitor-study.md). Product side: code read and checks
run on this workspace. It replaces the ordering in `../product-v2/opportunity-backlog.md`; that file stays as history.

## Verified state against the market

"Verified" means tested here with synthetic data. Nothing below is verified against a live source or a live model.

| Capability                                | Market norm         | lol, verified state at the start of this pass               | Gap                                                                                 |
| ----------------------------------------- | ------------------- | ----------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| Builder, exports, cover letters           | Standard            | Built (inherited, extended)                                 | None that differentiates                                                            |
| Parsing and job-description checks        | One composite score | Rule-based PDF checks plus a job-description match          | Not validated on a fixture set with known answers beyond unit tests                 |
| Tracker, pipeline, calendar               | Standard            | Built; phone layout fixed                                   | None material                                                                       |
| Discovery with filters and saved searches | Standard            | Built; labelled sample data only                            | **No live source** (owner gate)                                                     |
| Employer follow, hide, not relevant       | Common              | Built, private, no alerts                                   | Application-window alerts                                                           |
| Closed and stale disclosure               | Rare                | Built                                                       | Source health not summarised per source for the person                              |
| Sponsorship evidence                      | Narrow products     | Model and import tool built                                 | **No real register imported** (licence confirmation)                                |
| Save from page                            | Common extension    | Capture helper built; downloaded as a zip                   | Still named after the upstream product; real-extension test not run; not in a store |
| Autofill for the person to submit         | Common              | Fills one reviewed packet format; never submits             | Narrow form support                                                                 |
| Guided next step and readiness            | Weak everywhere     | A "Before you send" tick list; "Needs you" on Plan          | **No engine that detects mistakes or explains what is missing**                     |
| Choice of AI provider                     | Rare                | Bring your own, consent per recipient, weekly request count | No local tier, privacy mode, money cap or per-task timeout                          |
| Evaluation of AI quality                  | Not published       | Claim-check fixtures only                                   | **No model has ever been run**                                                      |
| Interview practice                        | Common              | Typed and voice practice, debrief                           | Live model unmeasured                                                               |

## Scoring

1 (low) to 5 (high). **Value**: to a job seeker. **Evidence**: how strongly the study and the code show the need.
**Effort**, **cost** (running money), **risk** (harm or legal): higher is worse. **Score** = value + evidence − effort −
cost − risk, minus 2 when blocked on an owner or third party. It orders work; it is not a forecast.

| ID   | Item                                                                                                            | Value | Evidence | Effort | Cost | Risk | Dependency                                               | Score | Phase            |
| ---- | --------------------------------------------------------------------------------------------------------------- | ----- | -------- | ------ | ---- | ---- | -------------------------------------------------------- | ----- | ---------------- |
| S-1  | Readiness engine: deterministic, explainable checks per application                                             | 5     | 4        | 3      | 1    | 1    | None                                                     | 4     | D                |
| S-2  | Contextual guide: next best action, onboarding help, sponsorship and unknown-data warnings, dismiss and undo    | 5     | 4        | 3      | 1    | 2    | S-1                                                      | 3     | D                |
| S-3  | Privacy mode: refuse any AI recipient outside this server                                                       | 4     | 4        | 2      | 1    | 1    | None                                                     | 4     | C                |
| S-4  | Usage metering by tokens and a monthly cost cap                                                                 | 4     | 4        | 3      | 1    | 2    | Operator prices                                          | 2     | C                |
| S-5  | Per-task model policy, local tier, timeouts, cache, honest unavailable states                                   | 4     | 3        | 3      | 1    | 2    | None to build; local model to evaluate                   | 1     | C                |
| S-6  | Natural-language search turned into visible, correctable filters (rules first, local model optional)            | 4     | 3        | 2      | 1    | 1    | S-5 for the model path                                   | 3     | C                |
| S-7  | Evaluation fixtures with a failure report (parsing, checks, matching, truthfulness, sponsorship wording, guide) | 4     | 5        | 3      | 1    | 1    | None                                                     | 4     | G                |
| S-8  | Source quality summary per source (freshness, failures, stale and closed share)                                 | 4     | 3        | 2      | 1    | 1    | None                                                     | 3     | F                |
| S-9  | Capture helper: rename, run the real-extension test                                                             | 3     | 4        | 1      | 1    | 1    | None                                                     | 4     | E                |
| S-10 | Application windows and re-open alerts                                                                          | 4     | 3        | 3      | 1    | 2    | Lawful source of dates                                   | -1    | Later            |
| S-11 | Live source activation                                                                                          | 5     | 5        | 2      | 2    | 3    | Owner (O-1, O-13)                                        | 1     | Owner            |
| S-12 | Real sponsor register import                                                                                    | 5     | 4        | 1      | 1    | 2    | Owner (O-6, O-11)                                        | 3     | Owner            |
| S-13 | Live model quality evaluation (local)                                                                           | 4     | 5        | 2      | 1    | 1    | Approval to install a model runtime and download a model | 3     | Owner            |
| S-14 | Live model quality evaluation (paid)                                                                            | 4     | 5        | 2      | 3    | 1    | Owner (O-5)                                              | 1     | Owner            |
| S-15 | Embedding-based similarity for matching                                                                         | 2     | 2        | 4      | 1    | 3    | S-13; opaque ranking                                     | -6    | Rejected for now |
| S-16 | Extension store publication                                                                                     | 3     | 3        | 2      | 2    | 3    | Owner (account, privacy policy, review)                  | -3    | Owner            |
| S-17 | Pricing: no auto-renewing trial, free export, student price                                                     | 4     | 4        | 2      | 2    | 1    | Owner pricing                                            | 1     | Owner            |

S-15 is rejected because rule-based, quoted explanations are the point of lol's matching; a similarity score cannot be
explained to the person. The router still names an embedding task so one can be added deliberately.

## Cross-cutting items asked for

| Topic               | Where it lands                                                                                |
| ------------------- | --------------------------------------------------------------------------------------------- |
| Browser extension   | S-9 now; S-16 owner                                                                           |
| Source quality      | S-8; live coverage S-11                                                                       |
| Evaluation datasets | S-7; live runs S-13, S-14. Only synthetic fixtures; no consented real data has been collected |
| Privacy             | S-3; no prompts or résumé text in logs (tested)                                               |
| Cost controls       | S-4, plus the existing weekly request allowance and rate limits                               |
| Contextual AI guide | S-1, S-2                                                                                      |

## Order of work

S-9, S-3, S-4, S-5, S-6, S-1, S-2, S-8, S-7, then integrated verification. Owner rows are listed for decision and are
not started.

## Status after this pass (2026-11-27)

"Built" means tested here with synthetic data. The table above records the state **before** the pass.

| ID                             | Status                                                      | Not done                                                               |
| ------------------------------ | ----------------------------------------------------------- | ---------------------------------------------------------------------- |
| S-1, S-2                       | Built                                                       | No user testing                                                        |
| S-3, S-4                       | Built                                                       | No real provider, price list or bill compared                          |
| S-5                            | Built (policy, timeouts, unavailable states, local setting) | No local model ever run; existing features are not auto-routed (D-045) |
| S-6                            | Built (word rules; local model path against a fake server)  | Local model quality                                                    |
| S-7                            | Built: 78 synthetic cases, 9 known failures                 | No consented data, no model runs                                       |
| S-8                            | Partly: stale-open and closed counts per source in coverage | No history or alerting; no live source to measure                      |
| S-9                            | Built: renamed, real-extension test passed                  | Review and distribution decision (O-19)                                |
| S-10, S-11 to S-14, S-16, S-17 | Not started                                                 | Owner or third party                                                   |
| S-15                           | Rejected                                                    |                                                                        |

Also built from the automation model's gaps: nothing new. The "ready to apply" queue view remains unbuilt.

After the pass, the helper's form filling was removed from the download (D-049), so lol no longer offers autofill. It
was the narrow, synthetic-only offer in the "Autofill" row above.
