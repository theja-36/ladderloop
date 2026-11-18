# Data Model (Phase 1, partial)

Status: covers the entities the core journey uses and the country concepts added in the journey slice. Other entities from the brief (jobs vs. source records, interviews, offers, billing, consent, audit) are listed at the end as not yet modelled or inherited without review.

Source of truth: `packages/db/src/schema/*.ts` (Drizzle), with migrations in `migrations/`. Every user-owned table has a `user_id` foreign key with `ON DELETE CASCADE`, so deleting an account removes everything it owns. Server procedures filter by the authenticated user (`protectedProcedure` in `packages/api/src/context.ts` and owner filters in each service).

## Country and locale concepts (D-009)

These are separate fields. Changing one never changes another.

| Concept | Where | Set by | Notes |
|---|---|---|---|
| Country of residence | `user.residence_country` (ISO 3166-1 alpha-2, nullable) | The user (Settings → Preferences; `PATCH /auth/profile`) | Added in migration `20261117203031_residence_and_billing_country`. Never inferred. |
| Target employment countries | `career_profile.data.searchRegions` (up to 3, ISO alpha-2; `[]` = anywhere; unset = not chosen) | The user (Career → Preferences) | **No longer inferred from the time zone** (`packages/utils/src/region.ts`, `packages/api/src/features/web-access/regions.ts`). Searches target exactly this list. |
| Interface language | `user.locale` | The user | Translation availability is separate from market support. |
| Display timezone | `user.timezone` (IANA, default `UTC`) | The user | Used for interview times and reminders only. |
| Formatting locale per market | `MARKETS[].formattingLocale` (`packages/schema/src/markets.ts`) | Configuration | A default; not the interface language. |
| Billing country / currency | `user.billing_country`, `user.billing_currency` (nullable) | **Billing only** (not built) | Better Auth fields with `input: false`: the profile can't set them. Not inferred from residence. |
| Salary currency and period | Per job/application and per offer, in the currency stated; `career_profile.data.minimumSalary` (amount + currency + period); application profile `requestedSalary` | The user or the source | Original currencies are kept; there is no cross-currency conversion. |
| Hosting region | Deployment configuration (not per user) | The operator | Not yet a field. A region change is never presented as migrating stored data. |
| Work authorization | Application profile, per-country rows (`countryCode`, `authorized`, sponsorship) | The user, optional | Never inferred. Not changed by residence or target countries. |

## Journey entities

| Entity | Table(s) | Key relations | Immutability |
|---|---|---|---|
| User | `user` (+ Better Auth `session`, `account`, `two_factor`, `passkey`, `apikey`) | Owns everything below | — |
| Resume | `resume` (`data` JSONB validated by `resumeDataSchema`) | `user_id`; optional `application_id` | Editable |
| Resume version | `resume_version` (`kind`: created, auto, named, imported, ai, restored, before-restore, **sent**) | `resume_id` → resume (cascade); `user_id` | `sent` versions are written only by the server when an application reaches Applied, can't be renamed or deleted through the API, and are never pruned |
| Cover letter / version | `cover_letter`, `cover_letter_version` (same kinds incl. `sent`) | as above | as above |
| Application (job + tracking) | `application` (company, role, `source_url`, `job_description`, status/lane, activity timeline, `trashed_at`) | `resume_id`, `cover_letter_id` (set null on delete); **`sent_resume_version_id`**, **`sent_cover_letter_version_id`** | The sent IDs are server-written only (not in the editable DTO); relinking a different resume after submission is refused |
| Pipeline | `application_pipeline`, `application_lane` | per user | — |

### D-007: what keeps a sent version alive

A resume or letter whose sent version an application points at **cannot be deleted for good**, through any path:

- "Delete now" refuses with `DOCUMENT_SENT` (409).
- "Delete forever" and "Empty Trash" skip the document and report `kept`.
- The 30-day Trash expiry never selects it, so kept documents can't starve the sweep.

The guard is a single predicate (`packages/api/src/features/documents/sent-records.ts`) used in both the selects and the `DELETE` statements. An application in its own Trash still protects the document, because it can be restored. Deleting the application for good releases it. Deleting the account removes everything.

Tests: `packages/api/src/features/documents/service.integration.test.ts`, `packages/api/src/features/applications/journey.integration.test.ts`, and the unit tests in `documents/service.test.ts` and `resume/service.test.ts`.

## Not yet modelled, or inherited without review

- Separate raw job **source records** vs. normalized jobs (D-006). Today a job is an `application` row, plus `career_opportunity` for discovered postings.
- Internship-specific fields, saved searches, duplicate detection with provenance.
- Interviews and offers (upstream has `career-offer` and interview rounds in the timeline; not reviewed).
- Consent records, subscriptions, usage limits and entitlements, admin audit events, integration connections.
- Hosting region and data-transfer arrangements.
