# Product v3: integration and redesign roadmap

Started **2026-11-27**. Scope comes from the owner's request. The "Aarivi comparison" is the owner's feature list: no
Aarivi page, text, asset or code was read or copied while building this, and its features, prices and numbers are vendor
claims we have not checked. Competitor evidence otherwise is `../strategy/competitor-study.md` (same date).

## Scores

1 (low) to 5 (high). Effort and risk: higher is worse. Score = value + evidence − effort − risk.

| ID   | Slice                                                                | Value | Evidence | Effort | Risk | Score | Depends on                                              | Decision                                                                       |
| ---- | -------------------------------------------------------------------- | ----- | -------- | ------ | ---- | ----- | ------------------------------------------------------- | ------------------------------------------------------------------------------ |
| V-0  | Design system, typography, shell, core-screen redesign               | 5     | 4        | 4      | 1    | 4     | Font download (approved)                                | Build                                                                          |
| V-A  | Employer lens: employer pages, watchlist, notes, early-career filter | 4     | 4        | 2      | 1    | 5     | Listings                                                | Build. Company stage/size: no source supplies it, so only the person's own tag |
| V-B1 | Status updates from pasted email, reviewed by the person             | 4     | 4        | 3      | 2    | 3     | None                                                    | Build                                                                          |
| V-B2 | Forwarding address                                                   | 4     | 3        | 3      | 3    | 1     | Mail provider, domain, privacy review                   | Design only                                                                    |
| V-B3 | Gmail API connection                                                 | 4     | 3        | 4      | 5    | -2    | Google verification, annual assessment, owner           | Do not build; show as unavailable                                              |
| V-C  | Outreach contacts, drafts, approval, suppression; no sending         | 3     | 3        | 3      | 4    | -1    | None for drafting; sending needs provider, legal, owner | Build without any send path                                                    |
| V-D  | Portfolio from confirmed facts, preview and file export              | 3     | 3        | 3      | 2    | 1     | Career facts                                            | Build; no public hosting                                                       |
| V-E  | Repository evidence from what the person provides                    | 3     | 3        | 3      | 2    | 1     | None; API reading needs approval to switch on           | Build; API reader off by default                                               |
| V-F  | Guide: readiness centre, grounded answers that cite records          | 5     | 4        | 3      | 1    | 5     | Guide rules                                             | Build (rules). Open chat stays the existing Coach, which needs a model         |
| V-G  | Monthly credits by cost category, enforced                           | 3     | 3        | 2      | 2    | 2     | Operator sets the number                                | Build; unset means no credit limit, and says so                                |
| V-H1 | Deadline list across jobs, with early-career filter                  | 4     | 3        | 1      | 1    | 5     | Applications                                            | Build (inside the readiness centre)                                            |
| V-H2 | Skill gaps from saved fit checks, with the person's own resources    | 3     | 3        | 2      | 2    | 2     | Fit checks                                              | Build; lol suggests no courses it cannot source                                |
| V-H3 | Interview prep, offer comparison, source warnings                    | 4     | 4        | 1      | 1    | 6     | Exists                                                  | Already built; restyle only                                                    |

Not taken on: automatic applying, contact-data lookup or email guessing, bulk outreach, public portfolio hosting,
payments, scraping.

## Acceptance criteria

All slices: owner-filtered server procedures with a cross-user denial test; rows removed with the account; the
account export includes them; empty, loading, error and unavailable states; keyboard operable; no serious or critical
axe finding; no sideways scroll at 390 px; a browser journey in the production build.

| ID   | Accepted when                                                                                                                                                                                                                             |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| V-0  | One type scale and token set drives every listed screen; fonts are self-hosted with licence notices; Telugu, currency, dates and tables render; before and after screenshots at 1440, 834 and 390; reduced motion honoured; WebKit passes |
| V-A  | An employer page shows open roles with source and last-checked, follow state and a private note; counts only what this server ingested                                                                                                    |
| V-B1 | A pasted message yields at most one suggested status with the words that caused it, or none; the body is never stored; nothing changes until confirmed; a correction and a delete both work                                               |
| V-C  | No code path sends; a recipient must be typed and confirmed by the person; approval freezes the exact text and any edit voids it; unfilled slots, suppressed or replied contacts and the daily limit block approval                       |
| V-D  | Every line comes from a confirmed fact or the person's typing; preview is accessible; export is one self-contained file; delete removes it; contact details raise a warning                                                               |
| V-E  | Every claimed skill shows the repository text that supports it; nothing implies employment; rate-limit replies are handled; with the reader off, no request leaves the server                                                             |
| V-F  | Each answer lists the records it came from; with no model it still works                                                                                                                                                                  |
| V-G  | The server refuses an AI request over the limit; the screen shows used and remaining; no price appears                                                                                                                                    |
| V-H  | Deadlines come only from stated dates; a gap shows the posting words behind it                                                                                                                                                            |
