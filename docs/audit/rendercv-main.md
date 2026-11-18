# Audit: rendercv-main

Verdict: **Reference only; fallback PDF renderer.** MIT Typst-based CV renderer in Python. Not needed while Reactive Resume's TypeScript renderer works.

| # | Field | Finding | Status |
|---|---|---|---|
| 1 | Path / origin | `rendercv-main/`, no Git metadata. `pyproject.toml` version **2.8**, Python ≥ 3.12; deployed at `rendercv.com` per README. | V |
| 2 | Verified purpose | CV as YAML in, PDF (plus PNG, HTML, Markdown) out with Typst typography; designed for academics and engineers. | V |
| 3 | Stack | Python (Pydantic, Jinja2, `typst` bindings >= 0.14.8), `uv` lockfile, mkdocs documentation, `schema.json` (JSON Schema of the CV file). | V |
| 4 | Main modules / paths | `src/rendercv/{cli,schema,renderer,exception.py}`; renderers `renderer/{pdf_png,typst,html,markdown}.py`, templater, bundled `rendercv_typst` package (`lib.typ`, `typst.toml`), 44 `.typ` templates; `scripts/ats_proof/` (a published ATS-compatibility test corpus and analysis). | V |
| 5 | Real vs placeholder | Mature: 21k lines, 58 test files, no placeholders found. | V |
| 6 | Auth / authorization | None (CLI). | V |
| 7 | Data model | The YAML schema (`schema.json`). No database. | V |
| 8 | External integrations | None at runtime (fonts and packages bundled or via Typst). | P |
| 9 | AI providers | None. | V |
| 10 | Resume | Pure render: structured YAML → PDF. No editor, no import. | V |
| 11 | Discovery / application | None. | V |
| 12 | Tracking | None. | V |
| 13 | Tests / build | 58 test files; CI (7 workflows). **Not run.** | N |
| 14 | Deployment | A pip package or Docker (`Dockerfile`, devcontainer). Low for a CLI; a hosted renderer would add a Python runtime. | V |
| 15 | Maintenance | Version 2.8, documentation site, 7 workflows. | P |
| 16 | Security / privacy | `.claude/settings.json` declares a PostToolUse hook that runs `just check` (affects only agent sessions opened inside this folder). Typst compiles user-provided content; a service would need sandboxing and a resource limit. | V |
| 17 | Licence | MIT, "Copyright (c) 2023 to present Sina Atalay and individual contributors". Typst itself and bundled fonts have their own licences (not reviewed). | V |
| 18 | Exact reusable files | None adopted. `scripts/ats_proof/` is a useful method reference for testing text extraction. | P |
| 19 | Integration effort / coupling | A second runtime (Python + Typst) for no gain today. | P |
| 20 | Recommendation | **Reference only.** Keep as the documented fallback if Forme-based export proves inadequate. | — |
