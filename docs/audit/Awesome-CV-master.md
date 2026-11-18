# Audit: Awesome-CV-master

Verdict: **Reference only.** A LaTeX class; we do not run LaTeX. Included for typographic inspiration and a licence note.

| # | Field | Finding | Status |
|---|---|---|---|
| 1 | Path / origin | `Awesome-CV-master/`, no Git metadata. README: `github.com/posquit0/Awesome-CV`. Class `awesome-cv.cls` v1.6.1 (2017/02/05). | V |
| 2 | Verified purpose | A LaTeX template for a CV, résumé or cover letter. | V |
| 3 | Stack | LaTeX (XeLaTeX/LuaLaTeX), `Makefile`, `latexmkrc`, Dockerfile, `.tex` examples (`resume`, `cv`, `coverletter`). | V |
| 4 | Main modules / paths | `awesome-cv.cls`, `examples/`, `tests/`. | V |
| 5 | Real vs placeholder | Complete template. | V |
| 6–9 | Auth, data, integrations, AI | None. | V |
| 10 | Resume | Rendering only, from hand-written `.tex`. | V |
| 11–12 | Discovery, tracking | None. | V |
| 13 | Tests / build | CI (6 workflows) builds the examples. **Not run.** | N |
| 14 | Deployment | A TeX toolchain or Docker. | V |
| 15 | Maintenance | Class dated 2017; CI workflows present. | P |
| 16 | Security / privacy | LaTeX can execute shell commands when `--shell-escape` is on; a service would have to disable it. | P |
| 17 | Licence | **LPPL 1.3c** (`LICENCE`), with these obligations: a *modified* class must not be distributed under the same name, and the licence's notice and maintenance conditions apply. The README also says the author's **sample résumé** may be modified for your own use "but please don't use my resume for anything else without my permission" (`README.md:167`): the sample content is not freely reusable. | V |
| 18 | Exact reusable files | None. | — |
| 19 | Integration effort | Not applicable. | — |
| 20 | Recommendation | **Reference only.** | — |
