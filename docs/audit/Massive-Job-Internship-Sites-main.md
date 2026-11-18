# Audit: Massive-Job-Internship-Sites-main

Verdict: **Reference only (a link list, not an integration source).** Listing a website is not permission to integrate it, and its descriptions are unverified claims.

| # | Field | Finding | Status |
|---|---|---|---|
| 1 | Path / origin | `Massive-Job-Internship-Sites-main/`, no Git metadata, no origin. Three files: `README.md`, `LEARN.md`, `LICENSE`. | V |
| 2 | Verified purpose | A Markdown directory of job and internship sites, in tables numbered 1–100 (sections A–G: visa-sponsorship boards, US H-1B/OPT, European boards, remote-first tech boards, direct-apply boards, vetted networks, regional boards) and longer lists by theme and tier. | V |
| 3 | Stack | Markdown only. | V |
| 4–12 | Modules, auth, data, integrations, AI, resume, discovery, tracking | None. It describes sites; it has no code. | V |
| 13 | Tests / build | None. | V |
| 14 | Deployment | None. | V |
| 15 | Maintenance | Unknown; no dates in the files read. | P |
| 16 | Security / privacy | The README header advertises "**Contact For Renting**" through Telegram, Discord and Signal links, which is unrelated to the list's stated purpose. Treat every link as untrusted; I did not visit any. | V |
| 17 | Licence | Apache-2.0 (`LICENSE`), covering the list's text. Each listed site has its own terms. | V |
| 18 | Exact reusable files | None. It can seed a **research backlog** of sources to evaluate (for example visa-sponsorship boards for the UK/US/AU/IN), each to be checked for an official API, a licence and terms before any use. Its claims such as "verified against the Home Office register" are the site operators' marketing, not our evidence. | V |
| 19 | Integration effort | Not applicable. | — |
| 20 | Recommendation | **Reference only.** | — |
