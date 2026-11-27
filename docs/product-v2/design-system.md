# lol design system (v2)

One system for onboarding, discovery, documents and tracking. It extends the calm oklch tokens already in `packages/ui/src/styles/globals.css`; it adds structure, not a new look. No new UI dependency (see `skills-and-tools.md`).

## 1. Character

Calm, plain, student-first. A first-time user should know within one screen what lol will do for them and what it will not. Quiet surfaces, one accent, generous spacing, text that reads like a person wrote it. No gamified scores, no confetti, no countdown pressure, no urgency colours except for real deadlines.

## 2. Tokens (existing, named here so screens use only these)

| Group     | Tokens                                                | Rule                                                                                               |
| --------- | ----------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| Surfaces  | `--bg`, `--surface`, `--raised`, `--sunken`           | Page on `--bg`; cards on `--surface`; popovers and sheets on `--raised`; inset wells on `--sunken` |
| Lines     | `--line`                                              | 1 px borders, no heavy outlines                                                                    |
| Ink       | `--ink`, `--ink-2`, `--ink-3`                         | Primary text, secondary, meta. `--ink-3` never for text smaller than 13 px                         |
| Accent    | `--accent` (green)                                    | One primary action per view                                                                        |
| Semantic  | danger / warn / info, each soft and text              | Used for state, never decoration                                                                   |
| Stages    | `--stage-*`                                           | Application pipeline only                                                                          |
| Elevation | existing shadow tokens                                | Only popovers and sheets are elevated; cards are flat                                              |
| Motion    | `--d1` 120 ms, `--d2` 200 ms, `--d3` 320 ms, `--ease` | See section 7                                                                                      |
| Paper     | `--paper`                                             | The resume page only                                                                               |

New semantic additions (added to `globals.css`): `--sample` (soft background and text for "Sample listing" badges, distinct from info so synthetic data is never mistaken for status) (the sample tokens are `--sample-soft` and `--sample-text`). There is no `--unknown` token: unknown values reuse the neutral ink and line tokens with a dashed outline.

## 3. Typography

Figtree for interface, Instrument Serif for page titles and onboarding questions only, Geist Mono for numbers in tables (salary, dates). Scale: 12 / 13 / 14 (body) / 16 / 20 / 28. Line height 1.5 body, 1.2 titles. Max line length 68 ch for reading text (descriptions). Salary and dates always show the currency or timezone they were published in.

## 4. Spacing and layout

4 px base; common steps 4, 8, 12, 16, 24, 32, 48. Page gutter 16 px on phones, 24 px from 768 px, content max width 1200 px; reading column 720 px. Discover uses a three-region layout on wide screens (filters 280 px, list 420 px, detail flexible) that collapses to list then detail with a back action below 1024 px, and to a filters sheet below 768 px.

## 5. Navigation architecture

Primary destinations, in the order a job seeker thinks:

1. **Discover**: personalised matches, search, saved searches, saved and dismissed. _(new home)_
2. **Applications**: tracking, preparation workspace, interviews, offers (existing).
3. **Documents**: resumes and cover letters (existing).
4. **Plan** (was Today): what needs you today, follow-ups, approvals queue.
5. **Career** (labelled "Career" in the shipped navigation; it holds the profile): preferences, confirmed facts, LinkedIn, work authorization sharing, sources and coverage.

Settings, Trash and Help stay in the account menu. The Career area's coach, knowledge and offers remain reachable from Career, Applications and Plan; no route is deleted, and old URLs redirect. Phone layout: bottom bar of the five destinations; wide: left rail (collapsed rail already exists).

## 6. Component states and patterns

Every interactive component defines: default, hover, focus-visible (keyboard-only ring, existing rule), active, disabled (with a reason where it blocks a task), loading (skeleton, not spinner, for lists), error (what happened, what to do), empty (what this is, how to fill it). Patterns added by v2:

- **Onboarding step**: one question, plain-language why-we-ask, answer controls, `Skip` and `Back` always present, progress that shows steps not percentages, every answer editable afterwards from Career.
- **Listing row**: title, company, place and arrangement, published pay _or_ "Pay not published", posted or "Posted date unknown", source label, state chips. Sample listings carry the **Sample listing** badge in the row and detail.
- **Evidence block**: "Why this matched" (named reasons with quoted text), "Gaps" (named), "Unknown" (named). Never a number.
- **Unknown value**: dashed outline chip reading "Unknown", with a tooltip saying what is unknown and why.
- **Source line**: "From Source name · first seen D · last checked D" plus "Open original listing". Freshness over 14 days shows "Not checked recently".
- **Approval card**: exact payload, what will happen, what will not, `Approve`, `Edit`, `Reject`; changes after approval reset it to pending.
- **Coverage panel**: sources, markets, listing counts, last polled, health; when zero it says so plainly.
- **Sensitive question**: always asks the user; never prefilled.

## 7. Motion

Purpose only: orient (list to detail), confirm (saved state), reveal (sheet). Durations 120 / 200 / 320 ms with `--ease`; transform and opacity only; no looping or parallax. `prefers-reduced-motion: reduce` removes movement and keeps instant state changes. View transitions are used only for list-to-detail and are skipped when unsupported or reduced.

## 8. Responsive rules

Mobile first. Touch targets at least 44 px. No horizontal page scroll at 320 px. Filters are a bottom sheet on phones with an applied-count badge. Tables become stacked rows. Text never truncates without an accessible full value. Tested at 320, 390, 768, 1024 and 1440 px.

## 9. Accessibility rules

WCAG 2.2 AA target. Visible focus; logical order; labels on every control; error text tied with `aria-describedby`; live regions for save and result counts; chips and badges not colour-only; contrast checked for `--ink-3` and `--sample-text`; full keyboard operation of filters, list and detail; dialogs and sheets trap and restore focus (Base UI). Automated axe checks run in the end-to-end suite and are not a substitute for the manual keyboard pass in the acceptance checklist.

## 10. Content rules

No promises of interviews, hiring, ATS acceptance or visa outcomes. No "AI-powered match score". Pay is "as published", with currency and period. Applicant count is shown only when a source supplies it, with its definition and time; otherwise "Applicant count unavailable". Sample content is always labelled. Sponsorship copy is "evidence", never "eligible".

## 11. Third-party UI repositories (checked 2026-11-19, README and licence pages only)

| Repository                     | Licence      | Notes                                                               | Decision                                |
| ------------------------------ | ------------ | ------------------------------------------------------------------- | --------------------------------------- |
| shadcn-ui/ui                   | MIT          | Source you copy and own; `packages/ui` already follows this pattern | Pattern already in use                  |
| radix-ui/primitives            | MIT (WorkOS) | This product uses Base UI instead                                   | Not added                               |
| motiondivision/motion          | MIT          | `motion` is already a dependency                                    | Already used, sparingly                 |
| magicuidesign/magicui          | MIT          | Decorative animated effects; copy-in                                | Not used: decoration without a user job |
| ibelick/motion-primitives      | MIT          | Copy-in motion helpers                                              | Not used                                |
| birobirobiro/awesome-shadcn-ui | MIT          | A curated list, not code                                            | Reference only                          |

No new UI dependency or copied component was added, so `THIRD_PARTY_NOTICES.md` is unchanged. Agent design skills were
inspected before any install (`skills-and-tools.md`). Automated accessibility passing (axe) is a floor and says nothing
about whether the result looks premium; the before and after screenshots in `screens/` are the evidence for that
judgement and it is the owner's to make.
