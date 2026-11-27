# Roadmap

Phases follow the owner's brief (section 11), treated as a starting hypothesis and refined by evidence. Status is what the repository shows today, not a plan. Where evidence is partial the row says so. Estimates are ranges for one experienced engineer working with an AI assistant, **low confidence**: they assume the inherited Reactive Resume foundation behaves as audited, no external source is approved, and legal/privacy reviews run in parallel. They are not delivery dates.

| Phase                                        | Status                                              | Evidence                                                                                                                                                                                                                                                                                             |
| -------------------------------------------- | --------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0 Evidence and audit                         | **Done** (gate passed)                              | `repository-audit.md`, `docs/audit/*`, committed `b5d797f`                                                                                                                                                                                                                                           |
| 1 Product specification and architecture     | **Written, owner review pending**                   | All twelve documents exist (`product-requirements`, `architecture`, `data-model`, `region-support`, `integration-policy`, `threat-model`, `roadmap`, `backlog`, `acceptance-criteria`, `launch-checklist`, `decisions`, `progress`). First versions: threat-model items marked open have no test yet |
| 2 Secure foundation                          | **Largely inherited, partly verified**              | Spike and test runs in `spike-reactive-resume.md`, `progress.md`; auth, storage and rate limits inherited; upstream CI and observability not reviewed                                                                                                                                                |
| 3 Resume Studio vertical slice               | **Inherited; gate evidence partial**                | Create, edit, reopen, DOCX export through the API are tested (`journey.integration.test.ts`); PDF export checked in the spike; import review and browser editing not re-verified for lol                                                                                                             |
| 4 Jobs, internships, tracking                | **In progress**                                     | Manual intake done (D-022). No external source (blocked on terms, owner decision). Gate met with all sources off (see below)                                                                                                                                                                         |
| 5 AI assistance                              | **Groundwork started; inherited, not yet accepted** | Upstream has job reading, matching, proposals with diff, cover-letter drafts and usage metering. Guardrail layers and call sites reviewed (`ai-evaluation.md`); 14 claim-check fixtures pass; nothing tested with a real model                                                                       |
| 6 Multi-market validation and beta hardening | **Started**                                         | Country concepts separated (D-009, D-019); market config exists with no verified sources (`markets.ts`)                                                                                                                                                                                              |
| 7 Advanced capabilities                      | Not started                                         | Upstream has interview and offer code, unreviewed                                                                                                                                                                                                                                                    |
| 8 Production readiness                       | Not started                                         |                                                                                                                                                                                                                                                                                                      |

---

## Phase 4: Jobs, internships and tracking (current)

**Objective.** A user can capture any job or internship, review it, and carry it through to a recorded application with the exact resume version used, with no dependency on an external source.

**Dependencies.** Phase 2 auth, ownership filters and storage; Phase 3 versioned resumes; D-007 immutable sent versions.

| In scope                                                                                        | Out of scope for this phase                                  |
| ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| Manual capture: pasted text, optional link (not fetched), structured details, job vs internship | Any server-side fetching of links or boards                  |
| Provenance: original text, how it was saved                                                     | Scraping, login automation, CAPTCHA handling                 |
| Review, edit, reopen, list, filter by kind, duplicate warnings                                  | Cross-source duplicate merging (needs source records, D-006) |
| Link or create the application and the resume version (existing flow)                           | Saved searches and alerts (backlog B-4.3)                    |
| Source registry with approval gates                                                             | Enabling any source (needs written authorization)            |

**Deliverables (done).** Schema and migration `20261118061232_opportunity_intake`; `opportunity.ts`, `job-sources.ts`; API: `applications.create/update` fields, `findDuplicates`, `kind` filter; UI: Save a job dialog, edit form, detail facts and provenance, Jobs/Internships filter; `docs/integration-policy.md`.

**User-visible acceptance (verified).** Paste text, add details, save, reopen with every detail intact; unknown shows "Not stated"; a pasted link is kept as a reference with an explicit "not opened" note; a likely duplicate is shown with the option to open it; a resume is linked and Applied records the exact version; another account sees nothing.

**Tests.** Unit: `opportunity.test.ts` (schema and web), `job-sources.test.ts`. Real PostgreSQL: `intake.integration.test.ts` (9 cases, including cross-user denial and "never opens a link with the operator switch on"). Browser: `tests/e2e/specs/job-intake.spec.ts`. Run results are in `progress.md`.

**Security and privacy checks.** Ownership on every read and write; strict zod validation (country, currency, dates, pay semantics); text rendered as text; `intake` cannot be written by a client; no outbound request when a link is saved.

**Remaining before the exit gate.** First verified permitted source (blocked: owner authorization), saved searches, salary and seniority filters, freshness and expiry for sourced jobs, reminders review.

**Estimate.** Remaining Phase 4: 2–4 weeks if one ATS-board source is approved, 1–2 weeks without a source. Confidence: low–medium.

**Exit gate.** The core workflow completes with every optional source off. _Met for manual capture; the "first verified source" item stays open and does not block the gate._

