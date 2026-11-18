# Reuse Matrix (Phase 0)

The legend and the gate are at the bottom of this page. No code has been incorporated yet: every row below is a **proposal** pending the Phase 0 gate.

## Capability → best evidence → proposed action

| Product capability (module) | Best source found | Evidence (file) | License | Proposed action | Notes / gaps |
|---|---|---|---|---|---|
| Canonical resume schema (B) | reactive-resume | `packages/schema/src/resume/data.ts:836` `resumeDataSchema` (Zod) | MIT | **Adopt** | Add provenance links from bullets to profile facts. Add region defaults (CV vs resume, photo, DOB omission). |
| Structured editor, live preview, reorder (B) | reactive-resume | `apps/web/src/features/resume/builder/*`, `@dnd-kit/*` deps | MIT | **Adopt** | Autosave/undo scope to be verified in spike (`builder/draft.ts`) |
| Version history + "sent" snapshot (B, E) | reactive-resume | `packages/api/src/features/resume/version-history.ts`; `application.sentResumeVersionId` (`packages/db/src/schema/applications.ts:80`) | MIT | **Adopt + harden** | FK is `onDelete: set null`. We need sent versions to be undeletable while referenced (see decisions D-007). |
| Idea: frozen copy of what was sent | dossier | `prisma/migrations/20261102091439_application_frozen_copy` | AGPL | **Reimplement idea only** | Already satisfied by RR sent versions plus our immutability rule |
| PDF export (B) | reactive-resume | `packages/pdf/src/server.tsx` (`@formepdf/core` 0.31.0, harfbuzz subsetting) | MIT (+ **@formepdf license unverified**) | **Adopt, conditional** | Fallback: rendercv (Typst, MIT) or Chromium print |
| DOCX export (B) | reactive-resume | `packages/docx` (`docx` lib) | MIT | Adopt as a separate validated milestone | Validate output in Word/LibreOffice; wordcraft's tests are a fidelity reference only |
| Import PDF/DOCX/LinkedIn-export/JSON Resume + review (B) | reactive-resume | `packages/import/src/{pdf-geometry,pdf-lines,docx-text,linkedin,json-resume,review}.ts` | MIT | **Adopt + isolate** | Parsing must run with size/time limits in an isolated worker (threat model) |
| AI proposals, unsupported-claim flags, per-edit accept (B, Phase 5) | reactive-resume | `packages/resume/src/proposals.ts` (`UNSUPPORTED_CLAIM_KINDS`, `RequirementCoverage`), `word-diff.ts` | MIT | **Adopt** | Add evaluation fixtures and an injection test corpus |
| AI disclosure of data sent per task | reactive-resume | `packages/schema/src/career-disclosure.ts` `DISCLOSURE_ITEMS` | MIT | **Adopt** | Feeds the subprocessor/data-flow docs |
| Career profile & reusable facts (A) | reactive-resume | `career_profile`, `career_fact`, `career_story`, `career_artifact` tables (`packages/db/src/schema/career.ts:36–100`) | MIT | **Adopt + extend** | Add explicit provenance (source doc, user-confirmed flag) |
| Work authorization / sponsorship prefs (A) | reactive-resume | `packages/schema/src/application-profile.ts:28,33` | MIT | Adopt + extend | Make it **per target country**, optional, user-controlled visibility |
| Multi-country model (§6) | **none found** | — | — | **Build new** | No repo models residence, target countries, hosting region, billing country and locale separately |
| Manual job capture / pasted JD (D) | reactive-resume | `packages/api/src/features/applications/posting.ts`, `packages/import/src/job-posting.ts` | MIT | **Adopt** | — |
| Opportunity records with source + first/last seen (D) | reactive-resume | `careerOpportunity` (`career.ts:173`) | MIT | Adopt + extend | Add a separate raw `job_source_record` table vs. normalized `job` (D-006) |
| Job ↔ listings, repost review (D) | job-tracker-main 2 | `apps/api/app/core/schema.sql` (`jobs`, `listings`, `events`) | MIT | **Reimplement idea** | Python, won't drop in |
| First permitted source: Greenhouse/Lever/Ashby public boards (D) | jobsync | `src/lib/scraper/{greenhouse,lever,ashby}/index.ts` | MIT | **Reuse isolated module** (with attribution) or reimplement | Terms-of-use review needed for commercial aggregation. Do **not** reuse bundled `companies.json` lists without provenance. |
| Licensed job APIs (Adzuna, JSearch) | dossier (idea only) | README | AGPL | Reimplement from vendor docs | Commercial API terms review per country |
| Application pipeline, Kanban/table (E) | reactive-resume | `applicationPipeline`, `applicationLane` (`applications.ts:16–50`) | MIT | **Adopt + map** | Map to the required statuses: Saved→…→Accepted/Rejected/Withdrawn |
| Tasks/reminders/contacts/interview rounds (E, F) | jobsync | Prisma `Task`, `Activity`, `JobStage*`, `Contact` | MIT | Reference / selective reimplementation | RR has schedule/notifications. Compare in Phase 4. |
| Approval-gated application submission (§7) | JobCtrl | `features/applications/inspection.py:23` manual-action states | AGPL | **Reimplement idea only** | MVP is assisted prep + external link + manual confirmation |
| Principles: dedupe before apply, never guess answers, never touch CAPTCHA | seekter | `README.md`, `MANIFESTO.md` | MIT | Reference (policy text) | — |
| Auth (users, sessions, 2FA, passkeys, OAuth) | reactive-resume | `packages/auth`, `packages/db/src/schema/auth.ts` (better-auth 1.7.23) | MIT | **Adopt** | Disable OAuth-provider/MCP server features at MVP unless needed |
| Rate limiting | reactive-resume | `packages/api/src/middleware/rate-limit`, `public-render-rate-limit.ts` | MIT | Adopt | Verify coverage of auth and AI endpoints |
| AI usage metering (G) | reactive-resume | `ai_usage` table (`packages/db/src/schema/ai-usage.ts`) | MIT | Adopt + extend | Server-side entitlements still to build |
| Billing (G) | jobseek (Stripe, reference), OpenApply (Stripe in functions) | manifests | MIT | **Build new, late** | Not before the core workflow is validated |
| Interview practice / offers (F) | reactive-resume | `career-practice.ts`, `career-offer.ts` | MIT | Adopt later (Phase 7) | Offers must keep original currencies; no FX equivalence claims |
| Typst rendering | rendercv | `src/`, `schema.json` | MIT | Fallback only | — |
| LinkedIn / Indeed automation, stealth browsers | AutoApply, Auto_job_applier, EasyApplyJobsBot, JobScout, JobNavigator, jobseek crawler, job_pilot | see audit §15–22 | various | **Reject** | Violates integration policy |

