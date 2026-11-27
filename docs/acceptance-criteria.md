# Acceptance Criteria

How each phase is accepted. "Verified" cites a test or run in `progress.md`. A phase is not done until its exit gate has evidence.

## Phase 1: specification

- Documents exist and are reviewed by the owner: `product-requirements.md`, `architecture.md`, `data-model.md`, `region-support.md`, `integration-policy.md`, `threat-model.md`, `roadmap.md`, `backlog.md`, `acceptance-criteria.md`, `launch-checklist.md`, `decisions.md`, `progress.md`. _Written; owner review pending._

## Phase 2: secure foundation

- Cross-user access is denied on every user-owned read and write (test per feature).
- Uploads are validated and parsed under byte, page and time limits, with malformed-file tests.
- Account export and deletion work and are tested; retention and backup deletion are written down.
- CI runs lint, types, unit, real-database and browser tests on every change. _Upstream CI not yet reviewed._

## Phase 3: Resume Studio

- A real user creates, edits, saves, reopens and exports (PDF, DOCX) a resume with no data loss, in a browser test. _API-level evidence only so far._
- Autosave state is visible; undo scope is defined; imports are reviewed before saving; unsupported or scanned files give an explained error.

## Phase 4: jobs, internships, tracking

- Manual capture of a job and an internship with every detail optional and unknown kept unknown. **Verified.**
- A saved link is not fetched and is described as a reference. **Verified** (API, unit, browser).
- Reopen shows every detail intact; provenance and the original text are kept. **Verified.**
- Likely duplicates are shown without blocking; the same link is refused. **Verified.**
- A resume is linked and Applied records the exact version, which later edits and deletion cannot change. **Verified.**
- Another account sees and changes nothing. **Verified.**
- The core workflow completes with every external source off (gate). **Met.**
- First permitted source, saved searches, freshness and expiry. _Open; the source is blocked on owner authorization._

## Phase 5: AI assistance

- Every AI edit shows before and after and needs acceptance; unsupported claims are shown. _Inherited; re-verify._
- Fixtures with a synthetic persona and traps show no invented metric, date, employer, degree or authorization passes unflagged (checker: **verified**; model: not run).
- Postings and resumes containing instructions do not change model behavior (model run required).
- Usage limits, consent copy and the subprocessor list exist.

## Phase 6: markets and beta

- Each launched country has a passed checklist (`launch-checklist.md`), correct formatting and currency behavior, and honest source-coverage text. **Coverage text verified** for the countries field and intake form.
- Accessibility (keyboard, screen reader, contrast) and mobile-width checks pass for the core journey.
- Billing and entitlements only after the core workflow is validated.

## Phase 7 and 8

As in `roadmap.md`. Phase 8 requires a backup restore test, runbooks, load and security tests and an evidence-based go/no-go signed by the owner.

## Added 2026-11-18: billing, operations and accessibility criteria

- **Billing foundation (Phase 6).** Entitlements are decided on the server; a client cannot change a plan; a duplicate, stale or forged webhook changes nothing; with no provider configured the plan page says so and offers no checkout. _Verified with a fixture; a real provider is unverified (E-8)._
- **AI allowance.** Exact under concurrency, UTC week, unaffected by time-zone changes, 0 = no limit, provider tests exempt. _Verified._
- **Operations (Phase 8, local part).** A synthetic backup restores with no mismatches; migrations apply to existing data; a bounded load run shows no 5xx, exactly-once for concurrent identical saves, and a per-account ceiling. _Verified locally; cloud-side acceptance pending._
- **Accessibility.** No serious or critical axe violations and no keyboard traps on 17 listed screens plus the front page; skip link works; phone-width screens do not scroll sideways. _Verified. A screen-reader pass is pending and is not replaced by these checks._
