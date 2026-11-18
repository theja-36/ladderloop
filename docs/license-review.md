# License Review (Phase 0)

> **Not legal advice.** This page records what the license files say and flags issues for review by a qualified lawyer before any commercial use. It does not conclude that any use is permitted.

## Method

I read every `LICENSE`/`LICENCE`/`LICENSE-*`/`NOTICE` file in full. I checked `package.json` `license` fields and `pyproject.toml` `license` keys, and grepped license texts for non-commercial and Commons-Clause language. **Third-party dependency licenses (npm/PyPI) were not audited**, because dependencies were not installed.

## Per-repository license table

| Repository | License found | Source file | Commercial closed-source SaaS use | Obligations if code is incorporated | Status |
|---|---|---|---|---|---|
| reactive-resume-main | MIT | `LICENSE`, `docs/legal/license.mdx`, `package.json` | Permitted by MIT text | Keep copyright + permission notice in copies/substantial portions. Do not use "Reactive Resume" name/logo, sponsor logos, or upstream domain branding. **Dependency licenses to verify:** `@formepdf/core`, `@formepdf/react`, fonts in `packages/fonts`, Phosphor icons, harfbuzzjs. | MIT verified; deps open |
| jobsync-main | MIT | `LICENSE` | Permitted by MIT text | Keep notice in reused adapter files | verified |
| job-tracker-main 2 | MIT | `LICENSE` | Permitted by MIT text | Keep notice if any code is copied (none planned) | verified |
| rendercv-main | MIT | `LICENSE`, `pyproject.toml` | Permitted by MIT text | Keep notice. Typst itself is a separate dependency to check. | verified |
| jobseek-main (code) | MIT | `LICENSE` | Permitted by MIT text | Keep notice | verified |
| **jobseek-main (job data)** | **CC BY-NC 4.0** for the compiler's rights in selection/arrangement/enrichment; third-party content excluded | `LICENSE-JOB-DATA` | **Non-commercial only.** Do not use `apps/crawler/data/*.csv` or other collected job data. | — | **Quarantine data** |
| OpenApply-master | MIT | `LICENSE` | Permitted | Keep notice | verified |
| seekter-main | MIT | `LICENSE` | Permitted | Keep notice | verified |
| Eregion-Job-Finding-Agent-main | MIT | `LICENSE` | Permitted | Keep notice | verified |
| JobNavigator-main | MIT | `LICENSE` | Permitted | Keep notice | verified |
| CareerDesk-main | MIT | `LICENSE`, `backend/LICENSE`, `backend/pyproject.toml` | Permitted | Keep notice. Has `third_party/python_license_overrides` (not reviewed). | verified (top level) |
| jobfindsme-main | MIT | `LICENSE` and `LICENSE-MIT-PRIOR` (byte-identical per `diff -q`) | Permitted | Keep notice | verified |
| JobTrail-master | MIT | `LICENSE`, `package.json` | Permitted | Keep notice | verified |
| AutoApply-master | MIT | `LICENSE` | Permitted by text; **rejected on policy grounds** | — | verified |
| Auto_job_applier_linkedIn-main | MIT; **was AGPL-3.0 before Aug 2026** (`NOTICE`) | `LICENSE`, `NOTICE` | Current text permits; older copies remain AGPL. **Rejected on policy grounds.** | — | verified |
| jobtriage-master | MIT (`LICENSE`); `package.json` says ISC | `LICENSE` | Permitted; inconsistency to note | — | verified |
| wordcraft-main | MIT OR Apache-2.0 (at your option); **ArtCraft name/wordmark/logos excluded** (`docs/brand/LICENSE-brand.txt`) | `LICENSE-MIT`, `LICENSE-APACHE`, `NOTICE` | Permitted for code; brand assets not | Apache-2.0 NOTICE propagation if chosen | verified |
| Massive-Job-Internship-Sites-main | Apache-2.0 | `LICENSE` | Permitted for the list text. Listed third-party sites have their own terms. | Keep LICENSE/NOTICE if redistributed | verified |
| **dossier-main** | **AGPL-3.0-only** | `LICENSE`, `package.json`, README:157 | **Copyleft with network-use clause (§13):** offering a modified version to users over a network requires offering them the corresponding source. Incompatible with a closed-source SaaS if code is incorporated. | — | **Quarantine (reference only)** |
| **JobCtrl-main** | **AGPL-3.0-only** | `LICENSE`, `NOTICE`, `package.json` | Same as above | — | **Quarantine (reference only)** |
| **EasyApplyJobsBot-main** | **CC BY-NC-SA 4.0** | `LICENSE` | **Non-commercial**; share-alike | — | **Quarantine / reject** |
| Awesome-CV-master | LPPL 1.3c | `LICENCE` | Generally permissive for use. Modification/distribution conditions differ from MIT (renaming requirements for modified files). | Review before redistributing any `.cls` derivative | verified (not planned) |
| **JobScout-main** | **No license file** | — | All rights reserved by default; **no permission** | — | **Quarantine** |
| **Job_Apply_Agent-main** | **No license file** | — | No permission | — | **Quarantine** |
| **job_pilot-main** | **No license file** (tutorial from a commercial education channel) | — | No permission | — | **Quarantine** |
| **job-tracker-main** | **No LICENSE file**; `package.json` `"license": "ISC"` (likely `npm init` default) | `package.json` | Unclear: a manifest field without license text is weak evidence | — | **Quarantine pending review** |
| **awesome-ai-startups-hiring-main** | **No license file** | — | No permission to copy the list or data | — | **Quarantine (do not copy data)** |

