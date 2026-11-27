# Product-v3: verification

Date **2026-11-27**. Everything below is the uncommitted working tree, on one shared laptop that was also running another
project's containers and tests. PostgreSQL and Redis in Docker, production build, synthetic accounts.

```sh
TEST_DB_ADMIN_URL=postgresql://postgres:<pw>@127.0.0.1:<port>/postgres node tooling/verify/v2.mjs --keep-going
E2E_WEBKIT=1 TEST_DB_ADMIN_URL=… pnpm test:e2e:local --project=webkit --workers=2
E2E_WEBKIT=1 FLAG_ENABLE_SAMPLE_LISTINGS=true TEST_DB_ADMIN_URL=… pnpm test:e2e:local \
  tests/e2e/specs/discover.spec.ts tests/e2e/specs/workspace.spec.ts --project=webkit --workers=2
```

## Results

No final integrated run of this phase was recorded before work moved to the next one. The same tree, with the later
features on top, is verified in `docs/product-v4/verification.md`; treat that as the result for these changes too.

## Failures seen on the way, and what they were

| Seen                                                       | Cause and action                                                                                     |
| ---------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Employer note empty after reload (sample journeys)         | The test reloaded before the save returned. It now waits for "Saved"                                 |
| Layout shift 0.16 on Today                                 | The Discover summary loaded above the content. It now sits below, and the guide is waited for        |
| Credits panel failed to load                               | The AI consent check blocked a read that sends nothing to a provider. Exempted, with a test          |
| A fact written from a project lost its link to the project | New fact source `repository`; forgetting one such fact no longer blocks others from the same project |
| Web unit tests timing out at the 5 s default               | Machine load; they pass with a 30 s limit                                                            |

## Type and print checks

- `screens/type-sample-phone.png`: English, Telugu, Indian and European number grouping, five currencies, long dates and
  a small table at 390 px, light; the dark render had no overflow either. Text was injected into a page, not saved.
- `screens/portfolio-print.png`: the exported portfolio printed to PDF with Telugu and rupee, pound and euro text. The
  export uses the reader's installed fonts, so another machine may differ.
- Resume and cover-letter PDFs use their own fonts and were not changed.

## Not checked

- No screen-reader pass. No user has judged the look. No pixel-diff visual baseline.
- Contrast and structure come from axe on the journeys, which finds only what it can compute.
- No load or concurrency measurement. Timings come from one busy laptop.
- The browser-extension spec and walkthrough capture are opt-in and were skipped.
- Nothing live: see `report.md` section 3.
