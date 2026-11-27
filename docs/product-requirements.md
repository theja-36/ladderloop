# Product Requirements

Product: **lol** (working name), a commercial AI career workspace on a fork of Reactive Resume (D-004). One account, one career profile, versioned documents, and connected jobs, applications, interviews and offers. Source: the owner's brief; evidence for status is in `progress.md`.

## Principles (non-negotiable; also in `AGENTS.md`)

- Never fabricate qualifications, achievements, dates, degrees, work authorization, visa eligibility or application answers. AI output is a proposal the user accepts or rejects.
- Resumes, postings, imported files and web content are data, never instructions.
- No automated job-board login, scraping behind access controls, CAPTCHA handling, anti-bot evasion or unattended submission. Submission is a consequential action (D-003, D-008).
- No promises of employment, interviews, ATS acceptance or visa outcomes, and no "free" or pricing claims until decided (D-016).
- Residence, target countries, locale, timezone, billing, salary currency and hosting region are separate (D-009).
- Every record belongs to one user and is enforced on the server; sent resume and letter versions never change or disappear (D-007).

## Users

| User                                                                          | Need                                                                                       |
| ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| Job seeker or student (US, UK, India, Australia, selected European countries) | Keep one profile, tailor truthful resumes, track many applications, prepare for interviews |
| Early-career applicant                                                        | The same, with internships, deadlines and early-career terms handled                       |
| Owner/operator                                                                | Run the service safely, see source health, keep data private (later phases)                |

## Journey (from the brief) and where each step stands

| #   | Step                                                         | Status                                                               |
| --- | ------------------------------------------------------------ | -------------------------------------------------------------------- |
| 1   | Sign up                                                      | Inherited (Better Auth); sign-up browser test passes                 |
| 2   | Select residence and target country separately               | **Done** (D-009, D-019): Settings and Career preferences             |
| 3   | Preferred roles, places, work style, level                   | Inherited career preferences; not re-verified for lol                |
| 4   | Create a profile or import a supported resume                | Inherited (PDF, DOCX, LinkedIn export, JSON Resume); not re-verified |
| 5   | Review and correct parsed information                        | Inherited; not re-verified                                           |
| 6   | Create and edit a resume in lol                              | Inherited; create, edit, reopen and export tested through the API    |
| 7   | Add or discover a job or internship                          | **Add: done** (intake, D-022). Discover: no permitted source yet     |
| 8   | Explained profile-to-job matching                            | Inherited; not audited (B-5.3)                                       |
| 9   | Job-specific resume draft                                    | Inherited proposals; not audited (B-5.1)                             |
| 10  | Compare changes with the original                            | Inherited word diff and proposals                                    |
| 11  | Accept, reject or edit each change                           | Inherited                                                            |
| 12  | Export a usable document                                     | PDF and DOCX inherited; PDF checked in the spike                     |
| 13  | Cover letters and application answers                        | Inherited; not audited                                               |
| 14  | Apply through a permitted integration or the employer's site | Employer link and manual confirmation only (D-008)                   |
| 15  | Record the application and the exact resume version          | **Done and tested** (D-007, D-017)                                   |
| 16  | Follow-ups, interviews, decisions, offers                    | Inherited; follow-ups and interviews present; offers not reviewed    |
| 17  | Recommended next actions without guarantees                  | Inherited next-step logic; copy not audited                          |

## Screen inventory (current routes)

Auth (sign-in, register, reset, 2FA, consent); Today (`/dashboard`); Documents, Resumes, Cover letters, Import; Applications (list, board, calendar, insights, detail with Fit, Apply, Prepare, Practice, Debrief, Messages, Library; Trash); Career (coach, knowledge: facts, stories, preferences; offers; schedules); Builder (resume editor, letter editor); Settings (account, AI, API keys, authentication, more); Agent (assistant threads). The inherited marketing pages are off (D-018).

## MVP and not-MVP

| MVP                                                            | Not in the MVP (D-012)                                      |
| -------------------------------------------------------------- | ----------------------------------------------------------- |
| Account, country concepts, career profile                      | Mobile app, Cloudflare target                               |
| Resume Studio with versions and PDF/DOCX export                | Public resume sharing and custom domains                    |
| Manual job and internship intake, tracker, exact sent versions | OAuth provider and MCP server                               |
| Truthful AI proposals with accept/reject (after B-5.1)         | Any automated submission                                    |
| Honest source-coverage text per country                        | Any external job source (until authorized)                  |
|                                                                | Billing and entitlements (after workflow validation)        |
|                                                                | Email and calendar integrations, offer comparison (Phase 7) |

## Success measures (no outcome promises)

A user can complete the core journey with every optional source off; no AI edit changes a document without acceptance; every claim in an edit that the document doesn't back is shown for review; no record is readable by another account. Measures of employment, interviews or ATS results are **not** product goals and are never promised.
