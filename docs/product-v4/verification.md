# Product-v4 verification

**2026-11-27**, on the uncommitted tree, one laptop, local PostgreSQL and Redis in Docker. No CI run exists.

## Final run, on the final code

`node tooling/verify/v2.mjs --keep-going`: **12 steps, 0 failed, 0 skipped.**

| Step                                    | Result                                                 |
| --------------------------------------- | ------------------------------------------------------ |
| Lint (deny warnings)                    | Pass                                                   |
| Typecheck, all packages                 | Pass                                                   |
| Package boundaries                      | Pass                                                   |
| Translation catalogs in sync            | Pass                                                   |
| Migrations: schema and SQL agree        | Pass                                                   |
| OpenAPI spec current                    | Pass                                                   |
| Package tests on real PostgreSQL, Redis | Pass: 6,972 tests, 9 skipped, 628 files, 20 packages   |
| Server OpenAPI contract suite           | Pass                                                   |
| Outbound-action guard (D-037)           | Pass                                                   |
| Production build                        | Pass                                                   |
| Chromium journeys and accessibility     | 106 passed, 12 skipped                                 |
| Chromium with sample listings           | 21 passed, 2 skipped (discover and workspace journeys) |

Run separately on the same code:

| Run                                             | Result                 |
| ----------------------------------------------- | ---------------------- |
| WebKit, all journeys                            | 105 passed, 13 skipped |
| WebKit with sample listings (incl. preferences) | 27 passed, 2 skipped   |
| Chromium employer preferences with samples      | 6 passed               |
| Real browser extension, save and fill           | 2 passed (Chromium)    |

The `mobile` package is excluded (`apps/mobile` is untouched upstream code).

**Skipped journeys:** the sample-listing and extension specs skipped in the main runs are covered by the runs above.
Not run anywhere: the font-mirror journey (needs a prepared mirror), the screenshot capture spec, and in WebKit the
offline service-worker journey (Chromium only).

**Accessibility:** axe checks run inside the browser journeys in both engines. No screen-reader pass and no test with
people.

## What failed along the way, and the fix

| Found by           | Failure                                                         | Fix                                    |
| ------------------ | --------------------------------------------------------------- | -------------------------------------- |
| Integrated run     | Four new foreign keys had no index (`db` tests)                 | Migration `20261127213836`             |
| Full test run      | An offers component test did not mock the new notes call        | Mock updated                           |
| Integrated run     | Catalogs lacked the calendar button's text; two journeys failed | `pnpm lingui:extract`                  |
| Phone screenshots  | Application queue had no bottom navigation or header on a phone | Shell exempts `queue`; journey added   |
| Screenshot capture | Spinners were saved as screenshots                              | Script waits for text and paces itself |

The last one was the sign-in rate limit (60 session checks a minute per person), which the script exceeded. The app then
showed its spinner with no message. That was fixed afterwards; see below.

## After this run: session check failure on load (2026-11-28)

The fix for the endless spinner was checked on its own: typecheck, lint, catalogs and boundaries pass; web tests 1246
passed, 9 skipped; Chromium journeys 108 passed, 12 skipped; `session-check-failure.spec.ts` passes in Chromium and
WebKit, and both its cases fail in Chromium with the fix removed. The full integrated run, the sample-listing journeys,
the extension journeys and the other WebKit journeys were not repeated.

## Load measurements

One local run each, empty cache, 1440 px. Useful for size, not as a speed claim. `screens/metrics.json`.

| Page                      | Largest paint | Layout shift | JavaScript transferred | product-v3 JavaScript |
| ------------------------- | ------------- | ------------ | ---------------------- | --------------------- |
| `/dashboard`              | 588 ms        | 0.0101       | 941,441 B              | 919,709 B             |
| `/dashboard/discover`     | 240 ms        | 0.0494       | 834,386 B              | 813,369 B             |
| `/dashboard/applications` | 388 ms        | 0            | 942,742 B              | 926,017 B             |
| `/dashboard/documents`    | 476 ms        | 0.0001       | 853,417 B              | not recorded          |

## Screenshots

`screens/`: 32 screens at 1440, 834 and 390 px (96 files), synthetic data. A sample of them was inspected by eye, not
all.
