# Integration Policy

Applies to everything that brings job data into lol or sends anything out of it. Source of truth for the rules in code: `packages/schema/src/job-sources.ts` (the registry) and its tests. Decisions: D-003, D-008, D-010, D-020, D-021, D-022. Evidence behind each source: `docs/audit/source-terms-verification.md`.

## Order of preference (from the product brief)

1. Documented, permitted APIs.
2. Licensed feeds.
3. Employer-provided integrations with permission.
4. User-provided descriptions and manual tracking.

Today only (4) is enabled. It is a complete path on its own: the core workflow never depends on an external source.

## Three separate gates for fetching

A source is fetched only when **all three** hold. They are different questions and are tracked separately.

| Gate                   | Question                                                                                                        | Where it lives                                                                                            | Today                                                                    |
| ---------------------- | --------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| Approval               | Do we have documented permission (terms, and a licence where one is needed) to use this source's data this way? | `approval` in the registry: `status`, `scope`, `restrictions`, `evidence`, `authorizedBy`, `authorizedOn` | No source is `permitted`                                                 |
| Technical availability | Does an adapter exist and work?                                                                                 | `technical.adapter` (`none`, `planned`, `available`)                                                      | Only manual entry; the inherited link reader exists but is off by policy |
| Operator switch        | Did this deployment turn fetching on?                                                                           | `FLAG_ENABLE_JOB_SOURCE_FETCH` (default off)                                                              | Off                                                                      |

Rules enforced by tests (`job-sources.test.ts`, `intake.integration.test.ts`):

- A source can be `permitted` only with a scope, evidence, a named authoriser and a date. Nobody fills these in on someone else's behalf; an agent never marks terms as cleared.
- A source that is not `permitted` can never be fetched, **even with the operator switch on** (the integration test sets the switch on and shows the link reader still does nothing).
- Evidence records what was read and when. A vendor page that is silent (no rate limit, no licence) is recorded as silent, not as permission.
- A market may list only sources from `VERIFIED_JOB_SOURCES`, which stays empty until an integration is built, reviewed and tested end to end.

## Manual intake (works with every gate closed)

- A user can paste a description, type the details, and save an optional link. None of it needs a source approval.
- A saved link is a **reference**. lol does not open it, import from it or verify it. The UI and the record say so (`intake.urlStatus = "saved-not-fetched"`).
- Pasted text is data. It is stored verbatim as `intake.originalText`, rendered only as text, and sent to an AI provider only when the user chooses "Read it", inside a data block that tells the model it is not instructions.
- Unknown details stay unknown (`null`). Nothing is inferred from the text, the residence or the time zone, and pay is never converted between currencies.

## Save from a page

The capture helper (source `tooling/capture`, built into `apps/web/public/capture-helper(.zip)`, spec
`tests/e2e/specs/posting-capture-extension.spec.ts`). State on 2026-11-27, which replaces the earlier assessment that it
would not be distributed until renamed and reviewed.

| Part                  | State                                                                                                                                                                                                                                                            |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Capture one posting   | `activeTab` only (the tab the person clicked), no server fetching, result carried in the URL fragment to the person's own instance, every field reviewed before saving. The real-extension browser test passed locally, including hidden and private text checks |
| Name and distribution | "lol — Save job and fill" 1.4.0. The save dialog and the packet screen link the zip, so a person on a deployment can download and load it unpacked. Not in any store. **No outside security or store review has been done**                                      |
| Form filling          | **Reviewed filling** (2026-11-27, D-070, `product-v4/autofill.md`): person-initiated, previewed, text fields only, never submits, never answers sensitive questions. Field matching checked read-only on public forms; no real form filled                       |
| Sites                 | The person's own use of their own browser on a page they can see. Not a licence to scrape; a site may forbid extensions, and lol claims support for no named job board                                                                                           |

## Inherited readers (inventory, not approval)

The upstream code base can read the web in these places. Status after this phase:

| Capability                                | Where                                                        | Status                                                                                                                                                                                                |
| ----------------------------------------- | ------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Read a job link into fields               | `applications.ai.parsePosting`                               | **Off by policy**: a lone link is saved as a reference (`linkStatus: saved-not-read`); gated through `canFetchFrom("arbitrary-url")`. The reader code stays for a future permitted source.            |
| Search postings with a web-search service | `applications.ai.searchPostings`                             | Inherited. Needs a search provider the user configures (or a server SearXNG). Returns links and snippets; it does not read the pages. Still to review for terms and for what is sent to the provider. |
| Agent and career tools that read pages    | `packages/api/src/features/agent/tools.ts`, `career/jobs.ts` | Inherited. User-initiated, user-configured providers. Still to review in the threat model.                                                                                                            |

## Submission

Applications are never sent by lol. The initial release is assisted preparation plus the employer's own link and a manual "I applied" confirmation (D-008). A future supported submission must show the exact payload, require confirmation bound to it, prevent duplicates and retries, and keep an audit trail before it is built.

## Adding a source (checklist)

1. Read the vendor's terms and documentation. Record what each says, and what it does not say, in `docs/audit/`.
2. Get written authorization or a licence if the terms require one. Record where it is kept.
3. The owner sets `approval.status = "permitted"` with scope, restrictions, evidence, `authorizedBy` and `authorizedOn`. An engineer does not.
4. Build the adapter with attribution, rate limits and freshness/expiry handling. Keep raw source records separate from normalized jobs (D-006).
5. Test it end to end, including cross-user isolation, then add it to `VERIFIED_JOB_SOURCES` and the market that has coverage.
6. Only then can an operator turn `FLAG_ENABLE_JOB_SOURCE_FETCH` on.
