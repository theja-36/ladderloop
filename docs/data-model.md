# Data Model (Phase 1, partial)

Status: covers the entities the core journey uses and the country concepts added in the journey slice. Other entities from the brief (jobs vs. source records, interviews, offers, billing, consent, audit) are listed at the end as not yet modelled or inherited without review.

Source of truth: `packages/db/src/schema/*.ts` (Drizzle), with migrations in `migrations/`. Every user-owned table has a `user_id` foreign key with `ON DELETE CASCADE`, so deleting an account removes everything it owns. Server procedures filter by the authenticated user (`protectedProcedure` in `packages/api/src/context.ts` and owner filters in each service).

## Country and locale concepts (D-009)

These are separate fields. Changing one never changes another.

| Concept                      | Where                                                                                                                                                              | Set by                                                   | Notes                                                                                                                                                             |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Country of residence         | `user.residence_country` (ISO 3166-1 alpha-2, nullable)                                                                                                            | The user (Settings → Preferences; `PATCH /auth/profile`) | Added in migration `20261117203031_residence_and_billing_country`. Never inferred.                                                                                |
| Target employment countries  | `career_profile.data.searchRegions` (up to 3, ISO alpha-2; `[]` = anywhere; unset = not chosen)                                                                    | The user (Career → Preferences)                          | **No longer inferred from the time zone** (`packages/utils/src/region.ts`, `packages/api/src/features/web-access/regions.ts`). Searches target exactly this list. |
| Interface language           | `user.locale`                                                                                                                                                      | The user                                                 | Translation availability is separate from market support.                                                                                                         |
| Display timezone             | `user.timezone` (IANA, default `UTC`)                                                                                                                              | The user                                                 | Used for interview times and reminders only.                                                                                                                      |
| Formatting locale per market | `MARKETS[].formattingLocale` (`packages/schema/src/markets.ts`)                                                                                                    | Configuration                                            | A default; not the interface language.                                                                                                                            |
| Billing country / currency   | `user.billing_country`, `user.billing_currency` (nullable)                                                                                                         | **Billing only** (not built)                             | Better Auth fields with `input: false`: the profile can't set them. Not inferred from residence.                                                                  |
| Salary currency and period   | Per job/application and per offer, in the currency stated; `career_profile.data.minimumSalary` (amount + currency + period); application profile `requestedSalary` | The user or the source                                   | Original currencies are kept; there is no cross-currency conversion.                                                                                              |
| Hosting region               | Deployment configuration (not per user)                                                                                                                            | The operator                                             | Not yet a field. A region change is never presented as migrating stored data.                                                                                     |
| Work authorization           | Application profile, per-country rows (`countryCode`, `authorized`, sponsorship)                                                                                   | The user, optional                                       | Never inferred. Not changed by residence or target countries.                                                                                                     |

## Journey entities

| Entity                                 | Table(s)                                                                                                           | Key relations                                                                                                         | Immutability                                                                                                                                          |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| User                                   | `user` (+ Better Auth `session`, `account`, `two_factor`, `passkey`, `apikey`)                                     | Owns everything below                                                                                                 | —                                                                                                                                                     |
| Resume                                 | `resume` (`data` JSONB validated by `resumeDataSchema`)                                                            | `user_id`; optional `application_id`                                                                                  | Editable                                                                                                                                              |
| Resume version                         | `resume_version` (`kind`: created, auto, named, imported, ai, restored, before-restore, **sent**)                  | `resume_id` → resume (cascade); `user_id`                                                                             | `sent` versions are written only by the server when an application reaches Applied, can't be renamed or deleted through the API, and are never pruned |
| Cover letter / version                 | `cover_letter`, `cover_letter_version` (same kinds incl. `sent`)                                                   | as above                                                                                                              | as above                                                                                                                                              |
| Application (job + tracking)           | `application` (company, role, `source_url`, `job_description`, status/lane, activity timeline, `trashed_at`)       | `resume_id`, `cover_letter_id` (set null on delete); **`sent_resume_version_id`**, **`sent_cover_letter_version_id`** | The sent IDs are server-written only (not in the editable DTO); relinking a different resume after submission is refused                              |
| Pipeline                               | `application_pipeline`, `application_lane`                                                                         | per user                                                                                                              | —                                                                                                                                                     |
| Opportunity details (on `application`) | `opportunity_kind`, `target_country`, `work_arrangement`, `employment_type`, `deadline`, `salary_detail`, `intake` | Same row as the application: one record from capture to outcome                                                       | `intake` is server-written at creation and never editable; the rest are editable and NULL when the posting doesn't say                                |

### D-007: what keeps a sent version alive

A resume or letter whose sent version an application points at **cannot be deleted for good**, through any path:

- "Delete now" refuses with `DOCUMENT_SENT` (409).
- "Delete forever" and "Empty Trash" skip the document and report `kept`.
- The 30-day Trash expiry never selects it, so kept documents can't starve the sweep.

The guard is a single predicate (`packages/api/src/features/documents/sent-records.ts`) used in both the selects and the `DELETE` statements. An application in its own Trash still protects the document, because it can be restored. Deleting the application for good releases it. Deleting the account removes everything.

