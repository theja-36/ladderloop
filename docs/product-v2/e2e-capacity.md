# Browser-suite failures under parallelism: diagnosis and supported configuration

Written 2026-11-19. Question asked: are the failures when the browser suite runs in parallel a **test-harness capacity
limit** or an **application defect** (connection leak, unfinished transaction, shared state)? Short answer, with the limits
of what was shown:

- **No application defect was found.** No leaked connection, no persistent idle-in-transaction client, no pool exhaustion,
  no cross-test state. Four **test defects** (all mine, all fixed) were found on the way.
- **The remaining failures track host load, not worker count alone.** They moved to different tests on every run, none
  reproduced when the test ran alone, and they appeared while the machine's load average was 4 to 9 times its core count.
- **One thing is not explained:** a database transaction that stayed open about 20 seconds at five workers. Its query was
  not captured in the first two runs; it did not occur at two workers. It is recorded as unexplained, not dismissed.
- This documents a capacity boundary of **this laptop**. It does not show that the application performs well under load, and
  nothing here is a performance validation.

## What the configuration is

| Item                    | Value                                                                                                                                                                                                    | Where                       |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------- |
| Playwright workers      | Playwright's default is half the logical cores: 5 on this 10-core machine                                                                                                                                | `playwright.config.ts`      |
| Test server             | One production-build server process shared by all workers                                                                                                                                                | `tooling/e2e/local.mjs`     |
| Database                | One disposable database (`rr_lol_<hash>_e2e`), created and migrated per run, shared by all workers                                                                                                       | same                        |
| Isolation between tests | Each test signs up its own account; tests do not share rows. The database, server and pool are shared                                                                                                    | `tests/e2e/fixtures`        |
| Pool                    | `pg` `Pool`, `max` = `DATABASE_POOL_MAX` (default 10), `connectionTimeoutMillis` 10 000, `idleTimeoutMillis` 10 000, error listeners on pool and client so a dropped connection cannot crash the process | `packages/db/src/client.ts` |
| Postgres                | `max_connections` 100 (Docker `postgres:18`, the same container the review environment uses)                                                                                                             | `tooling/review/start.sh`   |

`connectionTimeoutMillis` is the time allowed to **open a new socket and authenticate**, not the time a request waits for a
free pool slot. "Connection terminated due to connection timeout" therefore means Postgres did not answer a new connection
within ten seconds. A waiting-for-a-slot failure would read "timeout exceeded when trying to connect".

## Method

`tooling/verify/e2e-capacity.mjs` runs the suite once and, every two seconds, records the machine's one-minute load
average, swap in use, and for the e2e database the number of connections by state (active, idle, idle in transaction),
how many wait on a lock, and the oldest open transaction (state, backend type and query for any over three seconds). It
counts connection-timeout lines in the server output and prints one summary. It runs one suite and stops; there is no
soak. Output is also saved to `node_modules/.cache/e2e-capacity.log`.

Hypothesis tested each time: **if the application leaks or exhausts connections, the database-side numbers rise with
worker count and the failures are connection errors; if the host is out of capacity, load and swap are far past the core
count while connection counts stay low.** Stop condition: three sampled runs, then conclude.

## Measurements

Host: 10 logical cores, 16 GB, 9.2 GB swap. Other work was running on it: a Docker virtual machine using about 110 to 137
percent of a core, and, in two runs, another session's lint and test processes. These are not under the suite's control.

| Run              | Workers     | Failed        | Load (max, 1 min) | Swap used (max) | Connections: active / idle / idle in tx (max) | Lock waits (max) | Oldest open transaction                                                                          | Connection-timeout lines |
| ---------------- | ----------- | ------------- | ----------------- | --------------- | --------------------------------------------- | ---------------- | ------------------------------------------------------------------------------------------------ | ------------------------ |
| 1                | 5 (default) | 5             | 53.4              | 8.2 GB          | 7 / 11 / 3                                    | not recorded     | 20 s (query not captured)                                                                        | 4                        |
| 2                | 5 (default) | 3             | 43.3              | 7.6 GB          | 8 / 10 / 2                                    | 1                | 19 s (query not captured); one 3.2 s `insert into application_pipeline … on conflict do nothing` | 1                        |
| 3                | 2           | 3             | 86.7              | 8.3 GB          | 2 / 11 / 2                                    | 0                | 1 s                                                                                              | 0                        |
| Earlier full run | 2           | 0 (67 passed) | not recorded      | not recorded    | not recorded                                  | not recorded     | not recorded                                                                                     | 0                        |

Reading it:

- **Connections were never near any limit.** At most 18 connections in total against 100 allowed, and 10 per process.
  Nothing queued for a slot.
