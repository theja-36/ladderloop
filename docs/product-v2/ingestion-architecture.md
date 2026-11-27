# Ingestion architecture

Evidence date **2026-11-19**. Everything below is implemented and tested against **local fixture servers and fakes**.
**No live endpoint has ever been read**, no source is activated, and the local process is **not a 24/7 service**: polling
runs only where a deployed worker has `FLAG_ENABLE_JOB_SOURCE_FETCH` on. See `source-research.md` for sources and
`scraping-repos.md` for why no scraping framework is used.

## One pipeline

```
registry (permission) ─┐
adapter exists ────────┼─ canFetchFrom ─► claim due boards (lease) ─► per-host budget ─► conditional GET
operator switch ───────┘                                                     │
                                                                              ▼
  run record ◄── quarantine ◄── parse-quality check ◄── adapter.normalize (source text kept apart from fields)
        │                                   │ ok
        ▼                                   ▼
 job_source_run (last 50)     dedupe + lifecycle (insert/update/touch, close after 3 complete missed polls)
```

- **Adapter contract** (`listings/adapters/types.ts`): `normalize`, `boardUrl`, `countEntries` (entries the vendor sent),
  optional `validBoard`, `requestHeaders`, `isComplete`. Registered adapters: Greenhouse, Lever, Ashby, USAJOBS. All
  fixture-tested only.
- **Gates**: registry permission status, an adapter, and the operator switch must all allow a read. A paused or `blocked`
  source is never claimed.
- **Scheduling**: Postgres rows (`next_poll_at`), not an in-memory timer. A tick claims at most 3 due boards, each under a
  300 s lease so two workers never read one board. Per-source refresh intervals live on the source row.
- **Per-host budget** (`budget.ts`): at most 2 reads per host per tick and 2 s between requests (USAJOBS: 1 and 5 s),
  deliberately slower than the one crawl delay we found (Lever, 1 s). A board that would exceed it is deferred, not failed.
- **Bounds**: 10 s timeout, 5 MB response cap, bounded queue (3 per tick). `Retry-After` is honoured.
- **Failure handling**: backoff of a quarter of the poll interval, doubling per consecutive failure, capped at 24 h; `Retry-After` wins when
  longer; regular polls carry ±10 % jitter; 5 consecutive failures set `blocked` (circuit breaker) until an operator resumes.
- **Conditional requests**: `ETag` and `Last-Modified` are stored and sent; a 304 is recorded as `unchanged` and touches
  `last_checked` without parsing.
- **Change detection and dedupe**: a content hash per listing; the dedupe key (company, title, country, city) groups
  cross-source duplicates on screen while each source's provenance is kept.
- **Expiry**: a listing closes only after 3 consecutive **complete** polls miss it. Partial or incomplete reads close
  nothing, and a read that returns nothing for a source with 5+ open listings is treated as a suspicious drop, not a mass close.
- **Parse quality and quarantine** (`quality.ts`): a 200 response that parses to no listings, to fewer than half of its
  entries (when there are at least 4), or whose container is missing is **quarantined**: nothing stored, counted toward
  backoff, reason code shown to operators. This is what stops a silent layout change looking like "no jobs".
- **Text separation**: source text (title, description, quotes) is stored as given and shown as plain text; normalized
  fields are derived; match explanations quote the source and never come from a model. Unknown stays null.
- **Operator health**: coverage returns per source the gate, last attempt (outcome, reason code, duration, entries,
  parsed), the last 24 h (runs, failures, quarantined, average duration, bytes), and a count of open listings not checked in
  14 days. Operators (database `role = admin`) can pause and resume.

## Operator reason codes

Each run row carries a short code in `reason` (never vendor text, which can echo what was sent). Outcome `error`:
`unavailable` (HTTP 503), `rate-limited` (429), `http-<status>` (any other non-2xx), `too-large` (over 5 MB), `not-json`,
`timeout`, `network-error`, `fetch-error` (anything else we raised). Outcome `quarantined`: `unrecognised-shape`,
`no-yield`, `low-yield`. Outcome `skipped` (no run row, reported for the tick): `not-approved`, `no-adapter`,
`host-budget`. `unchanged` (304), `partial` and `ok` carry no reason. The coverage sheet shows the latest code next to the
outcome. A failed or timed-out read leaves every listing open and counts no missed poll.

## What users see

Original posting date as given, **first seen** and **last checked** (ours, labelled as such), source, a "closed on the
source" badge, a "not re-checked for 14+ days" badge, the coverage sheet (what is live per country, what is not read and
why), and, for samples, a permanent label. No applicant counts unless a source publishes one with its definition.

## Measurable cost and throughput

Every attempt writes a `job_source_run` row (50 kept per source). Throughput ceiling by construction: 3 boards per tick;
at a 1-minute tick that is at most 180 boards an hour before the host budget. Planning arithmetic in `source-research.md`
section 4 (about 800 requests a day for 200 boards at 6 h). **Measured on live traffic: nothing.**

## Operating assumptions and what is not true locally

- A deployed worker, a stable egress address, a descriptive `User-Agent` with a contact address, and monitoring of the
  run table are required. None exists yet.
- The server's scheduler ticks every 60 s whenever the Node server runs, but it reads nothing unless a source is approved,
  has an adapter and the operator switch is on; in the local review environment none is, so nothing is read. Seeding
  sample listings is not ingestion. Closing the laptop or stopping the process stops all polling.
- Robots rules are read and recorded per source but are not treated as permission; the registry row, backed by the
  source's own terms or a written answer, is.
- Not built, by decision: HTML scraping, headless browsers, stealth, proxy rotation, CAPTCHA handling, cookie reuse.

## Evidence: fixture servers versus real sources

| Behaviour                                                                                | Where it is shown                                 | Against what                       |
| ---------------------------------------------------------------------------------------- | ------------------------------------------------- | ---------------------------------- |
| 304 keeps stored data, validators sent, no missed poll counted                           | `poll.integration.test.ts`, `fetch-board.test.ts` | local fixtures                     |
| Bounded retries and backoff, `Retry-After`, circuit breaker                              | `poll.integration.test.ts`, `lifecycle.test.ts`   | local fixtures                     |
| Per-host budget and spacing, over-budget boards left due                                 | `budget.test.ts`, `poll.integration.test.ts`      | local fixtures                     |
| One reader per board (lease), including two simultaneous ticks and pause/resume mid-read | `poll.integration.test.ts`                        | local fixtures                     |
| Close after 3 complete misses, reopen on return, default view shows open only            | `poll.integration.test.ts`, `lifecycle.test.ts`   | local fixtures                     |
| Failed, timed-out, partial or quarantined reads delete nothing                           | `poll.integration.test.ts`                        | local fixtures                     |
| Run history and operator reason codes                                                    | `poll.integration.test.ts`, coverage sheet        | local fixtures                     |
| Any of the above against a real vendor endpoint                                          | nowhere                                           | **not run; live coverage is zero** |

## Tests

`quality.test.ts`, `budget.test.ts`, `fetch-board.test.ts` (local HTTP server: conditional requests, size cap, timeouts,
429), `poll.integration.test.ts` (leases, backoff, quarantine, unchanged, partial reads, run history, USAJOBS), `service.integration.test.ts`.