## Added 2026-11-18 (full audit and vendor-terms check)

| Product capability (module) | Best source found | Evidence | License | Proposed action | Notes / gaps |
|---|---|---|---|---|---|
| Job intake without a third-party licence (C) | Our own: user pastes a URL or text; saves a job from a page | n/a | n/a | **Build first** | Needs no source licence. Fits the first journey slice. |
| Source registry with per-source terms status (C) | dossier `SOURCE_INFO` (countries, quota, attribution, terms status) | `audit/dossier-main.md` | AGPL | **Reimplement idea only** | Only sources whose terms status is `permitted` may be enabled. Default `unreviewed`. |
| Employer ATS boards: Greenhouse, Lever, Ashby (C) | Vendor docs; JobSync adapters (MIT) as reference | `audit/source-terms-verification.md` | MIT (JobSync code) | **Reimplement in TypeScript, behind the registry, after terms review** | APIs are public but grant no aggregator licence; no rate limits published. Owner decision plus vendor terms read first. |
| Adzuna feed (C) | Adzuna API | `audit/source-terms-verification.md` | Vendor terms | **Hold** | Licence needed for a revenue-generating product after a 14-day trial; country list and rate limits unverified. |
| Liveness, attempts with `file_sha256`, `uncertain` state (D, E) | jobfindsme | `audit/jobfindsme-main.md` | MIT | Reimplement idea | Fits the immutable sent-version rule. |
| Listings / events / advisory duplicate keys / reviewed merges (D) | job-tracker-main 2 | `audit/job-tracker-main-2.md` | MIT | Reimplement idea | See D-006. |
| Validate invented metrics, dates, titles, employers (B) | JobCtrl | `audit/JobCtrl-main.md` | AGPL | Reimplement idea only | Supports the no-fabrication rule. |
| Exact-version approval, dry-run form inspection, at-most-once send, duplicate blocking, LLM daily budget (E, G) | JobCtrl | same | AGPL | Reimplement idea only | |
| AI evaluation cases, approve/reject operations (B, G) | CareerDesk | `audit/CareerDesk-main.md` | MIT | Reference | Design for our own eval set with synthetic personas. |
| Single server-side entitlement predicate (G) | jobseek | `audit/jobseek-main.md` | MIT (code); CC BY-NC (job data) | Reimplement idea; never use its data | |
| ATS text-extraction test corpus method | rendercv `scripts/ats_proof/` | `audit/rendercv-main.md` | MIT | Reference method | Useful for export tests; no ATS-acceptance claims. |
| DOCX fidelity reference | wordcraft `crates/docx` | `audit/wordcraft-main.md` | MIT OR Apache-2.0 | Reference | Rust; not adopted. |
| Research backlog of sources to evaluate | Massive-Job-Internship-Sites list | `audit/Massive-Job-Internship-Sites-main.md` | Apache-2.0 (list text) | Reference | Each listed site's own terms apply; the list's claims are unverified marketing. |

## Legend

- **Adopt:** take the code as part of the foundation (Option A fork) or vendored core (Option B).
- **Reuse isolated module:** copy a small, self-contained module with license notice preserved.
- **Reimplement idea:** write new code from our own spec. Do not copy source text. Required for AGPL and for no-license repos.
- **Reference:** read for design understanding only.
- **Reject:** do not use.

## Gate

Nothing in this matrix will be copied into `lol` until you approve the foundation option and the verification spike passes.
