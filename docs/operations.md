# Operations: local drills, health, deployment and rollback

What can be shown on a developer machine, how to repeat it, and what it does **not** prove. Nothing here validates a production environment, a managed database, object storage, alerting or any cloud-specific recovery feature; those stay pending (`launch-checklist.md`, Phase 8).

## Health

| Endpoint               | Meaning                                                                                              | Use                                                |
| ---------------------- | ---------------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| `GET /api/health/live` | The process is up. Checks no dependency                                                              | Liveness probe (restart if it fails)               |
| `GET /api/health`      | Database, storage and Redis reachable, each bounded to 1.5 s; 503 with redacted detail if any is not | Readiness probe (stop sending traffic if it fails) |

The two are separate so a brief database outage takes the instance out of rotation without restarting a healthy process (D-026). Failure detail stays in the server log; the response names only the failed component.

## Backup and restore drill (local, synthetic data)

`node tooling/ops/backup-restore-drill.mjs` (needs a running local PostgreSQL container; defaults: container `lol-pg-test`, `postgresql://postgres:postgres@127.0.0.1:55901/postgres`). It applies every migration to a scratch database, loads synthetic rows (invented people and companies, including Unicode text, JSON details, a subscription and its event, AI request records), dumps with `pg_dump -Fc`, restores with `pg_restore --exit-on-error` into a second database, and compares every table's row count and content hash. It then checks that constraints, the billing idempotency key and a cascade still behave on the restored copy.

Result on 2026-11-18 (PostgreSQL 18, 71 migrations): 55 tables compared, 7 with rows, **0 mismatches**, all three behaviour checks passed.

Proves: the schema is restorable from a custom-format dump, and the dump/restore commands in the procedure below work. Does not prove: restore time or size at production scale, point-in-time recovery, restoring object storage (uploads and exports are files outside PostgreSQL and need their own backup), or that an operator's backup job is running.

### Restore procedure (self-hosted PostgreSQL)

1. Stop the application (or put it in maintenance) so nothing writes.
2. Create an empty database and restore: `pg_restore --no-owner --exit-on-error -d <new db> <dump>`.
3. Restore the uploads directory or bucket that matches the dump's time. A record that points at a missing file shows as a broken attachment; nothing else breaks.
4. Point `DATABASE_URL` at the restored database and start the server: it applies any newer migrations itself and verifies the schema before serving (`apps/server/src/startup`).
5. Check `/api/health`, sign in with a test account, and open a saved job and a resume.
6. Keep the pre-restore database until the restored one is confirmed.

Account deletion removes an account's rows (cascade); a restore from before a deletion brings that account back. Handling of deletion requests across backups is a policy question for the privacy review (E-4), not decided here.

## Migrations

- Applied automatically at server start, with retries on lock conflicts for rolling deploys (`startup/checks.ts`).
- Forward-only. The two migrations added in this work, `opportunity_intake` and `billing_foundation`, are additive: new nullable columns (one `NOT NULL DEFAULT 'job'`) and new tables. Verified against a database holding pre-existing application rows (kind became `job`, every other new field empty) and by the restore drill.
- **Rolling back a release** that has run an additive migration is safe: the previous code ignores the new columns and tables. **Rolling back the database** means restoring a dump taken before the release; there are no down migrations.

## Bounded load and concurrency check (local)

`node tooling/ops/load-check.mjs` (after `pnpm build`; needs local PostgreSQL and Redis) starts the built server in production mode with rate limiting on, a scratch database and synthetic accounts.

Result on 2026-11-18 (one developer laptop, server and database on the same machine):

