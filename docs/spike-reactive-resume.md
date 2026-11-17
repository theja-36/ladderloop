# Verification Spike: Reactive Resume as Foundation

Date: 2026-11-17. Approved by the user at the Phase 0 gate ("Approve, run spike").
Subject: an isolated **copy** of `reactive-resume-main` (v6.1.1) in the session scratch area. The original folder was not modified.

## Verdict

**Passed.** The foundation condition in D-004 is met, with two environment-only test gaps documented below. I recommend proceeding with Option A (fork into `lol`).

## Environment

- macOS (arm64), Node v26.13.0, pnpm 12.18.0 (matches upstream `engines`/`packageManager`).
- Docker 29.6.1. The throwaway containers `lol-spike-pg` (postgres:18, 127.0.0.1:55901) and `lol-spike-redis` (redis:7-alpine, 127.0.0.1:56901) used images already present locally. **Both were removed after the spike.**
- The spike-only `.env.local` used freshly generated throwaway secrets, `STORAGE_BACKEND=local`, and no AI, OAuth or SMTP credentials.
- Telemetry disabled: `TURBO_TELEMETRY_DISABLED=1`, `DO_NOT_TRACK=1`.

## Results

| Step | Command / action | Result | Status |
|---|---|---|---|
| 1. Install | `pnpm install --frozen-lockfile --ignore-scripts` | Exit 0 in 36.6 s; `node_modules` 2.3 GB. No lifecycle scripts ran. Upstream `allowBuilds` lists esbuild, sharp, lefthook, workerd; none were needed for anything below. | verified |
| 2. Typecheck | `pnpm typecheck` (turbo → `tsrs --noEmit`, TypeScript 7) | **21/21 packages succeeded** in 9.4 s | verified |
| 3. Tests | `node tooling/dev/test-db.mjs exec -- turbo run test --concurrency=1` (then `--continue` for the rest) against throwaway Postgres/Redis | **6,325 passed, 9 skipped, 16 failed, 1 suite could not start.** Details below. | verified |
| 4. Migrations | `pnpm db:migrate` on a fresh DB | Exit 0; 53 tables created | verified |
| 5. Run app | `turbo run dev --filter=web --filter=server` | Web on :3910 and API on :3911. `/api/health` reports `healthy`, DB latency 6 ms, local storage OK. | verified |
| 6. Sign up | In-app browser, synthetic account on localhost | Account created and redirected to the dashboard | verified |
| 7. Create + edit | "Start blank" → add Experience → company, location, title, start date, description | Live preview updated. Save state shown ("Saved · 1 page · Draft"). | verified |
| 8. Save + reopen | Reload the builder URL | All fields persisted. DB row `resume.data` has the experience item. `resume_version` holds 1 `created` + 1 `auto` version. | verified |
| 9. PDF export | Server exporter `createResumePdfFile` on the saved resume | 17,061-byte `%PDF-1.7` in 481 ms (cold engine). **Text is extractable** and layout correct (inspected). | verified |
| 10. DOCX export | `buildDocx` (a client-side package) on the saved resume | 9,992-byte DOCX in 36 ms; `word/document.xml` contains all entered text | verified |
| 11. Authorization | REST `GET /api/openapi/resumes/{id}` and `DELETE` | Owner → 200. **Second user → 404 (read and delete). Anonymous → 401.** Resume intact after the delete attempt. | verified |
| 12. Licenses | `pnpm -r licenses list --prod --json` | 1,362 production packages: 1,170 MIT, 73 Apache-2.0, 45 ISC, 40 BSD, others below. **No AGPL, GPL-only, SSPL or non-commercial licenses.** | verified |

### Test breakdown

| Package | Result |
|---|---|
| api (incl. DB integration suites) | 116 files, 2,951 passed |
| web | 173 files passed (1 skipped), 1,162 passed / 9 skipped |
| pdf | 75/76 files; **476 passed, 16 failed** |
| resume | 322 passed |
| server | 233 passed |
| utils | 241 passed |
| schema | 196 passed |
| import | 157 passed |
| mobile | 149 passed; **1 suite failed to start** |
| tooling | 80 passed |
| docx | 79 passed |
| env | 73 passed |
| auth | 67 passed |
| ai | 39 passed |
| fonts | 34 passed |
| mcp | 24 passed |
| ui | 18 passed |
| email | 7 passed |
| db | 6 passed |
| odt | 5 passed |
| dsh-plugin | 6 passed |

