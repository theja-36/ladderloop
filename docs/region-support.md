# Region Support (Phase 1, partial)

**Status:** configuration exists for the planned markets. **No market is launched, and no country has verified job-source coverage.**

## Principles

- Europe is never one market: each European country is configured on its own.
- Market availability (job sources, defaults, legal review) is separate from interface translation.
- A country is shown as having job coverage only when a source integration for it has been verified (`VERIFIED_JOB_SOURCES`). Jobs are never fabricated to make a country look supported.
- Changing target countries:
  - updates search and matching context only;
  - keeps existing applications, their original currencies and resume versions;
  - doesn't change billing, residence, citizenship or work authorization;
  - doesn't claim to move stored data.

## What users see today

- Under "Countries you want to work in" and under the country of a saved job, lol says "No job feed is connected for {countries} yet" for every country, because `VERIFIED_JOB_SOURCES` is empty. No jobs are shown to make a country look supported.
- Saving a job by pasting or typing works in every country. The country of a job is its own field (`application.target_country`), separate from residence and from the countries a user searches in (D-009).

## Configuration

`packages/schema/src/markets.ts` (tests: `packages/schema/src/markets.test.ts`):

| Market                    | Status  | Formatting locale | Salary default | Document term | Internship terms                        | Verified job sources |
| ------------------------- | ------- | ----------------- | -------------- | ------------- | --------------------------------------- | -------------------- |
| United States (US)        | planned | en-US             | USD / year     | resume        | internship, co-op                       | none                 |
| United Kingdom (GB)       | planned | en-GB             | GBP / year     | cv            | internship, placement, graduate scheme  | none                 |
| India (IN)                | planned | en-IN             | INR / year     | resume        | internship, fresher                     | none                 |
| Australia (AU)            | planned | en-AU             | AUD / year     | resume        | internship, graduate program            | none                 |
| Germany (DE)              | planned | de-DE             | EUR / year     | cv            | Praktikum, Werkstudent, Traineeprogramm | none                 |
| France (FR)               | planned | fr-FR             | EUR / year     | cv            | stage, alternance                       | none                 |
| Netherlands (NL)          | planned | nl-NL             | EUR / month    | cv            | stage, internship, traineeship          | none                 |
| Ireland (IE)              | planned | en-IE             | EUR / year     | cv            | internship, graduate programme          | none                 |
| Spain (ES)                | planned | es-ES             | EUR / year     | cv            | prácticas, beca                         | none                 |
| Canada (CA)               | planned | en-CA             | CAD / year     | resume        | internship, co-op                       | none                 |
| Italy (IT)                | planned | it-IT             | EUR / year     | cv            | stage, tirocinio                        | none                 |
| Sweden (SE)               | planned | sv-SE             | SEK / month    | cv            | praktik, internship, trainee            | none                 |
| Switzerland (CH)          | planned | de-CH             | CHF / year     | cv            | Praktikum, stage, internship            | none                 |
| United Arab Emirates (AE) | planned | en-AE             | AED / month    | cv            | internship, graduate programme          | none                 |
| Singapore (SG)            | planned | en-SG             | SGD / month    | resume        | internship, attachment                  | none                 |
| New Zealand (NZ)          | planned | en-NZ             | NZD / year     | cv            | internship, graduate programme          | none                 |
| Japan (JP)                | planned | ja-JP             | JPY / year     | cv            | internship, インターン, 新卒            | none                 |

Resume conventions per market (length, photo, personal details, date format, section names) are separate data in
`packages/schema/src/resume/market-profile.ts`; see `docs/product-v6/resume-markets.md`.

The defaults are working assumptions the user can override. **Each needs confirming in that market's launch review.**

Countries without a market entry still work: users can track jobs and edit resumes anywhere; there is simply no market-specific default.

## What is wired today

- Users set **country of residence** in Settings → Preferences and **target countries** in Career → Preferences. They're independent and neither is inferred (D-009).
- Searches target exactly the chosen target countries.
- The market configuration is **not yet used by the UI** (no market-specific defaults are applied, and nothing yet shows the "no verified sources" state per country). That's the next region step.

## Per-country launch checklist (to complete per market, with qualified review)

For each market:

1. Job sources: identify permitted APIs or feeds, verify the terms, integrate, test, and add to `VERIFIED_JOB_SOURCES`.
2. Confirm the defaults (formatting, salary period, document term, internship terms).
3. Privacy: applicable law (for example UK GDPR, EU GDPR, India DPDP Act, Australian Privacy Act, US state laws), lawful basis, data-subject rights, and processor/subprocessor terms.
4. Data transfer: the hosting region and cross-border transfer mechanism.
5. Consumer law: pricing display, cancellation and refund rules (before billing).
6. Tax: whether VAT/GST applies to the subscription.
7. Accessibility requirements, and language/translation quality for the interface language offered.
8. Copy review: no promises of employment, interviews, ATS acceptance or visa outcomes.

None of these items is complete for any market.