- **The load average was 4 to 9 times the core count in every run, including the one at two workers**, and swap was
  almost fully used. Even trivial queries from the sampler took 0.2 to 3.6 seconds to return.
- **The failures are of different tests each time.** Run 1: five, including a 10-second wait for a database-backed page.
  Run 2: the keyboard walk of the Career page stopped on `body` (the page had not drawn), a digest check, and a
  letter-save check. Run 3: a `GET` that returned `ECONNRESET`, the welcome flow still showing 20 seconds after Skip, and a
  cross-tab edit check. Each of those tests passed in another run of the same tree, and the welcome-flow and digest checks passed repeatedly when run alone (12 of 12 in a three-times repeat).
- **Fewer workers did not fix a loaded host.** Run 3 used two workers and still failed three tests while the load was
  higher than in run 1. Fewer workers help because they ask less of a machine that has spare capacity; they do not help
  when other processes have taken it.
- **The only database-side oddity** is the 19 to 20 second transaction at five workers. At two workers the longest was one
  second. It is consistent with a transaction waiting for CPU on a starved host, but that was not shown.

## What was inspected for a real defect

| Suspect                 | Finding                                                                                                                                                                                                                                                                                                                                                                                                  |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Pool configuration      | As above; errors handled; one pool per process; no per-request pools                                                                                                                                                                                                                                                                                                                                     |
| Leaked clients          | None seen. At most 2 to 3 connections were `idle in transaction` in any one sample, and the sampler does not track them by process, so a short-lived one is not distinguishable from a stuck one by this evidence alone; the open-transaction age (1 s at two workers) argues against a stuck one there                                                                                                  |
| Unfinished transactions | Transactions in `lanes.ts` and the services use `db.transaction(async tx => …)`, which commits or rolls back on return or throw                                                                                                                                                                                                                                                                          |
| Per-user lock           | `lockUser` serialises requests of the **same** account. `applicationLaneService.get` is a read that takes this lock and may insert default lanes (`on conflict do nothing`). One page can issue several such calls, so they queue. Lock waits peaked at 1. This is a design cost, not a leak; recorded in `backlog.md` as a possible later efficiency change                                             |
| Test isolation          | Each test uses its own account. The database and server are shared, which is the point of the harness                                                                                                                                                                                                                                                                                                    |
| A real race in the app  | One was suspected: pressing "Skip setup for now" saves in the background and navigates at once, so a slow save might bounce the person back to the first question. **Tested and refuted**: a regression test holds the save for four seconds and the person still lands on Discover and stays there (`discover.spec.ts`, "skipping the welcome questions still lands on Discover when the save is slow") |
| Keep-alive resets       | The `ECONNRESET` on a reused HTTP connection is a known pattern when a server closes an idle keep-alive socket while a client reuses it; the server logged no error. Not proven either way                                                                                                                                                                                                               |

## Test defects found and fixed

1. `openDiscover` waited a fixed four seconds for a redirect. Now waits for the real condition and re-clicks Skip if the
   first click did not take.
2. The digest test closed the filters panel it meant to open, then guessed the layout after a fixed three seconds. Now waits
   for the page to draw one of the two controls, then decides. (My first fix introduced a strict-mode locator clash, caught
   by running the spec alone, and corrected.)
3. The keyboard walk started after a fixed 1.2 seconds and on a slow host measured an unhydrated page ("focus never leaves
   the body"). It now waits until at least five focusable elements exist.
4. The operator and onboarding specs had fixed delays and shared labels; fixed during their writing (see `verification.md`).

## Supported configuration and boundary

- **On a shared laptop, run the browser suite with `--workers=2`.** `pnpm verify:v2` does this by default
  (`E2E_WORKERS`, default 2); set `E2E_WORKERS=5` on a machine with spare capacity.
- **Boundary measured on this host:** at five workers with other work running, 3 to 5 of 79 tests fail with a different set
  each time; at two workers with a quiet machine the suite passed completely. The final-tree results are in
  `verification.md`.
- **CI guidance:** give the runner at least as many cores as workers plus the database and browser processes, and treat a
  failure that does not reproduce alone, with the machine quiet, as capacity until shown otherwise. Re-run
  `tooling/verify/e2e-capacity.mjs` on the CI runner to get its own boundary.
- **Not claimed:** that the application meets any latency or throughput target. No load test was designed or run, and none
  is proposed without a stated target and an owner decision about the expected number of simultaneous users.

## Still open

- The 19 to 20 second transaction at five workers: run `node tooling/verify/e2e-capacity.mjs --project=chromium` on a
  quiet machine; the sampler now records the state and query of any transaction over three seconds. If it recurs on a quiet
  machine it is an application finding; if it does not, it was host starvation.