## Copyleft and network-use flags (need qualified review)

1. **AGPL-3.0 (dossier, JobCtrl):** do not copy code, schemas, prompts or templates. Clean-room reimplementation of *ideas* only, and the implementer should work from our own specs rather than the source text.
2. **CC BY-NC / BY-NC-SA (jobseek job data, EasyApplyJobsBot):** incompatible with a commercial product.
3. **Relicensing history (Auto_job_applier):** if anyone obtained an AGPL-era copy, that copy stays AGPL. Moot because the repo is rejected.

## Update 2026-11-17 (verification spike)

- `@formepdf/core` and `@formepdf/react` are **MIT** (the WASM bundle ships an MIT LICENSE, © 2026 Daniel Molitor). **Resolved.**
- Production dependency tree: 1,362 packages, no AGPL, GPL-only, SSPL or non-commercial licenses. The LGPL, MPL, OFL and CC-BY items need only notices or unmodified use. See `spike-reactive-resume.md`.
- Document fonts are fetched from Google Fonts at runtime. That's a privacy item (D-011), not a license blocker.

## Update 2026-11-18 (full audit and vendor terms)

- Per-repository licence findings are in `audit/*.md` (field 17). New notes beyond the table above:
  - **Awesome-CV: LPPL 1.3c.** A modified class must not keep the same name. The author's sample résumé is not freely reusable (`README.md:167`). Reference only.
  - **wordcraft: MIT OR Apache-2.0**, but the ArtCraft name, wordmark and logos are excluded (`docs/brand/LICENSE-brand.txt`). Reference only.
  - **Massive list: Apache-2.0** covers the list's text, not the listed sites.
  - **awesome-ai-startups-hiring: no licence** (field 17); the funding data carries its own accuracy warning. Reference only.
  - **rendercv: MIT**; Typst and bundled fonts have their own licences (not reviewed). Reference only.
- **Vendor terms for candidate data sources** (not code licences) are in `audit/source-terms-verification.md`. Adzuna's terms require a licence for a product that generates revenue or leads, with attribution (a labelled "Adzuna" logo link). Greenhouse, Lever and Ashby document public read endpoints but state no licence for third-party reuse; that gap is a question for the vendors, not something to assume away. These are summaries relayed by a fetch tool and must be re-read at the source before reliance.
- No legal clearance is claimed. This is an engineering-level review that identifies obligations; a qualified lawyer should review before launch.

## Open license questions to resolve before adopting Reactive Resume (original list; see update above)

- `@formepdf/core` / `@formepdf/react` 0.31.0: license and any native/WASM binary terms.
- Fonts used by `packages/fonts` and the PDF templates (OFL/Apache/other), plus whether fonts are fetched at runtime from a third-party CDN (privacy implication).
- Phosphor icons license (believed MIT; to be confirmed from installed metadata).
- Full transitive dependency license list (`pnpm licenses list`) during the verification spike.
- Template names reference a third-party franchise (Pokémon names). Rename them before commercial launch to avoid trademark issues.

## Attribution plan (if Option A or B is approved)

Keep the upstream MIT `LICENSE` text in `lol/THIRD_PARTY_NOTICES.md` with the copyright line "Copyright (c) 2026 Amruth Pillai". Do the same for any jobsync adapter files reused ("Copyright (c) 2024 gsync").
