# Product-v3: consolidated report

Date **2026-11-27**. The work is an uncommitted working tree. Nothing was committed, pushed, bought, deployed, applied
or emailed. No live job source, model, mailbox or GitHub reading was switched on.

Aarivi: only its public homepage had been read, before this phase, so its features, prices, user counts and results are
vendor claims. No text, screen, code, asset or branding of theirs is used.

## 1. Built and verified locally

Real PostgreSQL, production build, Chromium and WebKit, synthetic accounts. "Verified" means the behaviour works here,
not that it is useful to a real person.

| Area                | What a person can do                                                                                                                                    | Where                          |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------ |
| Employers (V-A)     | Browse employers built from held listings; see open roles with source and last check; follow, keep a private note, add their own startup tag; filter    | Discover, Employers            |
| Email updates (V-B) | Paste a message, get at most one suggested status with the sentence that caused it, confirm, correct or delete                                          | Applications, Email updates    |
| Outreach (V-C)      | Type and confirm a recipient and where it came from, edit a draft, approve the exact text, copy it, record an opt-out or reply. There is no way to send | Career, Outreach               |
| Portfolio (V-D)     | Lay out chosen facts and projects, edit, pick one of two styles, preview, download one HTML file, print, delete                                         | Career, Portfolio              |
| Project evidence    | Add a repository by typing, see which skills its own words support, write a fact that stays linked to that project                                      | Career, Project evidence       |
| Guide and readiness | One list of what needs attention per application, stated deadlines (with an early-career filter), skill gaps with the person's own links                | Applications, Readiness; Today |
| AI credits (V-G)    | See used and remaining; the server refuses requests past the operator's monthly number. With no number set it says there is no credit limit             | Settings, Plan                 |
| Visual system (V-0) | New type, colour, spacing, radius, elevation and motion tokens in light and dark; navigation shell, cards, lists and tables restyled; new fonts         | `design-system.md`             |
| Kept from before    | Interview preparation, offer comparison, source warnings, AI settings (local-only mode, spend cap, time limits)                                         | Restyled only                  |

Rules that hold for the new records: filtered by owner with cross-user denial tests, included in the account export
without internal hashes, removed with the account.

**Partly done, compared with what you asked for**

- **Optional chat grounded in your records** is still the existing Coach. It needs a model and does not cite internal
  records.
- **Contact research** is manual: the person records the recipient and where they found it. lol looks nobody up.
- **Linking evidence to resume bullets** goes through facts: a fact written from a project remembers the project, and
  resume edits can use facts. There is no direct button from a repository to a bullet.
- **Startup discovery** is the employer lens plus your own tag. No source states a company's size or stage.
- **Redesign depth:** onboarding, Today, Discover, employer pages, pipeline, the new workspaces, Career, offers and
  settings have layout changes. The job detail, documents, resume and cover-letter workspaces changed through tokens and
  type only.

## 2. Fixture or synthetic only

| Area              | What the evidence is                                                                   |
| ----------------- | -------------------------------------------------------------------------------------- |
| Employer pages    | Made-up sample listings, labelled on screen                                            |
| Email classifier  | Written English messages. No real mailbox or real recruiter mail                       |
| GitHub reader     | Fake responses, including rate-limit replies. No request was sent to GitHub by the app |
| AI routing, caps  | Fake model servers                                                                     |
| Screens and tests | Synthetic accounts; every seeded record says SAMPLE or "(synthetic)"                   |

## 3. Not verified against anything live

Job coverage (it is zero), any local or paid model and so any AI output quality, Gmail, email delivery, outreach,
portfolio hosting, billing, GitHub reading, and use by a real person.

## 4. Gates that are yours