Tests: `packages/api/src/features/documents/service.integration.test.ts`, `packages/api/src/features/applications/journey.integration.test.ts`, and the unit tests in `documents/service.test.ts` and `resume/service.test.ts`.

## Job and internship intake (D-022)

A job or internship is saved as an `application` in the `saved` stage and stays one record through to its outcome. There is no second jobs table yet; source records are separate from normalized jobs only once a source exists (D-006).

| Column             | Meaning                                                                                                                                                                                                                              | Unknown                                   |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------- |
| `opportunity_kind` | `job` or `internship` (an internship is a kind, not an employment type)                                                                                                                                                              | defaults to `job` for older rows          |
| `target_country`   | ISO 3166-1 alpha-2 country of the role. Not the user's residence or search countries (D-009)                                                                                                                                         | NULL                                      |
| `work_arrangement` | `onsite`, `hybrid`, `remote`                                                                                                                                                                                                         | NULL                                      |
| `employment_type`  | `full-time`, `part-time`, `contract`, `temporary`, `apprenticeship`, `other`                                                                                                                                                         | NULL                                      |
| `deadline`         | The application deadline as the posting states it: a calendar date, no time or zone                                                                                                                                                  | NULL                                      |
| `salary_detail`    | `{min, max, currency, period}`. An amount needs both its ISO 4217 currency and its period (`hour`, `day`, `week`, `month`, `year`); min is not above max; never converted. The free-text `salary` column remains for text as written | NULL                                      |
| `intake`           | `{version, method (pasted, typed, imported), sourceId ("manual"), originalText, originalTruncated, capturedAt, urlStatus (none, saved-not-fetched, fetched)}`, written by the server on create                                       | NULL on rows created before the migration |

- The pasted text in `intake.originalText` is kept as entered even when `job_description` is later corrected.
- `urlStatus = saved-not-fetched` means a link was saved as a reference. lol did not open, import or verify it.
- Validation: `packages/schema/src/applications/opportunity.ts` (shared by the API and the web forms). Migration `20261118061232_opportunity_intake` is additive: existing rows become `job` with every other new column empty.
- Duplicates are advisory (`applications.findDuplicates`): same canonical link, same company and role, or a similar role at the same company, scoped to the caller's own active records and compatible countries. An identical link is still refused on save, as before.
- Ownership: every read and write filters by the authenticated user, as for the rest of `application`. Tests: `intake.integration.test.ts` (real PostgreSQL), `tests/e2e/specs/job-intake.spec.ts`.

## Plans and subscriptions (D-027)

| Table           | Holds                                                                                                                                                                                                                                                      | Written by                                      |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| `subscription`  | One row per account that has had a subscription: plan, status (`incomplete`, `trialing`, `active`, `past_due`, `unpaid`, `canceled`), provider and its customer and subscription IDs, period end, scheduled cancellation, time of the newest applied event | The server, only from a verified provider event |
| `billing_event` | Every verified event once, with its outcome (`applied`, `ignored-stale`, `ignored-invalid`, `ignored-other-subscription`, `ignored-unknown-user`). Unique on (provider, event id): the idempotency key. No payload is stored                               | The server                                      |

`subscription` is removed with its account (cascade); `billing_event` is kept (no foreign key) as the record of what was decided. Entitlements (`entitlementsFor`) come from the plan in force plus operator settings, never from a client. Billing country and currency (D-009) remain separate account fields and are not set by any of this.

## Product-v3 workspace records

Tables in `packages/db/src/schema/workspace.ts`, migration `20261127154119_product_v3_workspace`. Every row carries the
owner and is deleted with the account; the account export includes them without internal hashes.

| Table                  | Holds                                                           | Notes                                          |
| ---------------------- | --------------------------------------------------------------- | ---------------------------------------------- |
| `employer_note`        | Private note, follow state, own startup tag per employer name   | No company table (D-058)                       |
| `status_signal`        | Suggested status, one sentence, subject, sender domain          | Pasted body not stored; 30 and 180 day removal |
| `outreach_contact`     | Recipient the person typed and confirmed, and where they got it |                                                |
| `outreach_draft`       | Subject, body, approved hash, self-recorded sent date           | An edit voids approval                         |
| `outreach_approval`    | Approval events, for the daily limit                            |                                                |
| `outreach_suppression` | Hash of an address not to write to                              | Outlives the contact (D-057)                   |
| `portfolio`            | One private portfolio: sections and items with their source     | No public address                              |
| `evidence_repository`  | Repository details typed, or read when the operator enables it  | D-053                                          |
| `skill_resource`       | The person's own learning link for a skill                      |                                                |

A career fact written from a project has source kind `repository` and that record's ID. Deleting the project keeps the
fact; forgetting a fact does not block other facts about the same project.

## Not yet modelled, or inherited without review

- Separate raw job **source records** vs. normalized jobs (D-006). Today a job is an `application` row (D-022), plus `career_opportunity` for discovered postings.
- Saved searches; duplicate detection across sources with provenance (needs source records); internship fields beyond kind, deadline and pay (for example paid status, duration, graduation year: not stated by the source, so not modelled).
- Interviews and offers (upstream has `career-offer` and interview rounds in the timeline; not reviewed).
- Consent records, subscriptions, usage limits and entitlements, admin audit events, integration connections.
- Hosting region and data-transfer arrangements.
