# Product v2: integrated verification

**Revision covered by every result below: the uncommitted working tree on top of commit `b5d797f`, as it stood on
2026-11-19 after the last test edit.** The repository has no remote and nothing from this work is committed, so there is no
revision hash to quote; the tree is what was tested. Earlier results in older documents or in earlier runs are history,
not evidence for this tree, and are labelled as such here. One command repeats all of it:

```sh
TEST_DB_ADMIN_URL=postgresql://postgres:<pw>@127.0.0.1:<port>/postgres pnpm verify:v2 [--quick] [--keep-going]
# WebKit is opt-in (see "Browser coverage"):
E2E_WEBKIT=1 TEST_DB_ADMIN_URL=… pnpm test:e2e:local --project=webkit --workers=2
```

`tooling/verify/v2.mjs` runs, in order: lint (warnings denied), typecheck of every package, package boundaries,
translation catalogs, migration drift, the OpenAPI spec, every package's tests on real PostgreSQL and Redis with the server
contract suite and the D-037 guard named separately, the production build, then the Chromium browser journeys at two
workers, then the Discover journey with sample listings on. A skipped step prints `skipped`, never `pass`. Logs go to
`node_modules/.cache/verify-v2/`.

## Results for the current tree (form filling removed from the helper), 2026-11-27

Uncommitted working tree after D-049, including the removal of the packet file download. Same setup as below. Supersedes every result below.

| Check                                                                                                                          | Result                                                                                |
| ------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------- |
| `verify:v2 --keep-going`, 12 steps                                                                                             | **12 passed, 0 failed, 0 skipped**                                                    |
| Package tests (mobile excluded)                                                                                                | API 3,183; web 1,213 passed, 9 skipped; server 258; tooling 74; other packages passed |
| Browser, Chromium, whole suite, 2 workers                                                                                      | 80 passed, 10 skipped (opt-in specs)                                                  |
| Browser, Discover journey with sample listings                                                                                 | 4 passed, 1 skipped                                                                   |
| Real extension in Chromium (`RUN_CAPTURE_EXTENSION=1`), rebuilt helper (run before the button removal; helper unchanged since) | 1 passed (capture, review, privacy checks)                                            |
| Built `capture-helper.zip`                                                                                                     | Four files: manifest, popup page, popup script, capture script. No filling script     |

**Not rerun on this tree:** the whole WebKit suite. The changes touch the helper and the packet screen;
the WebKit result below is for the previous tree.

## Results for the PREVIOUS tree (strategy pass), 2026-11-27: history

Uncommitted working tree after the last source edit of this pass. PostgreSQL and Redis in Docker, production build,
synthetic accounts, Playwright's own Chromium and WebKit (download approved by the owner). Supersedes every result
below.

| Check                                              | Result                                                                                                                                                       |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `verify:v2 --keep-going`, 12 steps                 | **12 passed, 0 failed, 0 skipped**                                                                                                                           |
| Package tests (20 of 20 tasks, `--filter=!mobile`) | API 3,183; web 1,212 passed, 9 skipped; server 258; other packages passed                                                                                    |
| Browser, Chromium, whole suite, 2 workers          | 80 passed, 10 skipped (opt-in specs)                                                                                                                         |
| Browser, Chromium, specs needing sample listings   | 10 passed, 1 skipped                                                                                                                                         |
| Browser, Chromium, real capture extension          | 1 passed                                                                                                                                                     |
| Browser, **WebKit**, whole suite, 2 workers        | **79 passed, 1 failed**, 10 skipped. The sample-listing specs were not rerun on WebKit                                                                       |
| New specs `guide-and-ai-settings.spec.ts`          | Guide, AI settings and described search: pass on both engines, with axe (no serious or critical), phone width without sideways scroll, no catalogue warnings |
| New endpoints on the review server                 | Median 5 to 12 ms, 95th 6 to 16 ms over 30 calls with 5 applications. **Not a load or performance claim**                                                    |

**Open: intermittent WebKit contrast failure.** In the whole-suite run, `accessibility-extended` reported two controls on
Career at 2.07:1 (faded text). Rerun alone it reported no violations (3 passed). The Career page was not changed in this
pass. Cause not established.

