# Architecture

Decisions are in `decisions.md` (D-004, D-005, D-006, D-012, D-013, D-020, D-022); evidence in `repository-audit.md` and `spike-reactive-resume.md`.

## Shape

A **modular monolith** forked from Reactive Resume 6.1.1 (MIT): TypeScript, pnpm and Turborepo, React 19 web app, Hono server with oRPC (OpenAPI and RPC), PostgreSQL through Drizzle, Redis, S3-compatible or local private storage, Better Auth, Vercel AI SDK provider abstraction, Zod as the central validation layer, Forme for PDF. No microservices, no vector store, no orchestration framework.

| Area                                                                             | Location                                        |
| -------------------------------------------------------------------------------- | ----------------------------------------------- |
| Schemas and registries (resume, applications, opportunity, job sources, markets) | `packages/schema`                               |
| Resume behavior (patches, proposals, claim check, diff)                          | `packages/resume`                               |
| Export                                                                           | `packages/pdf`, `packages/docx`, `packages/odt` |
| Import                                                                           | `packages/import`                               |
| API routers, services, ownership filters                                         | `packages/api/src/features/<feature>`           |
| Auth                                                                             | `packages/auth`                                 |
| Database schema and migrations                                                   | `packages/db`, `migrations/`                    |
| Env validation and flags                                                         | `packages/env/src/server.ts`                    |
| Web                                                                              | `apps/web/src/routes`, `apps/web/src/features`  |
| Server HTTP, static, OpenAPI                                                     | `apps/server/src`                               |

Package boundaries are enforced by `turbo boundaries`; packages are imported by name through their export maps.

## Data and ownership

- One `application` row carries a job from capture to outcome (D-022), pointing at the live resume and at the immutable sent version recorded when it first becomes Applied (D-007, D-017).
- Every user-owned table has `user_id` with `ON DELETE CASCADE`; every procedure uses `protectedProcedure` and filters by the caller. Cross-user denial is tested against real PostgreSQL.
- Source records stay separate from normalized jobs when the first source lands (D-006). Today there are no source records.

## Integrations and automation

Governed by `integration-policy.md`: manual intake first; a source registry with three gates (approval, adapter, operator switch); no unattended submission. Web reading code inherited from upstream exists but is gated or still to review (B-4.6).

## AI

Providers are user-configured through the provider abstraction; the safety system prompt, data blocks, proposals with acceptance, the unsupported-claim check and tool approval stand in front of model output (`ai-evaluation.md`). No model is called without a configured provider; nothing trains on user resumes by default (to be confirmed per provider in B-5.4).

## Deployment and operations

Single Node server serving the built web app and API; PostgreSQL and Redis; storage local or S3. Docker and compose files are inherited. CI workflows are upstream's and still reference upstream names (B-2.1). Logging redacts stack frames and secrets (`apps/server/src/http/error-log.ts`); a full observability and incident baseline is Phase 8.

## Rejected alternatives

Greenfield rewrite (cost, no benefit); Python back ends from the audited repositories (stack mismatch, licences); Firebase-style backends (data and portability); Electron-first (scope); a separate render service (Forme works; Typst via `rendercv` stays the fallback); LangChain or LangGraph (not needed); copying AGPL or unlicensed code (D-002).

## Known gaps

Parser isolation and limits, upstream CI, account export and deletion review, retention, backup restore (B-2.x, Phase 8); hosting-region and data-transfer arrangements are not modelled (D-009).
