# Guide and readiness

Date **2026-11-27**. Rules, not a model. Nothing here has been tested with real users.

## What it is

Two surfaces over one rule set (`packages/api/src/features/guide/rules.ts`):

- **Before you apply**, on a saved application's overview: every finding for that application.
- **Suggested next step**, on Plan: one finding across the account.

Each finding carries what was noticed, why it might matter, where it was read from, a link to the place to act, and
"Set aside". A finding never blocks, changes or submits anything.

## Rules

| Finding                                                                         | Level                    | Read from                          |
| ------------------------------------------------------------------------------- | ------------------------ | ---------------------------------- |
| Deadline passed; due within 7 days                                              | fix; check               | the application                    |
| Linked listing closed; not read for 14 days or more                             | fix; check               | the job source                     |
| Same company and role already marked sent                                       | check                    | the application list               |
| No posting text; no posting link; fit not checked                               | check; note; check       | the application                    |
| Requirements with nothing supporting them (first three)                         | check                    | the saved fit check                |
| Sponsorship refused; mentioned; unknown (only if the person said yes or unsure) | fix; note; check         | listing fields and posting wording |
| No resume; no email; no phone                                                   | fix; fix; note           | application, resume                |
| Unfilled slot or filler text in resume or letter                                | fix                      | the document                       |
| Letter names another applied-to company and not this one; names neither         | fix; check               | the letter                         |
| Eligibility questions are the person's to answer                                | note                     | always, for a saved application    |
| Setup unfinished; no resume; no saved job; no saved search                      | check; check; note; note | the account                        |

Only applications still in Saved get findings.

## Next step order

1. A saved application due within seven days that has a fix or check finding.
2. Unfinished setup, or no resume.
3. The saved application with the soonest upcoming deadline that has a fix or check finding (ten are examined; passed
   deadlines sort after upcoming and undated ones).
4. "Save your first job" or "Save a search".

## Set aside and undo

`guide_dismissal` stores the account, the application (or "account"), the rule and a hash of what the finding said.
No resume, letter or posting words are stored. If the underlying fact changes (a new deadline, a different unfilled
slot), the finding returns. "Bring back" deletes the row. Rows are in the account export and go with the account.

## Limits

- Sponsorship wording is matched by a short list of clear phrasings, so "unknown" can mean the posting said it another
  way. It is never read as a refusal or an offer.
- Placeholder detection finds bracketed slots, "lorem ipsum" and TODO/TBD/FIXME. It does not proofread.
- The wrong-company check only knows the companies already in the person's applications, and stays silent when the
  letter names both.
- Match and ATS findings are explained where they are produced (Check, Fit); the guide only repeats fit gaps.
- No AI. A model could later add suggestions, but only as a separate, labelled source with its own evaluation.
