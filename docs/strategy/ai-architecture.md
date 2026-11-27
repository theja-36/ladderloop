# AI architecture: one policy in front of every model

Evidence date **2026-11-27**. No real model has been called by anything in this document: Ollama is not installed here and
no paid provider is configured. Everything is tested against fake model servers.

## Shape

```
feature ─► getModel ─► token counter ─► transport ─► privacy mode, spending cap, allowance ─► provider
                                            │            (under the account's lock, before anything is sent)
                                            └─► per-task timeout until the provider starts answering
sentence ─► query understanding ─► local model if ready, otherwise word rules ─► filters the person checks
```

Every model request in the app goes through one transport (`features/ai/usage.ts`), so a rule added there covers the
assistant, drafts, tailoring, imports, voice and provider-native web search. It sits on the existing connection model:
the person's own provider (or the operator's server provider), with consent bound to the recipient.

## Per-task policy (`packages/ai/src/task-policy.ts`)

| Task                | Intended tier | Timeout | Without a model            | Actions                             |
| ------------------- | ------------- | ------- | -------------------------- | ----------------------------------- |
| query-understanding | local         | 8 s     | word rules                 | search sentence                     |
| classification      | local         | 30 s    | unavailable                | role suggestions, connection test   |
| extraction          | local         | 120 s   | unavailable                | résumé import, posting parsing      |
| summary             | local         | 90 s    | unavailable                | briefing, web research              |
| realtime-assist     | local         | 45 s    | unavailable                | line rewrite, replies, voice        |
| tailoring           | paid          | 180 s   | unavailable                | tailor résumé, drafts, answers      |
| final-analysis      | paid          | 180 s   | rules (checks, term match) | fit, writing review                 |
| complex-review      | paid          | 300 s   | unavailable                | assistant, coach, practice, debrief |

**What "tier" does and does not do.** Only query understanding is routed by the app itself, and it is local or rules,
never paid. The other actions go to the connection the person chose and approved; the tier records where the work
belongs and drives the timeout and cost estimate. The app does not move a person's data to a different recipient on its
own, in either direction, because their approval names the recipient. A deployment that wants routine work local gives
the person (or the server) a local connection and, if useful, per-task fast and capable models (already supported).

## Controls

| Control                   | Behaviour                                                                                                                                                 |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Local endpoint            | `AI_LOCAL_BASE_URL` + `AI_LOCAL_MODEL`, declared by the operator. The server cannot verify where that origin runs                                         |
| Local models only         | Per person. Any request to another origin is refused before it is recorded or sent, connection tests included                                             |
| Spending cap              | Operator `AI_MONTHLY_COST_CAP_USD` and each person's own; the lower applies. Calendar month, UTC                                                          |
| Prices                    | `AI_MODEL_PRICES` per `provider/model`. With a cap and no price, the request is refused                                                                   |
| Estimate then actual      | Before sending: input characters ÷ 4 and the task's expected output. After: the provider's token counts                                                   |
| Allowance and rate limits | Existing weekly request allowance and per-account request rate limit. Local search-sentence reading is rate limited but not counted against the allowance |
| Timeouts                  | Per task until the reply starts; `AI_REQUEST_TIMEOUT_MS`, if set, overrides for slow local hardware                                                       |
| Cache                     | Query understanding only: in memory, 10 minutes, keyed by account and a hash. Nothing else is cached                                                      |
| Schema validation         | Model replies are parsed and validated; query understanding also drops anything the sentence does not say                                                 |
| Fallback                  | Query understanding falls back to rules and says so. No fallback to another recipient, ever                                                               |
| Metering                  | Per request: action, connection, model, local flag, token counts, estimated cost. No prompts, text or keys                                                |
| Logs                      | Failure type only. Prompts, résumé text and replies are not logged                                                                                        |
| Unavailable states        | Settings → AI shows the local model's state, where the person's connection goes and each limit                                                            |

**Limits of the cap.** It is checked before a request using an estimate, so the request that crosses it can cost more
than estimated. A failed request keeps its estimate unless the provider rejected it (4xx). Unpriced past requests are
counted separately and not included in the total. It is not the provider's bill.

## Not built

- **Embeddings.** Matching quotes the listing and the person's facts; a similarity score cannot be explained, so there is
  no consumer (backlog S-15). Adding one would need a task class, a store and an evaluation first.
- **Automatic routing of existing features to the local model**, for the consent reason above.
- **Response caching for drafts, analysis or chat**: it would store personal text.

## Hardware for the local tier

General sizing, **not measured here**. The development machine is an Apple M4 with 16 GB.

| Use                                 | Model class                          | Memory for weights and context | Expectation                               |
| ----------------------------------- | ------------------------------------ | ------------------------------ | ----------------------------------------- |
| Query understanding, classification | 3 B, 4-bit                           | about 3–4 GB                   | Interactive on a 16 GB laptop             |
| Extraction, summaries               | 7–8 B, 4-bit                         | about 6–8 GB                   | Usable on 16 GB; slow on CPU-only servers |
| Tailoring and review                | not recommended locally at this size |                                | Truthfulness risk is untested             |

A hosted local tier needs a GPU server or a large CPU server with patient timeouts. For a small launch it is usually
cheaper to leave the local tier off and use rules plus the person's own connection.

## Deployment cost estimate

**Assumptions, not quotes.** No provider's price page was read for this table, and nothing was purchased.

| Item                                         | Assumption                | Per month  |
| -------------------------------------------- | ------------------------- | ---------- |
| App server (2 vCPU, 4 GB), worker included   | commodity VM or container | US$15–40   |
| Managed PostgreSQL, small                    | with daily backups        | US$15–50   |
| Redis, small                                 | rate limits               | US$0–15    |
| Object storage and egress                    | low volume                | US$1–10    |
| Email (digests, account mail)                | free tier to small plan   | US$0–20    |
| Optional GPU server for a hosted local model | always on                 | US$150–600 |

Without a local GPU: roughly **US$30–135 a month** before AI usage and source licences.

Paid AI per active person, from an assumed month of 20 tailorings, 10 fit checks, 10 letters and 80 practice turns
(about 620,000 input and 95,000 output tokens):

| Assumed price per million tokens (input / output) | Per active person per month |
| ------------------------------------------------- | --------------------------- |
| US$0.50 / US$2                                    | about US$0.50               |
| US$3 / US$15                                      | about US$3.30               |
| US$10 / US$50                                     | about US$11                 |

With bring-your-own-key, this cost is the person's. With server AI it is the operator's, so set
`AI_MONTHLY_COST_CAP_USD`, `AI_MODEL_PRICES` and `AI_REQUESTS_PER_WEEK` before opening sign-ups.

## Local model evaluation

**Not run.** It needs a model runtime and a model download, which have not been approved. When approved: install Ollama,
pull one 3 B and one 8 B model, set the two local variables, and run the evaluation fixtures
(`evaluation-report.md`). Until then the product shows the local tier as not set up.
