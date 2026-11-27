# Launch Checklist

Nothing here declares legal compliance. Items marked **Q** need current review by a qualified professional in the country concerned. Status is evidence-based; blank means not started.

## Global

| Area          | Item                                                                                                | Status       |
| ------------- | --------------------------------------------------------------------------------------------------- | ------------ |
| Authorization | Cross-user denial tests for every feature; admin access least-privilege                             | Partial      |
| Data          | Private storage, expiring links; upload validation and parser isolation                             | Open         |
| Data          | Export and deletion; retention and backup-deletion policy; restore test                             | Open         |
| AI            | Subprocessor list, data flows, no training on user data by default, consent and revocation controls | Open         |
| AI            | Evaluation fixtures pass with an approved provider                                                  | Open         |
| Integrations  | Every enabled source is `permitted` with evidence and authorization; coverage text is honest        | None enabled |
| Secrets       | Keys rotated; none in source, logs or fixtures; exposed identifiers in audited repositories rotated | Open         |
| Brand         | Final name and brand; upstream branding removed; third-party notices and font licence texts served  | Partial      |
| Ops           | CI green; error monitoring with redaction; incident and rollback runbooks; load test                | Open         |
| Support       | Support workflow; abuse handling; takedown path                                                     | Open         |
| Legal **Q**   | Terms, privacy notice, cookie consent, subprocessor agreements, licence review of dependencies      | Open         |

## Per-country template (copy for US, GB, IN, AU and each European country)

| Item                                                                                                                | Notes                                                               |
| ------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| Market config reviewed (`markets.ts`): formatting locale, currency, pay period, résumé vs CV term, internship terms | Config exists; not validated per country                            |
| Verified job sources listed, or "none" stated plainly                                                               | Today: none for every country                                       |
| Interface language available, separate from market availability                                                     |                                                                     |
| Privacy law and data-transfer arrangements **Q**                                                                    | e.g. GDPR/UK GDPR, India DPDP, Australia Privacy Act, US state laws |
| Consumer-law, tax and billing treatment **Q**                                                                       | Only when billing exists                                            |
| Employment-related claims reviewed: no outcome promises, no visa or work-authorization advice                       |                                                                     |
| Accessibility and mobile pass for the core journey                                                                  |                                                                     |
| Owner go/no-go for the country                                                                                      |                                                                     |

## Release gates (the product is not launch-ready while any is unmet)

| Gate                                                                                                                 | Status                                                            |
| -------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| Owner review of the Phase 1 specifications                                                                           | Pending                                                           |
| A decision on automatic job sources, or a deliberate launch with manual intake only, stated plainly in the product   | Manual intake works; the decision is the owner's (E-1)            |
| Live AI provider chosen, key held, spend limit set, model-in-the-loop fixtures passed                                | Not met (E-3)                                                     |
| Payment provider chosen and verified in its test mode, price and terms written by the owner                          | Not met (E-8); foundation built                                   |
| Legal and privacy review (terms, privacy notice, consent, subprocessors, per-country items)                          | Not met (E-4)                                                     |
| Screen-reader pass of the core journey                                                                               | Not met                                                           |
| Exposed credentials in the audited sibling folders rotated by their owner                                            | Not verified (E-5)                                                |
| Production hosting, backups with a restore drill, alerting, rollback exercised on real infrastructure                | Not met (E-7)                                                     |
| Independent security review                                                                                          | Not done                                                          |
| Final brand assets                                                                                                   | Polish item (name decided)                                        |
| Container-level isolation of the server (unprivileged user, read-only filesystem, egress limits)                     | Not met (operator; `security-parsing.md`)                         |
| Real payment provider adapter: signature, replay, ordering and delivery semantics tested in the provider's test mode | Not met (E-8); only the provider-independent handling is verified |

## Deployment hardening (needed because a worker thread is not a sandbox)

| Item                                                                                                  | Status              |
| ----------------------------------------------------------------------------------------------------- | ------------------- |
| Server runs as an unprivileged user, read-only root filesystem, writable only where it must (uploads) | Not exercised (E-7) |
| Secrets are not in files the server user can read; no `.env` on the instance disk                     | Not exercised       |
| Outbound network limited to the database, Redis, storage and user-configured AI and search providers  | Not exercised       |
| `TRUSTED_PROXIES` set to the real reverse proxy; Redis configured so rate limits are shared           | Not exercised       |
| pdf.js and other parsers kept current; advisory audit repeated before launch                          | Open                |
| Memory sized for 3 PDF workers (up to about 1.5 GB) per instance                                      | Open                |
