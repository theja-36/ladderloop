# Resume and LinkedIn consistency check

Status: **built, tested, checked in a browser on the local review build.** Route: `/dashboard/career/linkedin-check`,
linked from the LinkedIn page ("Check your resume against your LinkedIn").

## What it is, and what it is not

The person gives lol their own LinkedIn information, either the data export they downloaded from LinkedIn (Settings,
Data privacy, Get a copy of your data; the zip, of which Positions, Education and Skills are read) or text they copied
from their profile. lol compares that with one of their resumes and lists the differences.

- It **does not read LinkedIn**. There is no connection, no scraping, no login, no token, and no claim of one.
  (D-030 and D-035 stay the authority on what the product can say about LinkedIn.)
- It **changes nothing**: neither the resume nor the profile.
- It **stores nothing**: the export or pasted text is read in the browser and is not uploaded or saved. The resume is
  read from the person's own account like any other page that shows it.
- It compares only the day's copy. It cannot tell whether the live profile has since changed, and it says so.

## What is compared (rubric `lol-profile-consistency` v1)

| Area       | Reported as                                                                                                             |
| ---------- | ----------------------------------------------------------------------------------------------------------------------- |
| Name       | Differs (nickname or spelling may be deliberate)                                                                        |
| Headline   | A note only. Headlines need not match                                                                                   |
| Experience | Employer matched by normalised name. Differs: title, start year, current-versus-ended. Only on resume. Only on LinkedIn |
| Education  | Same shape: differs, only on resume, only on LinkedIn                                                                   |
| Skills     | One note per side. Never tells the person to add a skill they may not have                                              |

Dates compare by year; a year and a month in that year are the same, a different year is different. Dates that cannot be
read are listed under "Not compared", never counted as agreement or difference. Hidden resume entries are left out and
counted. Pasted text is read approximately, and the report says that a missing or misread entry may be a reading limit.

A difference is never called an error. The report says it cannot know which side is right and each finding names what to
check. The product's no-fabrication rule applies: nothing suggests adding a role, skill or date the person did not
state.

## Evidence

| Behaviour                                                                                                                                                                   | Test                                                         |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| Engine: agreement, each kind of difference, year/month handling, unreadable dates, hidden entries, skill wording, headline as note, pasted-text warning, name normalisation | `packages/resume/src/profile-consistency.test.ts` (10 cases) |
| Real export parsed by the existing importer, planted differences found and nothing more                                                                                     | `packages/import/src/linkedin-consistency.test.ts`           |
| Axe, serious and critical findings, on the screen                                                                                                                           | `tests/e2e/specs/accessibility-extended.spec.ts`             |
| Pasted synthetic profile compared with the synthetic demo resume on the review build: six findings rendered, with the approximate-reading note and the limits section       | Manual browser check, 2026-11-19                             |

## Limits

- Not a LinkedIn account check and not a profile audit. No scoring.
- Names are matched by text, so an employer written two different ways may appear once on each side.
- Positions, Education and Skills only. Certifications, projects and recommendations are not read.
- No real LinkedIn export has been tried; tests use a synthetic export.