---

## Other phases (objectives and gates)

Each phase below also needs, before it starts, a written scope, tests and security checks of the kinds above. Estimates assume the earlier phases hold.

| Phase | Objective                                     | Key scope                                                                                                                                                                                                                                                 | Exit gate                                                                           | Estimate (confidence) |
| ----- | --------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- | --------------------- |
| 1     | Specs good enough to build and review against | Product requirements, architecture, threat model and data-flow map, acceptance criteria, launch checklist; MVP/non-MVP split (D-012)                                                                                                                      | Owner reviews the five missing documents                                            | 1–2 weeks (medium)    |
| 2     | Foundation trustworthy for real personal data | Review upstream CI and logging, private-storage links, parser isolation and limits, account export and deletion, retention                                                                                                                                | Cross-user denial and parser-limit tests pass in CI; secrets and logs reviewed      | 2–4 weeks (low)       |
| 3     | Resume Studio proven for lol                  | Browser editing journey, autosave and undo scope, import review, PDF/DOCX validation, accessibility pass                                                                                                                                                  | A real user creates, edits, saves, reopens and exports without loss (browser test)  | 1–3 weeks (medium)    |
| 5     | Truthful, controlled AI                       | Audit existing AI paths against the no-fabrication rules; evaluation fixtures with synthetic personas; per-change accept/reject; usage limits                                                                                                             | Fixtures show no invented metrics, dates or employers; prompts treat inputs as data | 3–5 weeks (low)       |
| 6     | Markets and beta                              | Validate US, UK, India, selected European countries and Australia configs; per-country source coverage disclosure; locale and currency checks; privacy and security launch review; accessibility and mobile tests; billing only after workflow validation | Each launched country has a passed checklist and honest coverage text               | 4–8 weeks (low)       |
| 7     | Advanced                                      | Interview workspace, optional email/calendar (minimal scopes), offer comparison in original currencies, expanded permitted sources, user-approved application integrations                                                                                | Each integration passes `integration-policy.md`                                     | 6–12 weeks (low)      |
| 8     | Rollout                                       | Backup restore test, runbooks, load and security tests, support workflows, country gates, go/no-go checklist                                                                                                                                              | Evidence-based go/no-go signed by the owner                                         | 3–6 weeks (low)       |

## Dependency notes

- Real job sources need the owner's written authorization (integration policy) and are **not** needed for Phases 4 (gate), 5 or 7 to proceed.
- Billing waits for Phase 6 validation. Public launch waits for the privacy/security review, which this repository cannot declare complete; it needs qualified legal review.

---

## Release reconciliation (2026-11-18)

Scope of this release candidate: the **manual-intake product** (no automated job discovery, no live AI provider, no payment provider). Classes: **V** implemented and verified here; **U** implemented but unverified (needs something external, or only partly exercised); **L** missing and locally executable; **B** blocked by a specific external dependency (`external-dependencies.md`); **X** explicitly excluded from this release. A blocked integration does not block the rest of its phase. "Verified" means a test or run on this revision, in `progress.md`.

### Phase 1: specification

| Requirement                                                                                                                                                                    | Class       | Evidence or note                                      |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------- | ----------------------------------------------------- |
| Product requirements, architecture, data model, region support, integration policy, threat model, roadmap, backlog, acceptance criteria, launch checklist, decisions, progress | V (written) | Owner review of the specifications is pending         |
| Data-flow and subprocessor inventory                                                                                                                                           | V           | `data-flows.md`; third-party terms **U/B** (E-3, E-4) |
| Operations and recovery documentation                                                                                                                                          | V           | `operations.md`                                       |

### Phase 2: secure foundation

| Requirement                                                  | Class                                                                                   | Evidence or note                                                                 |
| ------------------------------------------------------------ | --------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Authentication, ownership on every record, cross-user denial | V                                                                                       | integration suites, e2e `job-intake`, `workspace-tabs`, `inherited-flows`        |
| Private storage, upload limits                               | V (limits) / U (S3 backend not exercised)                                               | 10 MB and 25 MB caps tested; local storage only                                  |
| Parser limits and isolation                                  | V (limits, concurrency cap) / X (separate worker process)                               | Risk-based decision below                                                        |
| Logging free of document content                             | V (model, export, billing paths) / L (line-by-line review of every inherited log call)  | `log-redaction.ts` and its tests                                                 |
| Rate limits                                                  | V                                                                                       | per-account ceiling and specific limits, `load-check.mjs`                        |
| CI and observability                                         | L (review upstream workflows, add error monitoring choice) / B (alerting needs hosting) | `external-dependencies.md` E-7                                                   |
| Account export and deletion                                  | V                                                                                       | `backup.integration.test.ts`, `intake.integration.test.ts`, e2e `account-backup` |

### Phase 3: Resume Studio

