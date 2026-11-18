# Audit: JobCtrl-main

Verdict: **Reference only (AGPL-3.0, quarantined).** Excellent design ideas; none may be copied. Anyone who writes `lol` code must work from the ideas listed here, not from reading its source.

| # | Field | Finding | Status |
|---|---|---|---|
| 1 | Path / origin | `JobCtrl-main/`, no Git metadata. README: `github.com/ebarti/JobCtrl`, `jobctrl.dev`. Release notes `v0.2.0` ("early access"). | V |
| 2 | Verified purpose | Local job-search automation where "You approve every application": discover, enrich, score, tailor a resume and PDF, prepare the application for review, track outcomes, contacts and outreach drafts. | V |
| 3 | Stack | pnpm monorepo (TypeScript 6, React 19, Vite 7: `apps/web`, `apps/extension`, `apps/demo-edge`; `packages/{contracts,api-client,domain-types}`), Python automation worker (`workers/automation`: Playwright, httpx, pydantic, Codex/Claude agent SDKs), Go launcher (`launcher/cmd/*`), SQLite, Temporal workflows. | V |
| 4 | Main modules / paths | `workers/automation/src/jobctrl/features/{applications,companies,compensation,contacts,digest,discovery,fit,interviews,jobs,learning,offers,outreach,profile,requirements,resumes}`; `apps/web` routes (`/jobs`, `/apply-review`, `/evidence-map`, `/pipelines`, `/interviews`, `/outreach`, …). | V |
| 5 | Real vs placeholder | Large and mature: 1,130 non-test source files; TODO 6, NotImplemented 2. Only 21 test files matched by my script, which probably undercounts (naming). | V / P |
| 6 | Auth / authorization | No account; local only, "no hosted backend". Provider credentials (Codex, Claude, Google) are connected by the user in Settings. | V / P |
| 7 | Data model | SQLite; tables include `app_events`, `app_action_runs`, `app_model_calls`, `applications_decisions`, `applications_determinations`, `application_feedback_*`, and a settings/schedule family. | V |
| 8 | External integrations | Job boards and company sources; Gmail (send approved email applications); Greenhouse/Lever/Ashby endpoints; LLM providers; a demo site with Google Analytics behind a consent component (`apps/web/src/demo/consent/DemoGoogleAnalytics.ts`). | V / P |
| 9 | AI providers | Claude (via the Claude Agent SDK), Codex/OpenAI, Gemini; a daily LLM budget ($25 default). | V |
| 10 | Resume | Tailored resume + PDF; "Apply review" page to edit it and approve the **exact version** for each application. | V |
| 11 | Discovery / application | Discovery from configured sources. **Applying:** a dry run inspects the form and submits nothing; the user fills in and submits browser forms; the only automatic submission is an approved email from the user's Gmail, "sent at most once". | V |
| 12 | Tracking | Applications, decisions, outcomes, contacts, interviews, offers, outreach, evidence map. | V |
| 13 | Tests / build | CI: 17 workflow files (`ci.yml`, `ci-e2e.yml`, `ci-static.yml`, `dco.yml`, …). **Not run.** | N |
| 14 | Deployment | Signed local release for Apple-silicon macOS, installed with `curl -fsSL https://jobctrl.dev/install.sh | sh` (README:32; **do not run**). | V |
| 15 | Maintenance | Very active (docs site, demo site, issue triage workflows). | P |
| 16 | Security / privacy | README "Safety" section: auto-apply off by default; a confirmed application to an opening blocks further submissions; equivalent roles at the same employer need explicit confirmation; LLM budget. CAPTCHA and login pages yield a manual-action state, not a bypass (`workers/automation/src/jobctrl/features/applications/inspection.py:23`, `contacts/source_policy.py:242`). Concern: the pipe-to-shell installer, and agent tooling with broad local reach. | V |
| 17 | Licence | **AGPL-3.0-only** (`LICENSE`, `NOTICE`, `package.json`). Offering a modified version over a network requires offering source to its users. | V |
| 18 | Exact reusable files | **None.** Ideas to reimplement from our own spec: (a) generated drafts that invent a metric, date, title or employer **fail validation**; (b) approve the **exact version** per application; (c) dry-run form inspection that submits nothing; (d) email submission at most once, to the approved recipient with the approved attachment; (e) a confirmed application blocks duplicates, with an explicit override for similar roles; (f) a daily LLM budget; (g) CAPTCHA/login as a named manual-action state. | V |
| 19 | Integration effort / coupling | Not applicable (cannot reuse code). | — |
| 20 | Recommendation | **Reference only.** Its README is a useful checklist against which to review `lol`'s application-submission design. | — |