| Check                                                 | Result                                                                                                                                       |
| ----------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Liveness, 1,000 requests at concurrency 50            | all 200; p95 8 ms                                                                                                                            |
| Readiness, 300 at 20                                  | all 200                                                                                                                                      |
| 300 saved jobs (concurrency 10)                       | all succeeded; p95 45 ms                                                                                                                     |
| Job list with 300 records, 400 requests at 20         | all 200; p50 89 ms, p95 113 ms, ~220 req/s                                                                                                   |
| The same posting link saved by 40 concurrent requests | exactly 1 saved, 39 cleanly refused (409), no 5xx                                                                                            |
| 1,500 rapid requests from one account                 | the first 500 of the window succeeded, 1,000 got 429 (the per-account ceiling of 1,200 per minute counts all requests of the window); no 5xx |
| A second account during that flood                    | not affected (200)                                                                                                                           |
| Server memory                                         | 346 MB at start, 505 MB after                                                                                                                |
| Server log                                            | no unhandled rejection, crash or out-of-memory                                                                                               |

Also observed: sign-up is limited to 3 per minute per address by the auth layer, which the script honours.

Not a capacity test: one machine, synthetic small documents, no PDF rendering load, no AI calls, no network latency.

## Graceful failure and retries (read from the code, tested where noted)

- Post-delete storage cleanup is a durable job with retries (`storage/cleanup.ts`); the career scheduler drains on shutdown (`apps/server/src/index.ts`).
- A provider webhook that fails to apply returns 500 so the provider retries; a redelivery is recorded once (`billing.integration.test.ts`, `billing-webhook.test.ts`).
- Email is best-effort: an SMTP error is logged without its detail and does not fail the request (`email/transport.test.ts`).
- Model calls are not retried by the application (`maxRetries: 0`); each attempt is metered.
- PDF extraction beyond three at once is refused with a retryable 429 (`pdf-analysis.test.ts`).

## Deployment configuration (minimum for a self-hosted instance)

From `.env.example`: `APP_URL`, `DATABASE_URL`, `AUTH_SECRET`, `ENCRYPTION_SECRET` (both refused in production if they keep the example value), `REDIS_URL`, a storage backend (`STORAGE_BACKEND` local or S3 settings). Optional: SMTP settings (without them no email is sent), `FONT_MIRROR_URL` (D-011), the flags in `.env.example`, `AI_REQUESTS_PER_WEEK` (0 = no limit), `BILLING_PROVIDER` (`none`). No provider key is needed to run; AI is configured per user.

## Rollback of a release (procedure)

1. Redeploy the previous image or build. Additive migrations stay; the old code ignores them.
2. Confirm `/api/health`, then a signed-in smoke test (open a job, open a resume).
3. If data was corrupted rather than code broken, restore from backup as above and accept the loss since the backup.

Cloud-specific steps (blue/green, managed snapshots, alerting) are not written because no hosting is chosen (E-7).

## Notes added with the parsing review (see `security-parsing.md`)

- PDF extraction runs in worker threads (`dist/pdf-extract-worker.mjs` must sit beside the server bundle; a production start without it refuses PDF reading rather than parse on the main thread). Budget memory as server plus 3 × 512 MB.
- With several instances: PDF concurrency is per process; rate-limit counts are shared only through Redis; address limits need `TRUSTED_PROXIES`.
- Run the container unprivileged, read-only, with restricted egress; a worker thread is not a sandbox.

## Added: PDF isolation, rate-limit storage and multi-instance behaviour

- **PDFs** are read in a hard-terminated worker thread (30 s, 512 MB, empty environment). The build must contain `dist/pdf-extract-worker.mjs`; without it production refuses PDF reading. Concurrency is three per process with no queue; across N instances it is 3×N. See `security-parsing.md`.
- **Rate limits** are shared across instances only with Redis; otherwise each instance counts alone. Behind a reverse proxy set `TRUSTED_PROXIES`.
- **Hostile-PDF drill** (part of `tooling/ops/load-check.mjs`): the built server refused a 234 KB nested-graphics-state PDF with 400 at 30 s while liveness answered in under 130 ms, then read a normal PDF. One earlier run of the drill failed four unrelated checks (a sign-up 500, a readiness 503, and two follow-ons) while other heavy processes on the same laptop were running and the database reported a 14 s checkpoint; the next two runs passed. The failure was not diagnosed beyond that, and the run is recorded as flaky under external load rather than as a pass.
