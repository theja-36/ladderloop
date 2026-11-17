# Upstream Provenance

`lol` is built on a fork of **Reactive Resume** (MIT). This file records exactly what was imported, so later changes can be reviewed against it.

| Item | Value |
|---|---|
| Upstream project | Reactive Resume, `github.com/reactive-resume/reactive-resume` (claimed in `package.json`; not verified against the remote) |
| Upstream version | 6.1.1 (`package.json`) |
| Source of the import | Local folder `../reactive-resume-main/` (a downloaded archive with no Git metadata, so **no upstream commit hash is available**) |
| Import date | 2026-11-17 |
| `package.json` SHA-256 at import | `bca3ae0708e46bbcd1b3836a2bc8a561b6706974bc844073c5c20ab001bba292` |
| `pnpm-lock.yaml` SHA-256 at import | `49ed467ce78f690a62965051d65abf60aeca8c2ceffc5a2c9c5a29a6a2cddc2c` |
| License | MIT, Copyright (c) 2026 Amruth Pillai. The text is kept in `LICENSE` and `third_party/reactive-resume/LICENSE`. |
| Decision record | `docs/decisions.md` D-004; verification evidence in `docs/spike-reactive-resume.md` |

## What differs from the upstream archive at import time

Verified with `diff -rq` (excluding `node_modules`):

1. **Root `AGENTS.md` / `CLAUDE.md` were not imported as live agent instructions.** Upstream's guide contains upstream-only policies: a forced terse response style, a ban on AI attribution in commits, Linear ticket conventions, and a mandatory web/mobile parity rule. Those must not silently govern this project. The original is preserved verbatim at `third_party/reactive-resume/AGENTS.upstream.md` for reference, and `lol` has its own `AGENTS.md`.
2. `docs/` additionally contains this project's Phase 0 documents (`docs/repository-*.md`, `docs/decisions.md`, etc.). No upstream file was overwritten.
3. Added: `UPSTREAM.md`, `THIRD_PARTY_NOTICES.md`, `third_party/reactive-resume/`, `AGENTS.md` (+ `CLAUDE.md` symlink).

Everything else, including upstream branding, is **unchanged in this baseline**. Rebranding and flagging off out-of-scope surfaces (D-012) happen in separate, reviewable commits.

## Upstream-branded or upstream-hosted surfaces still present (to address in the rebrand slice)

- Name, logos, sponsor assets and copy throughout `apps/web`, `apps/server/src/static`, `docs/`, `README.md`.
- `.claude-plugin/marketplace.json` and `plugins/reactive-resume/` (the latter's `.mcp.json` points at the upstream's hosted service). `plugins/` is wired into the server build (`apps/server/src/static/agent-skills.ts`).
- `apps/mobile` (Expo), the Cloudflare target (`wrangler.jsonc`, `apps/server/src/cloudflare`), `cloudron/`, `vercel.json`, `crowdin.yml`, `context7.json`.
- Template names in `packages/pdf/src/templates/` reference a third-party franchise and must be renamed before launch.
- Document fonts are fetched from Google Fonts at runtime (`packages/fonts/src/webfontlist.json`). Self-host them (D-011).