**Failures are environment gaps, not code defects:**
- All 16 `pdf` failures are in `src/forme/export-text.integration.test.ts` with `Error: spawnSync pdftotext ENOENT`. The test reads generated PDFs back with Poppler's `pdftotext` (line 27), which is not installed on this machine. Re-running needs `brew install poppler`, a system install I did not perform without approval.
- The `mobile` suite `src/dev/storyboard/edges.test.ts` failed with `Command failed: git rev-parse --git-common-dir` because the copy has no `.git`. It's irrelevant at MVP: mobile is out of scope.

## License findings (resolves open questions from `license-review.md`)

- `@formepdf/core` and `@formepdf/react` 0.31.0: `package.json` says MIT. The WASM bundles (`pkg/`, `pkg-node/`, `pkg-web/`) ship an MIT `LICENSE`, "Copyright (c) 2026 Daniel Molitor". **Cleared.**
- Items needing notices or simple compliance (none blocking):
  - `@img/sharp-libvips-*` (LGPL-3.0-or-later): a dynamically loaded native library used unmodified via `sharp`. Ship the notice, and don't statically link a modified copy.
  - `@resvg/resvg-wasm` and `lightningcss` (MPL-2.0): file-level copyleft only if we modify those files.
  - UI fonts `@fontsource*` (OFL-1.1): keep the license with the font files.
  - `node-forge`: we elect BSD-3-Clause from its BSD-3-Clause OR GPL-2.0 dual license.
  - `caniuse-lite` (CC-BY-4.0): attribution only.
  - `argparse` (Python-2.0) and the BlueOak/Unlicense/0BSD packages are permissive.
- **Fonts used in documents** are downloaded at render time from `fonts.gstatic.com` (`packages/fonts/src/webfontlist.json`). That's a privacy item, not a license blocker. `FONT_MIRROR_URL`/`WEB_FONT_BASE_URL` let us self-host, and we should do so before an EU launch.
- Still to do before launch: generate `THIRD_PARTY_NOTICES` from the license list, and rename the Pokémon-named templates.

## Observations to carry into Phase 1–3 backlog

1. **PDF is rendered in the browser** (Forme WASM via `pkg-web`) for the editor's download button, with a server renderer available. Decide which is authoritative for "exact version sent" artifacts. Recommendation: render on the server and store the bytes for submitted versions.
2. **Undo/redo scope** is the editing session: buttons are disabled after reload. Durable history is version-based (`resume_version`). That matches the "undo/redo with a defined scope" requirement; document it.
3. A "Synced changes made elsewhere" toast appeared while editing in a single tab. It needs investigation (sync/merge behaviour) before we rely on it for autosave guarantees.
4. Minor UI issue: the description editor briefly showed placeholder text overlapping typed text.
5. Dev-mode console error: React "called use() to suspend … but did not call use() when it finished" from a lazy component. Track it, though it didn't break the flow.
6. Cold PDF render ~0.5 s for a one-page resume. Load testing is a Phase 8 item.
7. The test suite needs `pdftotext` (Poppler) in CI images.

## Not covered by this spike

- PDF import of a real-world resume (unit tests pass, but no manual check), AI features (no provider configured), public sharing, the email flows, mobile, Cloudflare build, production build (`pnpm build`), Playwright e2e (browsers not downloaded), and performance and load.
- Re-running the 16 `pdftotext` tests.

## Artifacts (scratch, temporary)

- Spike copy: `/private/tmp/claude-501/-Users-sara--claude-spares-spare-0fp7gN/5b5acec7-0c99-4c05-ba6e-50cab8a7562e/scratchpad/spike/rr` (~2.5 GB, including `node_modules`). Logs are in the parent folder (`install.log`, `typecheck.log`, `test.log`, `test2.log`, `licenses.json`), and exports in `exports/`.
- The synthetic test-account credentials are stored only in the scratch `test-account.txt`.
