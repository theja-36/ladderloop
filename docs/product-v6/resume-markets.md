# Country-aware resume: market conventions

Written 2026-12-04. Code: `packages/schema/src/resume/market-profile.ts` (the data), `packages/resume/src/market-*.ts` (checker,
preset, detail prompts, proposals). Tests: `packages/resume/src/market-check.test.ts`,
`packages/schema/src/resume/market-profile.test.ts`.

## What it does

The person picks up to three **target countries** (D-009: residence, locale, billing and the rest are separate and never
inferred). For each target the editor can:

1. **Check** the resume against that country's conventions and say, kindly and specifically, what to change
   (`marketResumeCheck`).
2. **Apply the market preset**: a list of proposals (paper size, date style, hide a photo or references list, section names,
   section order) the person accepts one by one (`applyMarketPreset`).
3. **Prompt** for optional details worth stating, given the target and (only if the person set one) their residence
   (`marketDetailPrompts`). Prompts have no value and are never filled in.

Every automated change is a proposal that is accepted or rejected on its own, never auto-applied, and can be reverted
(`revertMarketProposal`). Nothing is generated: a missing item is a question or an empty draft entry the person fills.

## Rules are conventions, not law

Each profile is marked `convention: true` and `review.status: "unreviewed"`, and every rule has a source note
(`profile.basis`). The notes name where each convention comes from (university career services, recruiter guidance,
anti-discrimination practice) and say it is not a legal requirement on candidates. No rule is a promise of an interview,
ATS acceptance or a visa outcome. Marketing copy must keep that wording.

## Rules per market (working assumptions, unverified)

Pages are student / early career / experienced. Photo and personal details use: D discouraged, O optional, C common.
"Details" is date of birth / marital status / nationality / gender (identity-document and tax numbers are discouraged
everywhere). Dates: first is what the preset proposes.

| Market | Term (local)           | Pages | Paper  | Photo | Details | Dates    | Spelling | References | Work-auth line | Languages early |
| ------ | ---------------------- | ----- | ------ | ----- | ------- | -------- | -------- | ---------- | -------------- | --------------- |
| US     | resume                 | 1/1/2 | Letter | D     | D D D D | Mar 2022 | US       | omit       | sometimes      | no              |
| CA     | resume                 | 1/1/2 | Letter | D     | D D D D | Mar 2022 | either   | omit       | sometimes      | no              |
| GB     | CV                     | 1/1/2 | A4     | D     | D D D D | Mar 2022 | UK       | omit       | sometimes      | no              |
| IE     | CV                     | 1/1/2 | A4     | D     | D D D D | Mar 2022 | UK       | omit       | sometimes      | no              |
| AU     | resume                 | 1/2/3 | A4     | D     | D D D D | Mar 2022 | UK       | list       | sometimes      | no              |
| NZ     | CV                     | 1/2/3 | A4     | D     | D D D D | Mar 2022 | UK       | list       | sometimes      | no              |
| DE     | CV (Lebenslauf)        | 1/1/2 | A4     | C     | O O O D | 03/2022  | either   | omit       | sometimes      | yes             |
| FR     | CV                     | 1/1/2 | A4     | C     | O D O D | 03/2022  | either   | omit       | sometimes      | yes (expected)  |
| NL     | CV                     | 1/1/2 | A4     | O     | O D O D | Mar 2022 | either   | omit       | sometimes      | no              |
| ES     | CV (currículum)        | 1/1/2 | A4     | C     | O O O D | 03/2022  | either   | omit       | sometimes      | yes             |
| IT     | CV (curriculum)        | 1/1/2 | A4     | C     | C O C D | 03/2022  | either   | omit       | sometimes      | yes             |
| SE     | CV                     | 1/1/2 | A4     | O     | O D D D | 2022-03  | either   | list       | sometimes      | no              |
| CH     | CV (Lebenslauf)        | 1/1/2 | A4     | C     | C O C D | 03/2022  | either   | list       | common         | yes             |
| IN     | resume                 | 1/1/2 | A4     | C     | C C C O | Mar 2022 | UK       | on-request | uncommon       | yes             |
| AE     | CV                     | 1/2/2 | A4     | C     | C C C O | Mar 2022 | either   | on-request | common         | yes             |
| SG     | resume                 | 1/2/2 | A4     | O     | O O C D | Mar 2022 | UK       | on-request | common         | no              |
| JP     | CV (履歴書/職務経歴書) | 1/2/2 | A4     | O     | C O O O | 2022-03  | either   | omit       | sometimes      | no              |

Also per market: section names (English preferred plus accepted variants, e.g. "Work experience" vs "Professional experience"
vs "Employment history"), section order (Education first for students), expected sections by stage, a summary word ceiling,
a contact-line convention (phone, city, full address, LinkedIn), whether a notice period or start date is usually stated,
typical extras (Indian objective and declaration, German place/date/signature, Italian data-processing line, Swiss permit
line, UAE visa line, Singapore citizen/PR/pass line) and ATS hygiene notes.

## Deliberate choices

- **Target, not residence.** Rules come from the target countries only. Residence is used for one thing: whether to ask about
  relocating (D-009). Nothing is inferred from nationality or location, and work-authorization lines are only a prompt.
- **Titles in English only.** The engine never translates; non-English resumes get no title or spelling proposals. Titles the
  person wrote themselves are left alone (only well-known English headings are renamed).
- **Hide, don't remove.** Presets only hide, rename and reorder. The one removal is a contact-line field (date of birth,
  marital status, nationality, gender, identity number) offered by a check finding, which keeps the removed field so a revert
  puts it back in place.
- **Reordering stays in the column.** Sections are reordered within their current column, in the slots those sections already
  hold; custom sections keep their place.
- **Spelling is conservative.** About 350 listed word forms, only in summary and bullet text, never in names (a capitalized
  word mid-sentence is left), links or tags; "program", "license" and "practice" are not touched.
- **Several targets can disagree** (US Letter vs A4). Each country's finding stays, contradicting ones are linked
  (`conflictsWith`), and one info finding suggests keeping a copy per country.
- **Rendered pages are optional input.** Without `renderedPageCount`, length uses the authored page count and a rough
  500-words-per-page budget.

## Out of scope

- Japanese **rirekisho** (履歴書), the fixed-format form: not produced; the checker says so for JP.
- Translating a resume, or changing the resume language or locale.
- Europass or other national templates.

## Verify before launch (per market, with a local recruiter or career adviser)

1. Every row above: term, length, paper, photo, personal details, dates, references, section names.
2. Photo and personal-details advice against current local law and guidance (for example EU/UK GDPR, German AGG, US EEOC
   guidance, Canadian human-rights codes). The product copy says these are conventions, and counsel should confirm it.
3. Italian data-processing consent line; Swiss permit wording; UAE and Singapore status lines.
4. Australia/New Zealand two-to-three page tolerance; France one-page expectation for juniors.
5. Whether a Japanese rirekisho export is needed.
6. The word budget (500 words per page) against real rendered pages for each template.