**Did not pass first time (this pass):** lint (three non-null assertions in the new evaluation test); five API tests and
four more in another file whose fake databases could not read the new AI preference; one first full run under load
averages above 100 (other projects' containers on the same machine) had two web unit timeouts or knock-on failures and
two Chromium failures (`discover.spec.ts` slow-save, `pdf-text.spec.ts` connection reset), all passing on rerun. The two
cover-letter specs that failed on WebKit in the baseline run earlier in the day passed.

**Not verified:** anything with a live source, a real model, real email, a screen reader or a real device.

## Results for an EARLIER tree (M1–M8 and the core-screen redesign), 2026-11-19: history

**Tree covered:** the uncommitted working tree on top of `b5d797f` after the last source edit of this pass (onboarding
header layout, pipeline tiles, failed-read reason codes). The production build `pnpm build` used for the browser run and
the review environment at http://localhost:3100 is that tree. Nothing is committed, so there is no hash to quote.

| Check                                                                                                                                                                                         | Result on this tree                                                                                                                                                                                                                                                                                                                       |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Lint, warnings denied                                                                                                                                                                         | Pass                                                                                                                                                                                                                                                                                                                                      |
| Typecheck, 21 tasks                                                                                                                                                                           | Pass                                                                                                                                                                                                                                                                                                                                      |
| Package boundaries                                                                                                                                                                            | Pass (2,257 files, 22 packages)                                                                                                                                                                                                                                                                                                           |
| Translation catalogs                                                                                                                                                                          | `lingui:extract` then `lingui:check`: in sync. A first browser run caught the new Alerts strings showing as raw IDs because they had not been extracted: a real defect, fixed                                                                                                                                                             |
| OpenAPI spec                                                                                                                                                                                  | `pnpm docs:gen` run; no contract change from this pass (`docs/spec.json` differs from the tracked copy only by earlier Discover work)                                                                                                                                                                                                     |
| Every package's tests, real PostgreSQL, forced, `--filter=!mobile`                                                                                                                            | **Pass, 20 of 20 tasks** (API 3,144 tests, web 1,207 passed / 9 skipped, server 258, pdf 492, and the rest) on an otherwise idle machine                                                                                                                                                                                                  |
| The three suites that timed out in the first run                                                                                                                                              | Pass in the full run above. Cause was machine load from my own concurrent work, not a defect; not re-attributed to anything else                                                                                                                                                                                                          |
| New ingestion tests (failed read leaves listings open and is not retried at once; three complete misses close, closed stays stored, return reopens; two simultaneous ticks read a board once) | Pass (listings folder: 12 files, 132 tests)                                                                                                                                                                                                                                                                                               |
| Browser, **Chrome (Chromium engine, installed Google Chrome, not Playwright's bundled build)**, whole suite, 2 workers, sample listings on                                                    | **70 passed, 4 skipped, 13 failed.** All 13 are the "host WebKit" form-fill specs, which cannot start without the WebKit browser                                                                                                                                                                                                          |
| Browser, **WebKit**                                                                                                                                                                           | **Not run on this tree.** Playwright's browsers are no longer on this machine (`~/Library/Caches/ms-playwright` is gone). Downloading them needs your approval, which has not been given. The earlier WebKit results below are for an earlier tree and are not carried forward                                                            |
| `pnpm verify:v2` as one command                                                                                                                                                               | **Not completed clean.** The first run on an earlier state of this tree failed four of twelve steps: two unit-test timeouts (since passed on an idle machine) and two browser steps (missing Playwright browsers). It was not re-run end to end after the browsers went missing. Its individual steps were run separately, as listed here |

Notes on the browser run: it used a temporary local config (since deleted) that pointed the Chromium project at
installed Chrome and turned video off (the ffmpeg recorder is also missing). Four specs that failed only because of the
missing recorder (front page and sign-in accessibility, register-and-log-in, guest resume) passed once video was off.
The 4 skipped are the font-mirror test, the real-extension test, the screenshot walkthrough, and the "no sample data"
Discover test (correctly skipped when sample listings are on; it passed in the earlier run without them).

### New journeys exercised in a browser on this tree

Follow an employer and see it kept after a reload, listed in the filters panel and on Settings → Alerts, then undone; hide
an employer, see its listings leave results, survive a reload, and clear it; set a listing aside with a private reason and
without one, and bring it back; a second account sees none of the first account's choices (list endpoint included); the
same controls from the keyboard; the same controls from the phone listing sheet; the phone tab bar (five destinations,
current one marked, every target at least 44 px, keyboard activation); onboarding to Discover; and the extended
accessibility scans over the new screens (Alerts, applications list, application workspace) at desktop and phone width.
Spec: `tests/e2e/specs/discover-preferences.spec.ts`, `phone-navigation.spec.ts`, `accessibility-extended.spec.ts`.

### Not verified on this tree

WebKit; Safari the product; Firefox; a real phone; a screen reader; any live source (none has ever been read);
background monitoring (none is running); email delivery (outbox mode only, nothing sent).

## Final-tree results (EARLIER tree, before M1–M8 and the redesign: history, not evidence for the current tree)

| Check                                                    | Result                                                                                                                                |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Lint, warnings denied                                    | Pass                                                                                                                                  |
| Typecheck, all 21 tasks                                  | Pass, **forced** (no cache): 21 of 21                                                                                                 |
| Package boundaries                                       | Pass                                                                                                                                  |
| Translation catalogs in sync                             | Pass                                                                                                                                  |
| Migrations: schema and SQL agree                         | Pass                                                                                                                                  |
| OpenAPI spec current                                     | Pass                                                                                                                                  |
| Every package's tests, real PostgreSQL and Redis, forced | **Pass: 6,729 passed, 9 skipped** (the nine are web tests), 12 minutes                                                                |
| Server OpenAPI contract suite; D-037 guard, named        | Pass; Pass                                                                                                                            |
| Production build                                         | Pass, **forced** (no cache): 3 of 3, 1 min 32 s. The step inside `verify:v2` was a cache hit; this separate forced run is the rebuild |
| Browser, **Chromium**, 2 workers, whole suite            | **76 passed, 4 skipped, 0 failed** (3.2 min), after the last test edit                                                                |
| Browser, **WebKit**, 2 workers, whole suite              | **76 passed, 4 skipped, 0 failed** (3.5 min), after the last test edit                                                                |
| Discover journey with sample listings on                 | Chromium: 4 passed, 1 skipped (the "no sample data" test, correctly). WebKit: 4 passed, 1 skipped                                     |

The 4 skipped, in both browsers: the sample-listings test (it needs `FLAG_ENABLE_SAMPLE_LISTINGS=true`, which the extra
step above supplies), the font-mirror test (needs a mirror URL), the real-extension test (Chromium extension harness,
opt-in, and skipped on WebKit by design), and the screenshot-capture walkthrough (opt-in).

Not done in this pass: a full-suite run with sample listings on in both browsers (only the Discover spec was run with the
flag), and a screen reader or real device.

## Browser coverage: what changed, and what the older statements meant

| Statement                                         | What it actually covered                                                                                                                                                                                                                                                                                                                                                                                 |
| ------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Older reports: "Chromium and WebKit"              | The Playwright config has had **one project, `chromium`, since the import commit**; `playwright.config.ts` had not changed. "WebKit" in those reports meant two specs, `form-fill-engine.spec.ts` and `form-fill-paint.spec.ts`, which launch **host WebKit** themselves inside the Chromium project to test form-fill behaviour in that engine. It never meant the application's journeys ran in WebKit |
| `verify:v2` labels in an earlier run of this pass | Said "Chromium, WebKit" for the browser step. That was wrong for the same reason and was corrected to "Chromium"                                                                                                                                                                                                                                                                                         |
| This pass                                         | Added an **opt-in `webkit` project** (`E2E_WEBKIT=1`, `devices["Desktop Safari"]`). The whole suite now runs in it                                                                                                                                                                                                                                                                                       |

Findings from running the journeys in WebKit for the first time (history, now handled):

- **A real accessibility finding:** axe reports Base UI's hidden focus-guard elements on WebKit. They are excluded by
  selector in WebKit runs only, with the reason in `docs/accessibility.md`. This is a library behaviour, recorded, not
  silently removed.
- **Harness artefacts:** Playwright's WebKit follows Safari's default of not tabbing to links, so the keyboard-walk
  "too few stops" measure is recorded but not judged there; the real-extension spec is Chromium-only and now skipped
  explicitly on WebKit.
- **One genuine test weakness in an inherited spec** (an absence check that passes before the page draws, then a
  navigation that interrupts a redirect) surfaced on WebKit and was fixed.

Because the older "Chromium and WebKit" results used a different meaning and an older tree, **none is carried forward**.
Coverage claimed today: Chromium and WebKit (Playwright's engine, not Safari the product) for the application's journeys,
as run above. Not covered: Firefox, real Safari, mobile browsers (a phone-width layout check runs in the two engines).

## What did not pass first time (this pass, kept for the record)

- **Boundaries:** 8 test files imported `vitest` directly and `packages/mcp` used `@reactive-resume/utils` without
  declaring it. Fixed (imports now `vite-plus/test`; dependency declared, lockfile updated offline).
- **Translations:** new Discover and LinkedIn-check text showed raw message ids in the browser until `lingui:extract` ran.
- **Runner:** wrote its logs where Playwright deletes them, and mislabelled the browser step. Fixed.
- **Browser suite under parallelism:** 8, then 3, then 5, then 3, then 3 failures in earlier runs on a loaded machine.
  Diagnosed in `e2e-capacity.md`: four test defects of mine (fixed delays and a locator clash), host capacity for the
  rest, no application defect found, one unexplained long transaction recorded as open.
- **My own specs:** operator spec strict-mode violations, an onboarding persistence race, a PDF-failure test that assumed
  one path of two. All fixed.

## New browser coverage this pass

| Journey                                                  | Spec                        | What is real and what is not                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| -------------------------------------------------------- | --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Operator pause and resume of a source                    | `operator-sources.spec.ts`  | Isolated test database; a **synthetic** source row (never the real registry) and an operator made by setting the role in the test database. Pause is refused to an ordinary account in the browser and by the API; resume restores it; the source row's state is asserted in the database. No live source exists or is contacted                                                                                                                                                       |
| Onboarding resume step: import, review, correct, persist | `onboarding-resume.spec.ts` | The deterministic server path (`career.proposeResumeFacts` and `saveResumeFacts`) with a synthetic resume: facts pulled, one corrected, one left out, saved, and still there after reload; the step persists across reload. Unsupported file refused with a reason; a Word file says it is not read when no AI connection exists; a damaged PDF fails visibly and creates nothing; no resume to read says so. **No model is called, so real model extraction quality is not verified** |
| Welcome questions answered end to end                    | `discover.spec.ts`          | Synthetic account                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| Skip with a slow save                                    | `discover.spec.ts`          | Regression test for a suspected race; the race did not exist                                                                                                                                                                                                                                                                                                                                                                                                                           |
| Digest email default and verification gate               | `discover.spec.ts`          | Real UI; no mail is sent                                                                                                                                                                                                                                                                                                                                                                                                                                                               |

## Authorization coverage, by credential type

| Caller                                                                                                    | Covered by                                                                                                  | Notes                                    |
| --------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| Ordinary account, browser session: cross-user denial on listings, saved searches, state, email preference | `service.integration.test.ts`, `digest-email.integration.test.ts`                                           | Every new owned record filtered by owner |
| Ordinary account: refused source pause, `canManageSources: false`                                         | `service.integration.test.ts`; `operator-sources.spec.ts` (browser)                                         |                                          |
| Operator (admin) browser session: allowed                                                                 | `service.integration.test.ts`; `operator-sources.spec.ts`                                                   | Role read from the database              |
| Admin account via **API key**: refused for pause                                                          | Its own assertion, `method: "apiKey"`                                                                       |                                          |
| Admin account via **OAuth bearer**: refused for pause                                                     | Its own assertion, `method: "bearer"`                                                                       | Neither case stands in for the other     |
| Unsubscribe link: invalid or forged token                                                                 | `digest-unsubscribe.test.ts`                                                                                | Reveals nothing about any account        |
| Application, resume and letter records                                                                    | `intake.integration.test.ts`, `journey.integration.test.ts`, `job-intake.spec.ts`, `workspace-tabs.spec.ts` | Another account sees nothing             |

## In-flight reads and pausing

Pausing stops future reads only. A read already running finishes, stores its listings, records its result, and the
source stays paused. Resume does not clear the lease, so it cannot start a second concurrent read. Cancellation is not
implemented. Details and tests: `source-pause-resume.md`.

## Accessibility

- Axe (WCAG 2.0/2.1 A and AA), serious and critical findings, on 21 screens including Discover, the listing sheet, LinkedIn,
  LinkedIn check and the welcome flow, plus keyboard-trap detection and a phone-width overflow check, in Chromium and
  WebKit. Pass.
- **Automated checks do not establish that the redesign is accessible or that it feels premium.** Axe finds roughly a third
  of issues. Not done: a person using a screen reader or a real phone (V-13 stays open), and your own visual judgement.

## Open items

- V-13 real screen-reader and device pass (needs a person).
- The 19 to 20 second database transaction seen at five workers (see `e2e-capacity.md`).
- A full-suite run with sample listings on, in both engines.
- Everything in layers 3 to 5 of `acceptance-reconciliation.md`: live integrations and production operation.

## Addendum: after the USAJOBS adapter (2026-11-19)

`pnpm verify:v2` re-run on the tree including the disabled USAJOBS adapter: 12 of 12 steps passed. Tests 6,742 passed and
9 skipped (13 more than above: 8 adapter and 5 poller tests); build uncached; Chromium 76 passed, 4 skipped, 0 failed;
Discover with sample listings 4 passed, 1 skipped. Typecheck in that run replayed 17 of 21 from cache; a separate
uncached typecheck of all 21 passed. **WebKit was not re-run** after this change, so the WebKit result above is for the
tree before it. No browser test touches the adapter, which is off and reads nothing.
