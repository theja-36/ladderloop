# Scored opportunity backlog (student-first discovery)

Evidence date 2026-11-19. Scores are the author's planning estimates, 1 (low) to 5 (high); **higher is better for user
value and data readiness, lower is better for effort, cost, risk and external dependency**. Priority = value + data
readiness − effort − cost − risk − dependency (informal, for ordering only). No item claims scam detection, hiring
outcomes or visa outcomes.

| #   | Idea                                                                               | Value | Data | Effort | Cost | Risk | Ext. dep. | Score | Decision                                                                  |
| --- | ---------------------------------------------------------------------------------- | ----- | ---- | ------ | ---- | ---- | --------- | ----- | ------------------------------------------------------------------------- |
| 1   | Employer follow and hide (private)                                                 | 4     | 5    | 2      | 1    | 1    | 1         | 4     | **Built**: server, UI, cross-user tests                                   |
| 2   | "Not relevant" with a reason, kept private, shapes only the person's own lists     | 4     | 5    | 2      | 1    | 1    | 1         | 4     | **Built**                                                                 |
| 3   | Closing-soon lens and deadline text (from published deadlines only)                | 4     | 3    | 1      | 1    | 1    | 1         | 3     | **Built** (blank when the source gives none)                              |
| 4   | Stale and closed disclosure on every listing and in coverage                       | 5     | 5    | 2      | 1    | 1    | 1         | 5     | **Built**                                                                 |
| 5   | Quick views: new since last visit, internships, graduate, experienced, remote      | 5     | 4    | 2      | 1    | 1    | 1         | 4     | **Built**                                                                 |
| 6   | Source-quality warnings (quarantine and failure shown to operators)                | 3     | 5    | 2      | 1    | 1    | 1         | 3     | **Built** (operators see reason codes)                                    |
| 7   | Cross-posting consolidation                                                        | 4     | 4    | 3      | 1    | 2    | 1         | 1     | Built earlier (dedupe key, grouped provenance)                            |
| 8   | Employer watchlist by pasted careers-page URL, to register more boards             | 4     | 3    | 3      | 1    | 3    | 4         | -2    | Deferred: needs per-employer written confirmation                         |
| 9   | Application readiness checklist (documents attached, deadline known, fit reviewed) | 4     | 4    | 3      | 1    | 1    | 1         | 2     | Deferred: next after the redesign is reviewed                             |
| 10  | Skill-gap guidance from the listing's named skills against confirmed facts         | 3     | 3    | 3      | 1    | 3    | 1         | -2    | Partly present (skills to confirm); more deferred: easy to overclaim      |
| 11  | Calendar of deadlines and follow-ups                                               | 3     | 3    | 3      | 1    | 1    | 2         | -1    | Deferred                                                                  |
| 12  | Learning from dismissals to re-rank                                                | 3     | 3    | 4      | 1    | 4    | 1         | -4    | Rejected for now: opaque, hard to explain; reasons are shown, not learned |
| 13  | Portfolio links on applications                                                    | 2     | 2    | 3      | 1    | 2    | 1         | -3    | Deferred                                                                  |
| 14  | Scam or fake-posting detection                                                     | n/a   | 1    | 5      | 1    | 5    | 1         | n/a   | **Not attempted**: no claim is made anywhere                              |
| 15  | Hosted digest tuning (frequency, quiet hours)                                      | 3     | 4    | 2      | 1    | 2    | 2         | 0     | Deferred: digest email exists, off by default                             |
| 16  | Aggregator for UK and India breadth                                                | 5     | 2    | 3      | 4    | 3    | 5         | -8    | Owner decision (spend and legal); not started                             |

Implemented set for this pass: items 1 to 6, with API tests (`service.integration.test.ts`: preferences, reasons, cross-user isolation, stale counts). The new buttons
in the detail panel have no dedicated browser test yet; the Discover e2e specs and axe cover the layout only. Everything else stays deferred and listed here so it is not silently dropped.
