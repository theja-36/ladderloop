# Walkthrough (screenshots from a real local run)

Captured by `tests/e2e/specs/walkthrough.spec.ts` against the production build, with synthetic data only (invented people and companies). Refresh with `CAPTURE_WALKTHROUGH=1 pnpm test:e2e:local tests/e2e/specs/walkthrough.spec.ts --workers=1`. No AI provider, job source, payment provider or email transport was configured, so what you see is the product as it behaves with every external dependency off.

| #   | Screen                                                                          | What to look for                                                                                                                                                                                              |
| --- | ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | [Front page](screenshots/01-front-page.png)                                     | lol's own page. No price, no "free", no outcome promise, no job feed it lacks; a "what lol doesn't do" section                                                                                                |
| 2   | [Save a job](screenshots/02-save-a-job.png)                                     | Paste a posting, choose Job or Internship, country, deadline, pay with its own currency and period. Everything starts at "Not stated". The coverage note says no job feed is connected for the chosen country |
| 3   | [A link is only a reference](screenshots/03-link-is-a-reference.png)            | A pasted link is saved, not opened; the notice says so and offers "Paste the posting text"                                                                                                                    |
| 4   | [Applications list](screenshots/04-applications-list.png)                       | Jobs and Internships filters beside the search                                                                                                                                                                |
| 5   | [Details and provenance](screenshots/05-application-details-and-provenance.png) | Type, country, deadline, stated pay, and "Saved from: pasted text". The deadline drives the next step ("Apply within 5 days")                                                                                 |
| 6   | [Debrief, no AI](screenshots/06-debrief-without-ai.png)                         | Notes save without an AI provider; the AI review is explained as needing one                                                                                                                                  |
| 7   | [Interview prep](screenshots/07-interview-prep.png)                             | Empty state asks for an interview to plan around                                                                                                                                                              |
| 8   | [Resume editor](screenshots/08-resume-editor.png)                               | Editor beside the live page (sample data)                                                                                                                                                                     |
| 9   | [Cover-letter editor](screenshots/09-cover-letter-editor.png)                   | Letter body, recipient, design                                                                                                                                                                                |
| 10  | [Offers](screenshots/10-offers-original-currencies.png)                         | A GBP monthly offer and a EUR yearly offer, each in its own currency and period, never converted                                                                                                              |
| 11  | [Countries and coverage note](screenshots/11-countries-and-coverage-note.png)   | Countries you want to work in, separate from where you live                                                                                                                                                   |
| 12  | [Plan and billing](screenshots/12-plan-and-billing-not-set-up.png)              | "Billing isn't set up on this server"; no way to buy                                                                                                                                                          |

## Try it yourself in ten minutes

1. Start the app (see `../owner-review.md`, "Run it locally") and create an account on the sign-in page.
2. Applications, then **Save a job**. Paste any posting text, set it as an Internship, choose a country, add a deadline and a pay figure (try an amount without a currency: it is refused with the reason).
3. Paste only a link into the same box: note that nothing is fetched.
4. Save, open the job's details, and check "Saved from". Add a resume under Documents and link it on the job; mark the job Applied; the resume version sent is recorded and cannot be deleted while the application points at it.
5. Save the same posting twice (same company and role): you are warned but not blocked; the same link twice is refused.
6. Open Debrief for the job and write a note; reload the page.
7. Career, Offers: add two offers in different currencies and compare.
8. Settings, Plan: confirm billing is reported as not set up.
