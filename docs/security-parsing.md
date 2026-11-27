# Security boundaries: parsing, limits and billing claims

Clarifies what the earlier security statements do and do not cover. Measured on one developer laptop, 2026-11-18; numbers are order-of-magnitude evidence, not benchmarks. Decisions D-026, D-029.

## 1. Document parsing: the threat is a malicious uploader, not only a careless one

An earlier note said parsers were acceptable because people upload their own files. That was wrong as a safety argument: an authenticated (and, for one endpoint, anonymous) caller can be hostile, and a hostile file only has to cost the server something.

**What was found**

| Parser                              | Where it runs                                                       | Measured worst case under the old limits                                                                                                                                   | Result                                                             |
| ----------------------------------- | ------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| PDF (pdf.js)                        | The server's main thread (in Node, pdf.js has no worker of its own) | A nested-graphics-state PDF: 80 KB held the process about 15 s; 200 KB did not finish in minutes. The 45 s timeout never fired, because the event loop never got to run it | A tiny file could freeze an instance for every user. **Material.** |
| DOCX                                | The server's main thread (synchronous)                              | 19 MB of XML in a 57 KB zip: about 4 s                                                                                                                                     | Bounded by the old limits but long enough to hurt                  |
| Entity or unclosed-tag soup in DOCX | Same                                                                | refused in under 0.4 s                                                                                                                                                     | fine                                                               |

**What was changed** (no new service or infrastructure)

- **PDF extraction runs in a worker thread** (`pdf-analysis.ts`, `apps/server/src/pdf-extract-worker.ts`): hard-terminated at 30 s (`worker.terminate()` stops even a loop that never yields), memory-limited to 512 MB, started with an empty environment, at most three at once per process. On the built server a hostile 234 KB PDF was refused with 400 at 30 s while liveness probes answered in under 130 ms, no CPU stayed busy afterwards (0.01 s of CPU in 3 s), and the next normal PDF was read (`tooling/ops/load-check.mjs`). Unit tests cover the hang, memory exhaustion, the empty environment, the caller giving up, and slot release (`pdf-analysis.test.ts`).
- A PDF the reader cannot parse, or a busy reader, no longer lets a file past the page limit to a billed AI provider: it is refused (`ai/service.ts`, tests).
- **The one anonymous PDF route, `POST /api/openapi/pdf-checks`, now needs sign-in.** Its only client is the mobile app, which is out of this release.
- **DOCX** body size limit lowered from 20 MB to 8 MB inflated (16 MB total): far above any résumé, and the worst case drops to under two seconds. Word files are read by pattern, never executed, and no entity is expanded.
- A production build without the worker file fails closed (the extractor refuses) instead of parsing in-process.

**What this does not give you.** A worker thread is not a sandbox. It shares the process's operating-system user, filesystem and network. The empty environment hides secrets held in environment variables, but on Linux a process can still read its own `/proc/self/environ`, and a file the server can read is a file the worker can read. pdf.js is JavaScript, so the realistic exploit is a logic bug that gives code execution inside the worker, with those privileges. The honest controls for that sit at deployment, and are listed in `launch-checklist.md`: run as an unprivileged user with a read-only root filesystem, keep secrets out of files the user can read, restrict outbound network from the server (it needs the database, Redis, storage and the AI providers a user configured), and keep pdf.js current. If the product ever parses _another party's_ file for a different user (shared résumé import, an inbound mail parser), revisit a separate process with its own credentials.

## 2. PDF concurrency: per process, no queue

- The limit of three is **per server process**. With N instances the server as a whole can run 3×N at once; each instance enforces its own count and none coordinates with the others.
- There is **no waiting queue**: the fourth request in one process is refused at once with 429 ("busy, try again"), so nothing piles up in memory. A refused caller retries.
- Additional ceilings that are shared across instances when Redis is configured: the per-address limit on the PDF check route (5 a minute), the per-account ceiling (1,200 a minute), and the AI request limit on the import routes.
- Each worker is capped at 512 MB, so one process can use up to about 1.5 GB for PDFs plus the main process. Size the host accordingly.

## 3. Request limits: where they live and what they do not touch

- **What carries the per-account ceiling:** every signed-in API procedure (`protectedProcedure`), after the sign-in check. A test shows it runs for signed-in calls, not for public ones, and not for a caller who is refused as signed out (so anonymous traffic cannot spend an account's budget) (`context.limits.test.ts`).
- **What it cannot reach, by construction:** the health probes, the auth endpoints (sign-in, sign-up, password recovery, session read), the billing webhook route, static files and the public resume pages are not API procedures. On the built server, while one account was held at its ceiling, liveness, readiness, the webhook route (404 with no provider), the session read and a password-recovery request all answered normally, and a second account was unaffected (`load-check.mjs`). The auth layer has its own limits (for example three sign-ups a minute per address).
- **Storage:** counters live in Redis when `REDIS_URL` is set, so the limits are global across instances. Without Redis they are per instance (the effective limit is N times higher). If Redis becomes unreachable the limiter logs and falls back to per-instance counting rather than refusing everyone.
- **Who is "the client":** address-keyed limits use the connection's address, and the `X-Forwarded-For` chain is honoured only from addresses listed in `TRUSTED_PROXIES`. Behind a reverse proxy this must be set, or every user shares the proxy's address (limits trip too early) ; set too broadly, a caller can spoof one.
- **Not covered:** inherited read endpoints are limited only by the shared per-account ceiling, and an attacker with many accounts has many ceilings. Abuse controls beyond that (account creation friction, monitoring) are a launch item.

## 4. Billing: event handling is verified; a provider's signature, replay and delivery are not

What is verified (with a local test double): applying an already-verified event exactly once (idempotent on provider and event id), ignoring stale and out-of-order events, the subscription state transitions, entitlements derived from the state, the route returning 404 with no provider configured, and size limits.

What is **not** verified, because no provider is selected:

- That a real provider's signature scheme is checked correctly. The double signs with a generic timestamped HMAC that no provider is known to use, so passing it says nothing about a provider's scheme, its secret handling or its header format.
- Replay and tolerance rules of a provider (the double's five-minute window is its own).
- Delivery semantics: a real provider's retries, ordering guarantees (events can arrive late or twice), duplicate event IDs for one change, test and live mode separation, and the shape of its objects. The state machine orders by the event's own timestamp; two events with equal timestamps are both applied in arrival order, which a provider with coarse timestamps could exploit or suffer from.
- Tax, price mapping, refunds, disputes and what a payment failure should do to access beyond `past_due`.

Treat the whole of live billing as unbuilt until a provider is chosen, its adapter written from its documentation, and its test mode exercised end to end (E-8).
