# Resume analysis: what is measured, what is not (Phase E)

Status: audited 2026-11-19. Code: `packages/resume/src/ats-pdf`. Validation: `validation.test.ts` (14 labelled cases) plus the existing rule, harvest, extraction and JD-match suites (128 tests in that folder).

## Two rubrics, kept apart

|                | Parsing                                                                                                                                | Alignment                                                         |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| Id and version | `lol-pdf-parse` v1                                                                                                                     | `lol-jd-terms` v1                                                 |
| Question       | Can software recover the words in reading order?                                                                                       | Which terms in the pasted posting also appear in the resume text? |
| Output         | Findings (blocker / warning / tip) with evidence a person can check on the file, and a 0–100 integer indicator inside this rubric only | Terms found and not found, weighted coverage, possible stuffing   |
| Never          | Added to alignment                                                                                                                     | Added to the parsing indicator                                    |

The rubrics are exported as `ATS_RUBRICS` (`rubric.ts`), including a plain statement of what each does **not** measure, so any screen that shows a result can name its rubric and version.

## What neither measures

Neither models any employer's applicant tracking system. Employers run different systems, configured differently, and none publishes how it filters or ranks. The checks find things that make a file hard for software in general to read and show how wording lines up with a posting. They cannot tell a person their resume will pass a screen, earn an interview or be accepted, and no copy in the product says so.

A missing alignment term may simply be untrue for the person; the product never suggests adding it unless they confirm it. A present term may be overstated; the check cannot tell.

## Design properties that keep the numbers honest

- Integers only: a parse check has no business reporting 82.4.
- Blockers (no text layer, image-only, encrypted, XFA) cap the indicator; nothing rounds up past a cap.
- A warning is charged once per code however many times it fires.
- Tips are reported beside the indicator, never inside it.
- A check that lacks data (no operator pass, truncated analysis) is **skipped and counted as skipped**, never guessed.
- Hidden-text evidence is reported as a property of the document; the JD check says it cannot know which term matched invisibly.

## Validation

`validation.test.ts` builds 14 synthetic files whose problem is known because we built it, and asserts what the rubric must and must not say: a clean file, a scan, an encrypted file, XFA, a portfolio cover, invisible and white text, a mostly-image page, two columns stored left-then-right, an oversized file, a large-but-acceptable file (tip only), margin text, missing email, and letter-spaced text. A change that flips a case is a rubric change: bump the version and update the case.

These cases validate the rubric against files we constructed. They are **not** evidence about how any employer's system behaves, and we have no such evidence.

## Known limitations (recorded, not hidden)

1. A hidden-text warning lowers the indicator by about five points because warnings cost only their own category. The finding is the signal; the number understates it. A future rubric version may weight it harder.
2. Reading-order checks depend on how the file stores text. A PDF whose creator re-orders content in ways we have no fixture for can read differently from what we report.
3. Alignment is lexical. It normalises spelling and a curated alias list but does not understand context ("led Kubernetes migration" and "used Kubernetes once" both count as a match).
4. Scans are detected, not read: there is no OCR, so a scanned resume gets a blocker rather than a content assessment.
5. Only PDFs go through the parsing rubric. DOCX and pasted-text resumes use the editor's structural checks (`packages/resume/src/ats`), which are a different, smaller rubric and are not reported as the same thing.

## Wording changes made in this phase

- Template pickers said "ATS-safe". That reads as a guarantee. It now says "Plain layout", and the two-column note says "Two columns can be read out of order by some software."

## What is not built

- No per-employer or per-ATS simulation, deliberately.
- No single combined "resume score".
- No claim of improvement over time. A before/after of the same rubric is shown only on the same file and rubric version.
