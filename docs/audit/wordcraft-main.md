# Audit: wordcraft-main

Verdict: **Reference only.** A pure-Rust word processor (alpha). Not a web product component; potentially useful later as a DOCX fidelity reference.

| # | Field | Finding | Status |
|---|---|---|---|
| 1 | Path / origin | `wordcraft-main/`, no Git metadata. `NOTICE`: "ArtCraft Team and the WordCraft contributors". | V |
| 2 | Verified purpose | An open-source, modern word processor with a ribbon, styles, tables, track changes, references and mail merge; reads and writes `.docx`; native on macOS/Windows/Linux and in the browser via WebAssembly. | V |
| 3 | Stack | Rust workspace (`crates/`: `control-key, doc, docbin, docx, engine, fonts, formats, geom, layout, mcp, pdf, render, ui-egui, zotero`), apps `wordcraft`, `wordcraft-cli`, `wordcraft-web`; egui UI. | V |
| 4 | Main modules / paths | `crates/docx` (DOCX read/write), `crates/layout` (page layout), `crates/pdf`, `crates/mcp`, `xtask`. | V |
| 5 | Real vs placeholder | Large: 333k lines, 138 test files. `ROADMAP.md` (1,464 lines) self-describes "**Stage: alpha**, next: beta, ~15 points (60% → 75% ready for real work)". | V |
| 6 | Auth / authorization | None (desktop/WASM). | V |
| 7 | Data model | Document model crates (`doc`, `docbin`). | V |
| 8 | External integrations | Zotero crate; MCP crate. | V |
| 9 | AI providers | One Anthropic reference. | P |
| 10 | Resume | General documents, not résumés. Reads/writes DOCX with track changes. | V |
| 11 | Discovery / application | None. | V |
| 12 | Tracking | None. | V |
| 13 | Tests / build | 138 test files; CI (9 workflows). **Not run** (needs a Rust toolchain, which is not installed here). | N |
| 14 | Deployment | Native bundles and a WASM build. | V |
| 15 | Maintenance | Roadmap "last updated 2026-11-12". | V |
| 16 | Security / privacy | Parses untrusted DOCX in Rust (memory-safe), a point in its favour for a future import path. Not reviewed. | P |
| 17 | Licence | **MIT OR Apache-2.0**, at your option (`LICENSE-MIT`, `LICENSE-APACHE`, `NOTICE`). **ArtCraft name, wordmark and logos are excluded** (`docs/brand/LICENSE-brand.txt`). | V |
| 18 | Exact reusable files | None now. Possible later: `crates/docx` as a reference for DOCX export fidelity tests. | P |
| 19 | Integration effort / coupling | Very high (Rust). | — |
| 20 | Recommendation | **Reference only.** | — |
