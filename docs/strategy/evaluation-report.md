# Evaluation report

Run **2026-11-27**. Cases are synthetic and live in `packages/api/src/features/evaluation/cases.ts`. **No model was
called**: Ollama is not installed and no paid provider is configured. Nothing here says how good any AI feature is.
**No consented real data has been collected.**

```sh
EVAL_PRINT=1 pnpm --filter @reactive-resume/api exec vp test run src/features/evaluation/
```

The run fails if a new case fails, or a known failure starts passing, so this page has to be updated with the code.

## Results (rules only)

| Area                           | First run | After fixes |
| ------------------------------ | --------- | ----------- |
| Sponsorship wording            | 16/20     | 18/20       |
| Search sentence, word rules    | 10/14     | 14/14       |
| Résumé plain-text parsing      | 2/4       | 2/4         |
| Posting parsing from page data | 5/5       | 5/5         |
| ATS checks                     | 8/8       | 8/8         |
| Matching on preference words   | 4/6       | 4/6         |
| Tailoring truthfulness check   | 8/12      | 9/12        |
| Guide mistake detection        | 5/9       | 9/9         |
| **Total**                      | **58/78** | **69/78**   |

The cases were written by the same author as the fixes, and the "after" figure was measured on the cases that drove the
fixes. It shows those problems are gone, not how the rules behave on unseen input.

## Fixed after the first run

- "We **can’t** provide sponsorship" (typographic apostrophe) and "We are not offering sponsorship" read as unknown.
  Both are now read as a refusal, with the original words quoted.
- "Not remote", "no internships" and "except London" set the very filter the person excluded. They now set nothing.
- "Paying over 40000" became part of the job title. Pay phrases are now dropped, not guessed into a salary filter.
- "**Led** the finance team" passed the truthfulness check because "led" was treated as a filler word.
- `{{company}}`, `<Company Name>` and `XX%` were not seen as unfilled slots; two-letter employer names were never
  matched.

## Still failing

| Case                                           | What happens                     | Consequence for a person                                       |
| ---------------------------------------------- | -------------------------------- | -------------------------------------------------------------- |
| "H-1B transfers welcome"; "can be sponsored"   | Unknown                          | A real offer is not shown. Safe direction                      |
| Résumé with two jobs separated by a blank line | Second job merged into the first | Must be fixed by hand on import review                         |
| German section headings                        | No experience or education read  | Plain-text import is English only                              |
| City mentioned only in the posting body        | Counted as a location match      | Over-matching; the matched words are shown                     |
| "Software Developer" for "Software Engineer"   | No match                         | Under-matching; no synonyms                                    |
| "Created" for "Built"                          | Flagged                          | Extra confirmation                                             |
| "Mentored the finance team"                    | **Not flagged**                  | A false claim built from the document's own words gets through |
| "…pipeline in German"                          | **Not flagged**                  | Same                                                           |

**The truthfulness check is not proof of truth.** It catches new words and numbers. It cannot catch facts recombined
into a false sentence. Every proposed edit still needs the person to read and accept it, and product copy must not say
edits are verified.

## Not evaluated

| What                                                               | Why                                                                          | What it needs                                                                  |
| ------------------------------------------------------------------ | ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Local model: query understanding, extraction, summaries            | No runtime or model; download not approved                                   | Owner approval to install Ollama and pull models                               |
| Paid model: tailoring truthfulness, final analysis, review quality | No provider key; no spend approved                                           | A key, a spending cap, and a fixed set of adversarial cases judged by a person |
| PDF and DOCX parsing quality                                       | Covered by unit tests on built fixtures, not measured on varied real layouts | A consented, anonymised document set                                           |
| Usefulness of guide suggestions                                    | Needs people                                                                 | Moderated sessions with consent                                                |
| Matching relevance on live postings                                | No live source switched on                                                   | An approved source                                                             |

Existing tests elsewhere replace the model with a fake. They show the app handles replies, limits and errors. They do
not validate any AI output.