| Requirement                                        | Class                                                                                              | Evidence or note                                                        |
| -------------------------------------------------- | -------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| Structured editing, live preview, autosave, reopen | V                                                                                                  | e2e `section-editing`, `builder-save-navigation`                        |
| Versions, restore, sent versions immutable         | V                                                                                                  | `journey.integration.test.ts`, `documents/service.integration.test.ts`  |
| Exports PDF, DOCX, JSON                            | V                                                                                                  | e2e `pdf-text`, `json-export-import`; `packages/pdf`, `docx`            |
| Import with review                                 | V (parsers, limits) / U (AI import, needs a provider)                                              | `service.import-hardening.test.ts`                                      |
| Cover letters: edit, save, reopen, versions        | V                                                                                                  | e2e `inherited-flows`; `cover-letters/service.integration.test.ts` (22) |
| Cover-letter drafting by AI                        | U                                                                                                  | request construction and limits tested; model unverified (E-3)          |
| Accessibility and keyboard                         | V (17 screens, axe, no keyboard traps) / B (screen reader needs a person and assistive technology) | `accessibility*.spec.ts`, `accessibility.md`                            |

### Phase 4: jobs, internships, tracking

| Requirement                                                      | Class | Evidence or note                         |
| ---------------------------------------------------------------- | ----- | ---------------------------------------- |
| Manual capture, job vs internship, provenance, duplicates        | V     | D-022                                    |
| Application pipeline, history, follow-ups, deadlines, interviews | V     | `next-step` tests, e2e `inherited-flows` |
| Exact resume version recorded                                    | V     | D-007, D-017                             |
| Saved searches; salary and seniority filters                     | L     | backlog B-4.3                            |
| Permitted job source                                             | B     | E-1; **not required for this release**   |

### Phase 5: AI assistance

| Requirement                                                       | Class                                                            | Evidence or note                              |
| ----------------------------------------------------------------- | ---------------------------------------------------------------- | --------------------------------------------- |
| Guardrails, proposals, claim check, limits, logging               | V (deterministic)                                                | `ai-evaluation.md`, 14 claim fixtures         |
| Model-in-the-loop quality, injection resistance, matching quality | U / B (E-3)                                                      | explicitly pending                            |
| Usage allowance enforced on the server                            | V                                                                | D-024, D-026, `allowance.integration.test.ts` |
| Interview preparation, practice, debrief                          | V (screens, persistence, ownership, no-AI states) / U (AI parts) | e2e `workspace-tabs`, `inherited-flows`       |

### Phase 6: markets and beta

| Requirement                                     | Class                                                                                              | Evidence or note      |
| ----------------------------------------------- | -------------------------------------------------------------------------------------------------- | --------------------- |
| Separate country concepts; honest coverage text | V                                                                                                  | D-009, `CoverageNote` |
| Market configs per country                      | U (config exists; per-country validation and legal review pending, E-4)                            | `markets.ts`          |
| Plans, entitlements, plan page, webhooks        | V (with a fixture) / U (no real provider) / B (E-8)                                                | D-027                 |
| Accessibility and mobile-width checks           | V (listed screens) / B (screen reader)                                                             | `accessibility.md`    |
| Translations                                    | U: English only is complete; the other locale catalogs hold extracted, mostly untranslated strings | not a launch claim    |

### Phase 7: advanced

| Requirement                              | Class      | Evidence or note                              |
| ---------------------------------------- | ---------- | --------------------------------------------- |
| Offers in original currency and period   | V          | e2e `inherited-flows`, `career-offer.test.ts` |
| Interview workspace                      | V (non-AI) | above                                         |
| Optional email and calendar integrations | X          | not in this release                           |
| User-approved application integrations   | X          | D-008                                         |
| Expanded permitted sources               | B          | E-1                                           |

### Phase 8: production readiness

| Requirement                                                          | Class                 | Evidence or note                         |
| -------------------------------------------------------------------- | --------------------- | ---------------------------------------- |
| Local backup and restore drill, migration on existing data           | V                     | `operations.md`                          |
| Bounded local load and concurrency check                             | V                     | `operations.md`                          |
| Health and readiness checks                                          | V                     | liveness and readiness split             |
| Cloud restore, alerting, deployment, rollback on real infrastructure | B (E-7)               | procedures written, **not** exercised    |
| Security review by an independent party, penetration test            | B / L (owner decides) | not done                                 |
| Go/no-go                                                             | not given             | gates in `launch-checklist.md` are unmet |

### Excluded from this release

Mobile app, public resume sharing and custom domains, OAuth provider and MCP server (D-012), automatic job feeds, automated submission, email and calendar integrations, a separate parser worker process.

### Risk-based decision on parser isolation

The parsers read a user's **own** files, so the realistic threats are one account tying up the server, and a malicious file exploiting a parser bug. PDF parsing already runs under size, page, time and (now) concurrency limits, on a pdf.js version without the old eval-based font loader; Word files are read with zip limits and never executed; browser-side parsing runs in a worker on the user's own device. A separate worker process would add operations cost without removing a threat these limits leave open for a private, single-tenant-per-file service. **Revisit it before any feature that parses another party's file for a different user**, such as shared résumé import or an inbound mail parser.