| Decision                                                                                            | Ref           |
| --------------------------------------------------------------------------------------------------- | ------------- |
| Judge the new look by eye, ideally with a few users                                                 | P3-10, O-16   |
| Approve a first live job source in writing                                                          | O-1, O-13     |
| Gmail: restricted scopes mean Google verification and a security assessment renewed every 12 months | P3-2          |
| A receiving domain and mail provider, if you want a forwarding address                              | P3-1          |
| Any outreach sending: provider, legal review, opt-out wording                                       | P3-3          |
| Public portfolio hosting and takedown                                                               | P3-4          |
| Switching on the GitHub reader after reviewing terms and limits                                     | P3-5          |
| Billing, plans and prices; the monthly credit number                                                | P3-7, O-21    |
| Installing Ollama and downloading models; a paid provider and budget                                | O-17, O-5     |
| Legal review of terms, privacy and sponsorship wording; hosting and email delivery                  | O-8, O-7, O-4 |

Details: `../backlog.md`, `../product-v2/owner-actions.md`, `email-status-design.md`.

## 5. Remaining defects and limits

| Limit or defect                                                                         | Effect                                     |
| --------------------------------------------------------------------------------------- | ------------------------------------------ |
| Skill matching compares words: it treats "Java Script" as containing "Java" (P3-8)      | A skill can be shown as supported wrongly  |
| Pasted messages are read by English rules only (P3-9)                                   | Other languages get no suggestion          |
| Employer pages read at most 20,000 open listings, list 200 employers and 100 roles each | Counts would be short on a large catalogue |
| Documents, resume, cover-letter and job detail screens were not restructured            | They look less changed than the rest       |
| Open chat does not cite your records; no direct link from a project to a resume bullet  | See section 1                              |
| Exported portfolio uses the reader's installed fonts                                    | It can look different on another computer  |
| Readiness covers the 25 saved applications with the nearest deadlines                   | More than that are not listed there        |

## 6. Before and after

Side-by-side sheets in `screens/sheets`: `desktop-1.png`, `desktop-2.png`, `phone.png`, and `new-screens.png` for the six
screens that did not exist. The full sets are `screens/before` and `screens/after`, at 1440, 834 and 390 pixels wide.

What changed to the eye: one new interface typeface with a serif kept for page titles only, cooler neutrals, a tinted
navigation rail with a raised current item, figures in the interface face instead of the serif, lists held in cards,
section tabs above grouped pages, and Today leading with what needs you before suggestions from Discover. The change is
moderate rather than dramatic. Whether it reads as premium is your call.

The "before" set is incomplete. Most phone captures taken at the start showed only the loading screen. Five phone
screens use the previous pass's screenshots instead; the rest have no phone "before". There is no pixel-diff regression
baseline, and automated accessibility checks do not judge visual quality.

Local measurements on the production build before the later changes of the next phase, on one laptop under other load.
They are not a before-and-after comparison: the "before" run was not valid.

| Page (desktop)            | Largest paint | Layout shift | JavaScript transferred |
| ------------------------- | ------------- | ------------ | ---------------------- |
| `/dashboard`              | 884 ms        | 0.0101       | 919,709 B              |
| `/dashboard/discover`     | 572 ms        | 0.0494       | 813,369 B              |
| `/dashboard/applications` | 680 ms        | 0            | 926,017 B              |
| Documents                 | 668 ms        | 0.0001       | 838,449 B              |

Fonts 73,560 B; stylesheet 67,689 B.

## 7. Fonts, components and repositories used

| What             | Version | Licence     | Use                                                    |
| ---------------- | ------- | ----------- | ------------------------------------------------------ |
| Geist (variable) | 5.3.0   | SIL OFL 1.1 | Interface. Newly added                                 |
| Noto Sans Telugu | 5.3.0   | SIL OFL 1.1 | Telugu glyphs. Newly added                             |
| Geist Mono       | 5.3.0   | SIL OFL 1.1 | Figures in dense tables. Already in the font catalogue |
| Instrument Serif | 5.3.0   | SIL OFL 1.1 | Page titles only. Already in the font catalogue        |

All come from the Fontsource packages and are served by this installation, with the notices in
`apps/web/public/third-party-notices.txt`. Inter was compared and not shipped. Figtree, the previous interface font, was
removed. No new UI component library, and no code from another repository, was added in this phase. Components are the
existing Base UI based ones.

## 8. Verification results

See `verification.md`.

## 9. Review it

http://localhost:3100, this machine only. Steps: `review-walkthrough.md`.
