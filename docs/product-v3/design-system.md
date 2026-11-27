# lol design system (product-v3)

Date 2026-11-27. Replaces `../product-v2/design-system.md` for colour, type, radius, elevation and motion. Source of
truth: `packages/ui/src/styles/globals.css`. This page says how to use it.

## Intent

A calm workspace for a stressful task. Crisp neutrals, one deep evergreen for actions, hairline borders, soft depth,
and type doing the hierarchy. No decorative gradients, glass or scroll effects on work screens.

## Type

| Role          | Family                | Use                                                   |
| ------------- | --------------------- | ----------------------------------------------------- |
| Interface     | Geist (variable)      | Everything by default                                 |
| Display       | Instrument Serif 400  | Page titles and onboarding questions only. Never bold |
| Figures, code | Geist Mono (variable) | Money, dates and counts in dense tables               |
| Telugu        | Noto Sans Telugu      | Falls in per glyph after each family above            |

All are self-hosted under the SIL Open Font Licence; see `../../apps/web/public/third-party-notices.md` and D-050.
Inter was evaluated and not adopted: it covers the same job as Geist, so shipping both would add weight without a new
role.

| Utility           | Use                             |
| ----------------- | ------------------------------- |
| `t-root-title`    | The title of a navigation place |
| `t-page-title`    | The title of a page inside one  |
| `t-section-title` | A section within a page         |
| `t-heading`       | A card or row group             |
| `t-big-number`    | A headline count                |

Body text is 14px with 1.5 line height; meta 13px; the smallest text is 12px and never lighter than `ink-3`.

Resumes and cover letters keep their own template fonts. Interface type never changes a document.

## Colour

| Token                                  | Meaning                                                 |
| -------------------------------------- | ------------------------------------------------------- |
| `bg`, `surface`, `raised`, `sunken`    | Desk, card, menu or input, well                         |
| `line`, `line-2`, `control-border`     | Divider, stronger rule, control edge (3:1)              |
| `ink`, `ink-2`, `ink-3`                | Primary, secondary, meta. `ink-3` is the floor for text |
| `accent`, `accent-soft`, `accent-text` | Primary action, selection, link                         |
| `danger-*`, `warn-*`, `info-*`         | Status, always with words, never colour alone           |
| `sample-*`                             | Made-up review data. Never reused for status            |
| `stage-*`                              | Application stage dot, always beside the stage name     |

Light and dark are both defined. The resume page (`paper`) stays white in both.

## Shape, depth, space

- Radius: 6 badges, 8 chips and small buttons, 10 buttons and inputs, 12 segmented controls and menus, 14 to 16 cards,
  20 dialogs and sheets. Paper is square.
- Elevation: `shadow-card` for resting cards, `e1` for lifted rows, `e2` for menus and popovers, `e3` for dialogs.
- Space: multiples of 4. Between page sections 20 to 32; inside a card 16; between rows of a list, a hairline.
- Width: reading pages stop at `--content-max` (1120px). Boards and tables may run wider.

## Motion

| Token | Value  | Use                       |
| ----- | ------ | ------------------------- |
| `d1`  | 120 ms | Hover, toggles            |
| `d2`  | 200 ms | Menus, expand, indicators |
| `d3`  | 320 ms | Sheets, toasts            |

Motion explains a change of state. Nothing moves on load for effect. `prefers-reduced-motion` turns movement into a
cross-fade or nothing.

## Patterns

| Pattern                | Component or utility                  | Rule                                                   |
| ---------------------- | ------------------------------------- | ------------------------------------------------------ |
| Page frame             | `Page`, `PageBody`, `RootHeader`      | One primary action per page                            |
| Sibling pages          | `SectionNav`                          | Pages under one navigation place; scrolls, never wraps |
| Card                   | `card`, `card-link`                   | `card-link` only when the whole card is one link       |
| List                   | `card` with `divide-y`                | Rows wrap before they truncate anything a person needs |
| Section label          | `SectionHeading`                      | Optional note or one quiet action                      |
| What a screen won't do | `Boundary`                            | Plain sentence on the screen, not a tooltip or toast   |
| Form field             | `Field`                               | Visible label; hint linked with `aria-describedby`     |
| Empty                  | `EmptyState`                          | Say why it is empty and what is not implied by that    |
| Loading                | skeletons (`CareerLoading`)           | Same footprint as the content                          |
| Error                  | `CareerLoadError`                     | Say what failed and offer a retry                      |
| Unavailable            | disabled control plus a sentence      | Name the reason; never show a control that pretends    |
| Destructive            | `useConfirm` with `variant: "danger"` | Say what is kept                                       |

## Checks

- Contrast and structure: axe on each journey, serious and critical only. Axe does not judge whether a screen looks
  or reads well; screenshots are compared by eye (`screens/before`, `screens/after`).
- Phone: no sideways scroll at 390px.
- Keyboard: every control reachable, focus ring visible (keyboard only).
- Dark: spot-checked with `tooling/review/shots-v3.mjs --dark`.

## Not covered

- Resume templates are a separate system and were not changed.
- No screen-reader pass with a real user. No user research on the new look.
