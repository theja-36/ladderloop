# Product v2 architecture

Builds on the release candidate; nothing is replaced. Decisions D-030 to D-036 in `docs/decisions.md` record the choices below. Rule for every new table and endpoint: **server-side ownership, cross-user denial tests, synthetic fixtures, no personal data in logs**.

## 1. Principles

1. **A listing is not a search result.** Listings are shared, source-attributed records that change over time. A user's relation to a listing (saved, dismissed, applied) is separate private state.
2. **Unknown is a value.** Salary, arrangement, sponsorship, applicant count, deadline and seniority can each be _unknown_, and every filter and explanation treats unknown as a third state.
3. **Evidence, not scores.** A match is a list of named reasons, named gaps and named unknowns, each pointing at the text that caused it. No number is presented as likelihood of hiring.
4. **Three gates stay.** A source runs only if approval is `permitted`, an adapter is `available`, and the operator switch is on (`canFetchFrom`, D-020). Adapters ship disabled.
5. **Sample data cannot masquerade.** Rows with `is_sample = true` come only from the synthetic source, carry a visible label, are excluded from coverage numbers, and are hidden unless `FLAG_ENABLE_SAMPLE_LISTINGS` is on.
6. **The user submits.** lol prepares and tracks. Submission to an employer happens on the employer's page (D-008). Nothing is sent, applied or messaged without the user's explicit, payload-bound approval, and no integration exists that could submit on the user's behalf.

## 2. Data model (new migration; existing tables untouched)

```text
job_source            shared. One row per (adapter, board). id, adapter ('sample'|'greenhouse'|'lever'|'ashby'),
                      board_token, label, registry_id (links to JOB_SOURCES), poll_interval_s, next_poll_at,
                      lease_until, last_polled_at, last_status ('ok'|'partial'|'error'|'blocked'),
                      consecutive_failures, backoff_until, paused_at, listing_count, created_at
job_listing           shared. id, source_id→job_source, external_id, UNIQUE(source_id, external_id),
                      dedupe_key, title, company, kind ('job'|'internship'), country, city, locations jsonb,
                      work_arrangement (null=unknown), employment_type, seniority, description (text, untrusted),
                      skills jsonb, salary jsonb {min,max,currency,period} (null=unpublished),
                      posted_at, deadline, internship jsonb {durationWeeks,startDate}, listing_url, apply_url,
                      sponsorship jsonb [{state:'offers'|'denies', quote, field}], applicant_count jsonb|null,
                      status ('open'|'closed'), is_sample, content_hash,
                      first_seen_at, last_seen_at, last_checked_at, closed_at, missing_polls
job_listing_state     private. user_id, listing_id, state ('saved'|'dismissed'|'applied'|'seen'),
                      application_id→application (set null), changed_at. UNIQUE(user_id, listing_id)
saved_search          private. id, user_id, name, query jsonb, notify ('off'|'daily'|'weekly'),
                      paused_at, last_run_at, last_seen_at
sponsor_register_entry shared. market, org_name, org_name_norm, route, rating, source_url,
                      register_date, imported_at. INDEX(market, org_name_norm)
```

`career_opportunity` stays for model-search results and the inherited flows; the Discover workspace reads `job_listing`. Both feed the same `application` when tracked (D-022). Profile additions live in the existing `career_profile.data` JSON, so **no data migration** is needed and old rows read with defaults (unknown).

Profile additions (all optional, unknown = absent): `seeking` (`job|internship|both`), `sectors[]`, `experienceLevel`, `cities[] + radiusKm`, `arrangements[]` (any subset of remote, hybrid, on-site), `employmentTypes[]`, `startDate`, `availability`, `salaryRange {min,max,currency,period}`, `sponsorship {need}` (`yes|no|unsure`, user stated), `workAuthorization {shared, statements[]}` (only what the user typed, only when they choose to share), `unknownsPolicy` (`include|exclude`), `excludedCompanies[]`, `excludedKeywords[]`, `onboarding {status, step, updatedAt}`.

## 3. Source adapters

```ts
interface SourceAdapter {
  id: "greenhouse" | "lever" | "ashby" | "sample";
  /** Pure: raw vendor payload -> normalised listings. Fixture-tested. Never throws on unknown fields. */
  normalize(raw: unknown, board: Board): NormalizedListing[];
  /** Impure: one HTTP GET per board, with timeout and size cap, only reached through canFetchFrom. */
  fetchBoard(
    board: Board,
    ctx: { fetch: typeof fetch; signal: AbortSignal },
  ): Promise<{ raw: unknown; complete: boolean }>;
}
```

- Normalisation maps only fields the vendor documents. Pay appears only where the vendor publishes it (Greenhouse `pay_input_ranges`, Lever `salaryRange`, Ashby `compensation`). Anything else is `null` (unknown).
- Description text is stored as text, never rendered as HTML and never given to a model as an instruction.
- `complete` is true only when the whole board was read. **A partial or failed read never closes listings.**
- Adapters are fixture-tested with recorded-shape fixtures. A passing fixture proves parsing, **not** live behaviour or permission.

## 4. Monitoring and freshness

Decision D-031: keep the in-repo, database-backed scheduler (leases, `CRON_SECRET`-gated) and add a source-poll job rather than adopting a managed workflow vendor now.

- **Shared polling.** Polling is per `job_source`, not per user: N users following one board cost one request per interval. Saved searches are evaluated against stored listings, not against the network.
- **Intervals and limits.** Default 6 h per board (configurable per adapter), jitter ±10 %, at most one in-flight request per host, response size cap, timeout 10 s.
- **Backoff.** On error: `consecutive_failures++`, `backoff_until = now + min(2^n × interval/4, 24 h)`; HTTP 429 or `Retry-After` is honoured; after 5 consecutive failures the source is marked `blocked` and raises a health notice, with no further polling until an operator resumes it. Bounded retries: one retry inside a run, never a tight loop.
- **Lifecycle.** First seen → `open`. A listing absent from a **complete** poll increments `missing_polls`; at 3 it is `closed` (`closed_at`). Reappearing reopens it. Content changes are recorded through `content_hash` and `last_checked_at` / `last_seen_at`.
- **Dedupe with provenance.** `dedupe_key = norm(company)|norm(title)|country|city`. Listings sharing a key are grouped in the UI; each keeps its own source, URL and timestamps ("also listed by …"). Merging is display-only, so no source's record is altered.
- **Notifications.** Per-user digests reuse `career_notification`. Saved-search digests respect `notify` frequency, a cap per digest and pause. Nothing is sent by email until an email provider is approved (owner action).
- **Health view.** Operators and the user see per source: last polled, last status, listing count, next poll, failures, paused. This is the honest coverage page.
- **"24/7".** True only for a deployed service with `CRON_SECRET`, a worker process, approved sources and the operator switch. The local review environment states that it is none of those.

## 5. Search, filters and explanations

- Query is a validated schema (`ListingQuery`), stored as JSON in saved searches. Equality filters (kind, country, status, arrangement, employment type, posted within, source) run in SQL on indexed columns. Text, skills, exclusions and radius refine in application code over the SQL page. Radius uses a small embedded city table only for countries in scope; where a location cannot be resolved the result is `unknown`, not dropped.
- Each filter that a listing cannot answer yields **unknown**; the user's `unknownsPolicy` decides whether unknowns are included, and the list shows an "N hidden because salary unknown" affordance.
- `explainMatch(profile, listing)` is a pure function returning `{reasons, gaps, unknowns}` with the quoted text for each. It never returns a number.
- "New since last visit" uses `last_seen_at` of the user's last Discover visit stored per user.

## 6. Sponsorship evidence

Four values, never merged: `employer_registered` (from `sponsor_register_entry`, with register date and source), `job_offers` / `job_denies` (a quoted sentence from the posting or a source field), `unknown`. Matching an employer name to a register uses normalised-name equality only (exact after normalisation); near matches are shown as "possible match, check", never as registered. UI copy: "Evidence, not an immigration determination."

## 7. Job-specific documents

"Prepare application" from a listing creates an `application` (existing model, D-022) with the listing as provenance, then opens the existing workspace. New: a **change review** that shows the baseline resume, each proposed change with the requirement it addresses and the fact in the user's confirmed facts that supports it, accept/reject per change, and an immutable version when sent (D-007/D-017). A proposal with no supporting fact is shown as a _question to the user_, never inserted. Cover letters follow D-028 lineage.

## 8. Approvals and modes

`application_action` (private): `kind` (`confirm_external_apply`, `follow_up_draft`, `answer_sensitive`), `payload` JSON, `payload_hash` (sha256 of canonical payload), `status` (`pending|approved|rejected|superseded|done|failed`), timestamps. Approval stores the hash; if the payload changes the row becomes `superseded` and needs fresh approval. Sensitive questions (work authorization, sponsorship, demographics, criminal record, salary) are **never auto-answered**: they appear as `answer_sensitive` items the user answers themselves.

Modes shown to the user: **Manual** (default), **Assisted** (prepare and review, user submits), **Authorized automation** (disabled, explained: no verified integration exists; selecting it is not possible). Submission states: `externally_applied` (user confirmed), `submitted_via_integration` (reserved, unreachable now), `submission_pending`, `failed`, `response_received`. Opening an employer page never changes status.

Follow-ups are drafts. A recipient must be user-supplied or from a verified source field; the user sends from their own mail. Frequency limits (at most one follow-up per application per 7 days) and stop conditions (response received, rejected, withdrawn, offer) are enforced server-side.

## 9. LinkedIn

No connector. Features operate only on user-provided data: profile URL, export import, consistency check (deterministic), pasted JD analysis, and drafts for the user to copy. The capability matrix page states what is ordinary-access, partner-only, user-provided or prohibited, with the source documents (`research.md` section 3).

## 10. Operating and cost assumptions

- Local review: one Postgres, one Redis, one server process; no worker, no cron, no provider. Cost: zero.
- Deployed: one extra worker process; polling cost is bounded by `sources × (24 h ÷ interval)` requests per day (e.g. 200 boards at 6 h = 800 requests/day), independent of user count.
- AI: only on explicit user action (tailoring, drafts), through the existing allowance (D-024/D-026). Listing ingestion calls no model.
- Storage: listing text is the dominant cost (roughly tens of KB each). A retention rule archives closed listings with no saved state after 90 days (configurable; not implemented until deployment decisions).
- No vendor, provider, licence or hosting spend is assumed approved. See `owner-actions.md`.
