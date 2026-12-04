---
version: 9.0.0
name: LadderLoop · Paper and ink
description: Comic, minimal and premium. Flat paper, ink outlines, hard offset sticker shadows and one ladder-yellow accent used as a fill with ink text on it. Bricolage Grotesque 700 titles, Figtree UI text, flat comic spot illustrations drawn as inline SVG, speech-bubble callouts for the coach and sparing starburst badges. Light and dark themes keep document paper white.
colors:
  light:
    bg: "#FBF8F1"
    surface: "#FFFFFF"
    raised: "#FFFFFF"
    sunken: "#F1ECE0"
    line: "#E6DFCF"
    line-2: "#CFC6B3"
    outline: "#14110D"
    sticker: "#14110D"
    control-border: "#14110D"
    ink: "#14110D"
    ink-2: "#4A443A"
    ink-3: "#6A6356"
    accent: "#FFCF3F"
    accent-hover: "#F7C22B"
    on-accent: "#14110D"
    accent-soft: "#FFF0B8"
    accent-text: "#7A4F00"
    danger: "#C8302D"
    danger-fill: "#C8302D"
    danger-soft: "#FDE4E1"
    danger-text: "#A3201F"
    warn: "#E8890C"
    warn-mark: "#B86A00"
    warn-soft: "#FFE9CF"
    warn-text: "#7D4300"
    warn-ink: "#2A1600"
    info-soft: "#E0EBFD"
    info-text: "#1D4FB5"
    sample-soft: "#EEE5F8"
    sample-text: "#6A3F8F"
  dark:
    bg: "#14110D"
    surface: "#1D1913"
    raised: "#25201A"
    sunken: "#0F0D0A"
    line: "#2E2820"
    line-2: "#4A4236"
    outline: "rgb(246 240 226 / 0.85)"
    sticker: "rgb(246 240 226 / 0.30)"
    control-border: "rgb(246 240 226 / 0.85)"
    ink: "#F6F0E2"
    ink-2: "#CFC6B4"
    ink-3: "#A69D8C"
    accent: "#FFD45A"
    accent-hover: "#FFE08A"
    on-accent: "#14110D"
    accent-soft: "#3A2F0C"
    accent-text: "#FFD45A"
    danger: "#F2766F"
    danger-fill: "#CF3A35"
    danger-soft: "#431B1A"
    danger-text: "#F9A9A3"
    warn: "#F0A232"
    warn-mark: "#F0A232"
    warn-soft: "#3D2A0E"
    warn-text: "#F5C987"
    warn-ink: "#2A1600"
    info-soft: "#16294D"
    info-text: "#A4C3FA"
    sample-soft: "#33243F"
    sample-text: "#D3B5EC"
  paper: "#FFFFFF"
  stages:
    light:
      saved: "#8D8576"
      applied: "#3F6FD0"
      screening: "#1D8A82"
      interview: "#D68410"
      offer: "#2F8F52"
      closed: "#C25A4E"
    dark:
      saved: "#A99F90"
      applied: "#7AA2F0"
      screening: "#4BBCB3"
      interview: "#EEAA4A"
      offer: "#66BB7F"
      closed: "#E48D82"
  comic:
    light: { yellow: "#FFCF3F", blue: "#5B8DEF", coral: "#FF6B5A", red: "#E5483F", white: "#FFFFFF", ink: "#14110D" }
    dark: { yellow: "#FFD45A", blue: "#7AA2F0", coral: "#FF8070", red: "#F2766F", white: "#F6F0E2", ink: "#14110D" }
  sticker-fills: ["#FFE27A", "#FFC4B8", "#BCD4FF", "#BDECCB", "#E4CFF8", "#FFD9A6", "#B5ECEC", "#F8C8DF"]
typography:
  display:
    { fontFamily: Bricolage Grotesque, fontSize: 48px, lineHeight: 52px, fontWeight: 700, letterSpacing: -0.03em }
  big-number:
    { fontFamily: Bricolage Grotesque, fontSize: 34px, lineHeight: 38px, fontWeight: 700, letterSpacing: -0.03em }
  root-title:
    { fontFamily: Bricolage Grotesque, fontSize: 36px, lineHeight: 42px, fontWeight: 700, letterSpacing: -0.025em }
  page-title:
    { fontFamily: Bricolage Grotesque, fontSize: 30px, lineHeight: 36px, fontWeight: 700, letterSpacing: -0.02em }
  section-title:
    { fontFamily: Bricolage Grotesque, fontSize: 18px, lineHeight: 24px, fontWeight: 700, letterSpacing: -0.012em }
  heading:
    { fontFamily: Bricolage Grotesque, fontSize: 20px, lineHeight: 26px, fontWeight: 700, letterSpacing: -0.012em }
  section-heading:
    { fontFamily: Bricolage Grotesque, fontSize: 18px, lineHeight: 24px, fontWeight: 700, letterSpacing: -0.012em }
  label: { fontFamily: Figtree, fontSize: 15px, lineHeight: 22px, fontWeight: 600 }
  row-title: { fontFamily: Figtree, fontSize: 15px, lineHeight: 22px, fontWeight: 500 }
  body: { fontFamily: Figtree, fontSize: 15px, lineHeight: 24px, fontWeight: 400 }
  ui: { fontFamily: Figtree, fontSize: 14px, lineHeight: 20px, fontWeight: 400 }
  small: { fontFamily: Figtree, fontSize: 13px, lineHeight: 18px, fontWeight: 400 }
  field-label: { fontFamily: Figtree, fontSize: 13px, lineHeight: 18px, fontWeight: 500 }
  caption: { fontFamily: Figtree, fontSize: 12px, lineHeight: 16px, fontWeight: 500 }
  eyebrow: { fontFamily: Figtree, fontSize: 12px, lineHeight: 16px, fontWeight: 600 }
  mono: { fontFamily: Geist Mono, fontSize: 12px, lineHeight: 16px, fontWeight: 500 }
rounded:
  xs: 6px
  sm: 10px
  md: 12px
  lg: 14px
  xl: 16px
  2xl: 20px
  3xl: 24px
  4xl: 28px
  paper: 2px
  full: 999px
spacing: [4, 8, 12, 16, 20, 24, 32, 40, 48, 64]
layout:
  app-sidebar: 256px
  content-max: 1160px
  row: 56px
  editor-bar: 56px
  editor-panel: 400px
  sheet: 440px
  sheet-detail: 480px
  dialog: 480px
  assistant: 400px
motion:
  quick: 140ms
  standard: 220ms
  emphasized: 420ms
  easing: cubic-bezier(0.22, 1, 0.36, 1)
  spring-easing: cubic-bezier(0.34, 1.56, 0.64, 1)
  exit: 70% of the entering duration
  movement-easing: cubic-bezier(0.77, 0, 0.175, 1)
  stagger: 45ms between children, first eight
marketing:
  typography:
    display: { fontFamily: Bricolage Grotesque, fontWeight: 300 }
    write-title:
      { fontFamily: Bricolage Grotesque, fontSize: "clamp(48px, 4.5vw, 80px)", lineHeight: 0.95, fontWeight: 300 }
    body: { fontFamily: Bricolage Grotesque, fontWeight: 400 }
    accent: { fontFamily: Bricolage Grotesque, fontStyle: italic, color: accent-text }
    label: { fontFamily: Figtree, fontSize: 13px, fontWeight: 500 }
    receipt: { fontFamily: IBM Plex Mono, fontWeight: 500 }
  colors:
    graphite: { light: "oklch(0.38 0.01 95 / .3)", dark: "oklch(0.9 0.01 95 / .18)" }
    night-accent: "oklch(0.8 0.13 150)"
    star: "oklch(0.72 0.14 80)"
    receipt: "#FDFCF8"
    bulb-glass: "oklch(0.95 0.11 92)"
    bulb-filament: "oklch(0.7 0.16 60)"
    dark-paper: "oklch(0.93 0.008 90)"
  shadow:
    paper:
      light: "0 1px 2px oklch(0.2 0.01 95 / 0.12), 0 40px 80px -30px oklch(0.2 0.01 95 / 0.5), 0 0 0 1px oklch(0.2 0.01 95 / 0.04)"
      dark: "0 1px 2px oklch(0 0 0 / 0.45), 0 30px 60px -28px oklch(0 0 0 / 0.65)"
  motion:
    pull-easing: cubic-bezier(0.3, 1.7, 0.5, 1)
---

## Overview

This product uses “Paper and ink” (D-081): a comic, minimal and premium look. Surfaces are flat paper, every raised thing has an ink outline and a hard offset “sticker” shadow with no blur, and one accent, ladder yellow, is a fill with ink text on it. It replaces “Morning post” (D-075), the watercolour desk look, and keeps its layout, structure and behaviour. The character is confident and friendly, never a dashboard that judges you.

`docs/product-v6/design-system.md` is the short version of this reference. This file covers the app, its AI features and the homepage in full. The homepage uses the same tokens, radius scale and controls (see Marketing site). Implementation details live in the source files named below.

The signature is the ladder bent into a loop: a rounded racetrack in ink outline with yellow fill and three ink rungs, with an offset shadow (`apps/web/public/favicon.svg`, `icon/`, `logo/`); `BRAND_MARK_PATH` in `packages/utils/src/brand.ts` is the one-colour version (a ring with three rungs cut through it) for credits and export watermarks. Employers wear a `Stamp`, a flat pastel sticker avatar.

Ten principles guide decisions:

1. **One obvious next step.** One `accent` button per view. Root pages lead with a hero card when one thing matters most.
2. **Friendly titles carry hierarchy.** Bricolage Grotesque titles at 700 order the page, so sections need no extra boxes and no eyebrow labels.
3. **Rows inside, cards around.** Content is rows split by hairlines: a title, one quiet line, one thing at the end. A page may group rows in a soft `card`; never put a card inside a card.
4. **Quiet chrome, rich moments.** Art and colour go into one or two places per screen (a spot illustration, a sticker avatar, a tinted stage), not every border.
5. **Room to breathe.** 40px page margins, 56px rows, 32px above each section title.
6. **The page is the interface.** The document stays visible and full size while you edit; panels take turns beside it and never cover it.
7. **Nothing is lost.** Edits save as you type. Reversible actions happen at once with Undo; only permanent deletes ask.
8. **Words over colour.** A stage is a dot plus its name; a status is a badge with a word.
9. **AI proposes, you decide.** AI edits arrive as numbered proposals. A screen without AI shows what works without it and one “Set up AI” action.
10. **Reachable by everyone.** Every control works by keyboard, shows its focus, and every drag has a menu alternative. Motion respects reduced motion.

Resume templates retain their Pokémon names, fonts, and palettes. App typography and control styling do not dictate template appearance.

## Content

- Sentence case everywhere. No all caps, no emoji, no exclamation marks.
- Plain and specific: say what happened, then what to do next (“Couldn't export the PDF. Your changes are saved. Try again.”).
- Second person. The product never says “we”; only the assistant and coach say “I” in their own replies.
- Fixed vocabulary: Save a job · Move to Trash (reversible) · Delete permanently · Open · Write, Design, Check, Share · Set up AI. `GLOSSARY.md` wins where it disagrees.

## Tokens

`packages/ui/src/styles/globals.css` defines light tokens on `:root` and dark overrides on `.dark`, as hex values; the front matter copies them. Tailwind exposes semantic utilities such as `bg-bg`, `bg-surface`, `border-line`, `text-ink`, and `bg-accent`.

- **Surfaces:** warm paper neutrals. `bg` for the app desk; `surface` for panels and cards; `raised` for menus, dialogs, and inputs; `sunken` for wells, tracks, and the page canvas. The dark theme is warm charcoal, never blue-grey.
- **Borders:** `line` for dividers and every element's default border; `line-2` for decorative rules and quiet outlines (secondary buttons, outline badges, chips, hovered `card-link` edges); `control-border` for the edges people must find: inputs, checkboxes, radios, code boxes, the chat composer, and the off switch and slider tracks. `control-border` holds 3:1 on every surface in both themes; `line-2` does not, so it is never a control's only edge.
- **Text:** `ink` for primary text, `ink-2` for secondary text, and `ink-3` for metadata and placeholders. Use no lighter text token, and check contrast on tinted backgrounds.
- **Signals:** `danger` for errors and irreversible actions; `danger-fill` fills the permanent-delete button; `warn-mark` is for warning marks that must hold 3:1 on `bg`; `warn` for issues to review; `warn-ink` for text on a solid `warn` fill, such as issue-marker numbers; `info-soft` and `info-text` for neutral guidance; `sample-soft` and `sample-text` (violet) mark synthetic review content such as “Sample listing”, so it is never read as status or warning. Success uses `accent-soft` and `accent-text`.
- **Overlays:** `hover` and `press` are translucent interaction states; `scrim` and `scrim-sheet` dim the background behind layers.
- **Paper:** `--paper` remains white in both themes. Switching the app theme must not invert documents.
- **One accent, ladder yellow:** `accent` is a FILL (the one primary button of a view, the selected nav chip, checked controls, the focus ring and highlights) and text on it is always `on-accent` (ink). Never use it as a page wash and never as text colour on paper: use `accent-text` (amber in light, yellow in dark) for accent-coloured words. Selected backgrounds use `accent-soft`. On `accent-soft`, move `ink-3` up to `ink-2`.
- **Stages:** `stage-saved`, `stage-applied`, `stage-screening`, `stage-interview`, `stage-offer`, and `stage-closed` identify application stages, with their own dark values. They appear as a dot (or the stepper's bar) beside the stage name, and may tint a surface: `color-mix(in oklab, <stage> 7–10%, var(--raised))` (or `var(--sunken)`).
- **Comic palette:** `--c-yellow`, `--c-blue`, `--c-coral`, `--c-red`, `--c-white`, `--c-ink` (and `--c-shadow`) are for illustrations, burst badges and celebrations only (confetti is yellow, ink, white, one red and one blue), never for interface chrome. `--outline` is the ink outline colour (cream at 85% in dark).
- **Depth:** hard offset sticker shadows, never blur or glow. In dark the shadow is cream at 30% so it stays visible. See Space, shape, and elevation.

Use semantic tokens in app code. Legacy names such as `background`, `foreground`, `primary`, `muted`, and `sidebar-*` are no longer defined.

## Typography

The front matter records the app type scale. Each style is one utility in `globals.css`: `t-display`, `t-big-number`, `t-root-title`, `t-page-title`, `t-section-title`, `t-heading`, `t-section-heading`, `t-label`, `t-row-title`, `t-body`, `t-ui`, `t-small`, `t-caption`, `t-eyebrow`, `t-mono`.

- **Bricolage Grotesque (`font-display`)** carries the hierarchy at 600, set a little tight: `root-title` (36) on the top-level pages, `page-title` (30) on a page reached from a list, `section-title` (18) for sections and dialog and sheet titles, `heading` (20) in the hero and empty states, `section-heading` (18) inside panels, `big-number` (34) and `display` (48) for statistics and scene headlines. It also sets onboarding questions. Every `h1` uses it by default.
- **Figtree (`font-ui`, also `font-sans`):** everything functional. `ui` (14/20) by default, `body` (15/24) for reading, `row-title` and `label` (15) in rows and bars, `small` (13) for second lines, `caption` (12) for badges.
- **Geist Mono:** figures in tables, shortcuts, URLs, slugs, filenames and counts. Use `font-mono`.
- Telugu falls through to Noto Sans Telugu in all three families; it is fetched only when it appears.
- No all-caps labels or title caps. No eyebrow labels on pages: `eyebrow` survives only as a group label inside menus and the command palette.
- Field labels are 13px, medium weight, in `ink-2`, with a 6px gap above the 40px control.
- Rendered rich text (assistant and coach replies, the rich-text editor) uses shadcn Typeset: `packages/ui/src/styles/typeset.css`, an owned copy reading the app tokens. Wrap content in `typeset` plus a preset: `typeset-chat` or `typeset-field`. It styles only the elements those surfaces render (no images, `kbd`, `details`, definition lists or math). Opt a component out with `not-typeset`. Always add a preset: both set headings in Figtree, while the bare class would set them in Bricolage Grotesque, which is too loud inside a reply or a field. In both presets each block keeps the direction of its first letter.
- Touch inputs use at least 16px text to prevent iOS zoom.
- Fonts are self-hosted through `@fontsource-variable/figtree`, `@fontsource-variable/bricolage-grotesque` and `@fontsource-variable/geist-mono` (plus `@fontsource-variable/noto-sans-telugu`). Instrument Serif was removed. A metric-matched Arial fallback (`Figtree Fallback`) keeps text from jumping while Figtree loads.

## Iconography

App icons use **Phosphor** (regular weight) through `Icon` from `@reactive-resume/ui/components/icon`. `Icon` takes the glyph's Phosphor name (`x`, `gear-six`, `magnifying-glass`), the same names the [Phosphor catalog](https://phosphoricons.com) and resume icons use. To use another glyph, add it to the `icons` map in that file.

Use 20px icons on desktop and 24px on touch interfaces. Regular weight is the default; the filled weight, in `accent`, appears only on the selected navigation item. `sparkle` marks AI and nothing else. Marketing illustrations may use filled icons, such as the GitHub star.

Pair icons with text. Back, close, more, undo/redo, history, assistant, and zoom controls may use `IconButton`, which requires an accessible label and supplies a tooltip with an optional shortcut. `Icon` is decorative (`aria-hidden`) and sized by its font size, so containers can resize it with `text-*`. Directional arrows, chevrons, undo, and redo mirror in RTL layouts.

Icons inside resumes use Phosphor names stored in resume data, drawn by the Phosphor web font; they remain separate from app icons.

## Space, shape, and elevation

- **Spacing:** the 4px scale in the front matter. 40px page margins (32px at 640–1023, 16px below 640), 32px above a section title, 48px between a page's main column and its aside.
- **Radius:** `rounded-xs` 6 badges, checkboxes and keys · `rounded-sm` 10 chips, small buttons, menu items · `rounded-md` 12 buttons, inputs, sidebar items · `rounded-lg` 14 menus, toasts, board cards · `rounded-xl` 16 cards · `rounded-2xl` 20 and `rounded-3xl` 24 dialogs, sheets, the palette and scenes. Paper and thumbnails stay square (`rounded-paper`).
- **Cards:** `card` is a resting card: a 1.5px `outline` border, `rounded-xl`, `surface`, no shadow. Pages group rows with it, never a card inside a card. A card that opens something adds `card-link`: a 3px hard shadow; hover moves it up and left by 1px with a 4px shadow, press moves it down and right by 2px with a 1px shadow, all in 140 to 220ms with the spring easing. Flat list rows and tables carry no shadow and only hairline (`line`) dividers. `sticker` is the same behaviour for any pressable thing (primary buttons, the selected nav chip uses a fixed 2px shadow).
- **Elevation:** hard offsets, never blur or glow. `--sticker` is ink in light and cream at 30% in dark (visible on dark, still a hard shadow). `shadow-e1` 2px for small stickers, `shadow-e2` 3px for menus, popovers and the hero, `shadow-e3` 5px for dialogs, sheets; `shadow-card` is none; `shadow-page` is an ink outline plus a 4px shadow for editor paper.
- **Controls:** button heights are 28px (`sm`), 36px (`default`), and 44px (`lg`). Icon buttons 36px (28px small). Inputs 40px, segmented 36px, tab strip 40px, menu item 36px, sidebar item 40px, list row at least 56px (`--row`), builder bar 56px. Inputs and default buttons grow to 44px on touch devices (a button that sets its own height keeps it; a control beside an input matches it); `touch-target` expands smaller controls' hit areas to at least 44×44px and needs a positioned host (`relative`), or its overlay covers the nearest positioned ancestor and steals taps. Keyboard-shortcut help entries hide on touch screens.
- **Layout variables:** `--app-sidebar: 256px`, `--content-max: 1160px`, `--row: 56px`, `--editor-bar: 56px`, `--editor-panel: 400px`, `--sheet: 440px`, `--sheet-detail: 480px`, `--dialog: 480px`, and `--assistant: 400px`.

## Layout

- **Dashboard:** the sidebar (256) plus a page with 40px margins. Reading content stops at `--content-max` (1160); tables and boards may run wider. The sidebar holds Search (⌘K), Discover, Applications, Documents, Today, Career, then Trash, Shortcuts (?) and the account row, which opens Settings. Each page owns its one primary action; there is no global New button. The current place sits on a yellow sticker chip (`accent` fill, 1.5px ink outline, 2px shadow, ink text) that slides between rows (see Motion).
- **Builder:** the bar (56) on top, one panel (400) at the side, the canvas on `sunken` with the paper centred. One panel at a time: choosing a section replaces the outline, an entry replaces the section; the assistant and version history take the panel's place, so the page never shrinks.
- **Design settings** live in seven named categories: Template, Layout, Entries, Typography, Colour, Page and Custom CSS. There is no “Advanced” bucket. Fonts are one searchable combobox, flat and A to Z.
- **Section rail:** 200px navigation inside a page (Settings, an application's workspace). The bare `SectionRail` marks the current section with a neutral selection (`hover` ground, `ink` at 600), never the accent fill. Settings adds the sidebar's sliding yellow sticker chip.
- **Section nav:** `SectionNav` holds the pages that sit side by side under one place (Discover, Applications, Career): a `sunken` pill track with a sliding paper chip behind the current page. It scrolls sideways on a narrow phone and never wraps.
- **Sheets** float 8px inside the window from the inline end; dialogs centre over `scrim` at 480px (560px with two fields to a row).
- **Widths:** four ranges, one rule each.

|                  | Under 640                                                                                                      | 640 to 1023                                                                                  | 1024 to 1279                                  | 1280 and up                                                 |
| ---------------- | -------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- | --------------------------------------------- | ----------------------------------------------------------- |
| Navigation       | Tab bar, 64 tall: Discover, Applications, Documents, Today, Career. Search and the account in each page header | Rail, 64 wide: the same places as icons with tooltips, then Trash, Shortcuts and the account | Sidebar, 256                                  | Sidebar, 256                                                |
| Page             | 16 margins, one column                                                                                         | 32 margins, one column                                                                       | 40 margins; the aside follows the main column | 40 margins, 1160 reading width, main column and a 360 aside |
| Lists and tables | Rows of 64; a table becomes rows                                                                               | The table keeps its three main columns                                                       | The whole table                               | The whole table                                             |
| Documents        | Rows with a thumbnail                                                                                          | Grid, three to a row                                                                         | Grid, three to a row                          | Grid, four to a row                                         |
| Builder          | The bar, then one view at a time; modes in a bottom bar                                                        | A 380 panel beside the page                                                                  | The 400 panel; Assistant is an icon           | The 400 panel; every label shows                            |
| Dialogs          | Bottom sheet, full width                                                                                       | Centred, 480 or 560                                                                          | The same                                      | The same                                                    |
| Side sheets      | Bottom sheet                                                                                                   | From the inline end, 440 (Details 480)                                                       | The same                                      | The same                                                    |
| Command palette  | Full screen                                                                                                    | 600 wide, centred                                                                            | The same                                      | The same                                                    |

## States and confirmation

- **Empty** places say what they are for and offer one action; inside a list, one quiet line.
- **Loading** placeholders keep their final size and stay still.
- **Reversible** changes happen at once and offer Undo in a toast.
- **Permanent** deletes ask in an `AlertDialog` that names what is destroyed and what the other button keeps. The button that deletes is a plain `danger-fill` button.
- **One Trash** holds documents and applications under one rule: each stays 30 days, then is deleted permanently.
- **Errors** say what failed and what was kept, next to where it happened.
- **AI missing:** one “Set up AI” line as the first row under the title of the page, panel or tab. It says what needs AI and what works without it, and ends in one secondary “Set up AI” button that opens one dialog. AI-only buttons are left out, not greyed.

## Motion

The interface is friendly and a little lively: things arrive, land and slide. It stays brief, and every motion is decoration or orientation; nothing waits for it.

| Token                 | Variable | Duration | Use                                                                 |
| --------------------- | -------- | -------- | ------------------------------------------------------------------- |
| `duration-quick`      | `--d1`   | 140ms    | Hover, press, toggles, checkboxes, and focus                        |
| `duration-standard`   | `--d2`   | 220ms    | Menus, popovers, expansion, content swaps, dialogs and page changes |
| `duration-emphasized` | `--d3`   | 420ms    | Sheets, toasts, the assistant column, entrances and scenes          |

- Entering and changing state use `ease-enter` (`--ease`, `cubic-bezier(0.22, 1, 0.36, 1)`). Bare `transition-*` utilities default to `duration-quick` on that curve. Exits take 70% of the entry duration.
- Small things that land (a stamp, a check, a badge, an empty-state drawing) use `--ease-spring` (`cubic-bezier(0.34, 1.56, 0.64, 1)`), through `art-land`: they drop in a little large and tilted and settle in 520ms.
- Sliding indicators, reordering, and settling use `ease-in-out-strong` (`cubic-bezier(0.77, 0, 0.175, 1)`). Swipe-dismissed bottom sheets use `ease-drawer`.
- **Sliding nav chip:** the current item in the sidebar, the Settings rail and `SectionNav` sits on a yellow sticker chip, an `m.span` from `motion/react` with a shared `layoutId`, that springs to the new place (bounce 0.18, about 0.4s). The mobile tab indicator springs the same way.
- **Entrances:** a dashboard page's reading column (`PageBody`, or any `data-enter` element) rises 10px from 35% opacity over `--d3`, once, when it mounts. Lists and grids marked `data-stagger` bring their first eight children in one after another, 45ms apart, fading and rising 8px.
- **Cards:** `card-link` lifts 2px with `shadow-e2` on hover and settles on press.
- **Art idles:** `art-bob` (3.2s, three times), `art-drift` and `art-drift-slow` (9s and 12s, once out and back), `art-glow` (6s, twice), `art-draw` (a stroke drawing in once) and the steam over Today's mug (three wisps). They are for illustrations only and settle within about 13 seconds, so a page goes still. No endless motion except live status such as spinners.
- **Confetti:** `celebrate()` (`apps/web/src/libs/celebrate.ts`) fires a short burst of paper confetti in art-palette colours when an application moves to an offer or closes as an accepted offer, and when an offer is recorded. Nowhere else. It never takes the pointer, is hidden from assistive tech and is skipped under reduced motion.
- Never animate width, height, top or left; the pipeline bars are the one exception. Loading placeholders stay still; document reflow is never animated. Keyboard mode switches are instant.
- Reduced motion (one global rule in `globals.css`) stops every animation and transition, including stagger, entrances, art idles and confetti. Known layer/content state changes retain a short `--d1` opacity fade; page snapshot transitions and explicit instant controls stay instant, and status spinners continue turning. Native custom fades follow the same policy; native system sheets keep their platform accessibility behavior.
- A pathname change fades through (`apps/web/src/index.css`): the old page fades out over 70% of `--d2`, then the new one fades up 6px over `--d2`, so the two never show at once. On phones, Settings sections push in from the end and Back returns from the start. The builder's own pending shell (its bar, panel placeholders and a blank page at the canvas's size) stands in while a resume loads; the logo loader covers only the app's first load.
- Dragging auto-scrolls a list only from its outer 8%, gently (`DRAG_AUTO_SCROLL`).
- `apps/web/src/libs/motion.ts` mirrors CSS timings. `MotionConfig reducedMotion="user"` removes transform/layout animations while preserving opacity. CSS keeps unknown effects instant and allows opacity alone on known layer/content transitions.

The homepage has separate motion rules below.

## Components

Generic primitives live in `packages/ui/src/components`, using Base UI and cmdk for the command palette. Shared layout parts (Page, RootHeader, PageHeader, ListRow, SectionHeading, SectionNav, HeroCard, StageDot, StageStepper, SectionRail, Crumb, FilterBar, DataTable, SelectionBar, SetUpAiLine, DocumentThumb, CategoryStrip) live in `apps/web/src/components/calm` (the folder keeps its old name). Illustrations (`Doodle`, `DeskScene`, `Stamp`, `CalendarPage`) live in `apps/web/src/components/art`. Feature-specific UI belongs in its owning `apps/web` feature. The development-only `/kit` route lays every one of them out in both themes.

- **Rows:** `ListRow` is the unit of every list: at least 56px, a `line` hairline below, a title, one quiet line, one thing at the end. Row actions that appear on hover also appear on focus and in the row's menu.
- **Section headings:** `SectionHeading` is an 18px Bricolage Grotesque `h2` (`t-section-title`) with 32px above it and at most one text action.
- **Root headers:** `RootHeader` sets the 36px `root-title` of a root page. Its `art` prop takes one doodle sticker (`<Doodle width={56–64} />`) beside the title, from 640px up; it is decorative.
- **Hero:** `HeroCard` holds the single most important next step on a page, with the view's one accent button: a `raised` card at `rounded-2xl` with an ink outline and `shadow-e2` and a 20px `heading`. On Today, `ComicHero` (`components/art/comic-hero.tsx`) sets the big page title, one speech-bubble coach line and a loop and rocket drawing over a few halftone dots; the drawing settles after a few bobs.

- **Buttons:** `primary`, `secondary`, `ghost`, `danger`, and `link`. `loading` adds a spinner, sets `aria-busy`, and blocks activation. Use a progress label such as “Preparing…”. A button rendered as a link (`nativeButton={false}` with an `<a href>` or router `Link`) keeps `role="link"`, so screen readers list it with links.
- **Loading:** `Spinner` is a 14px `circle-notch` turning once a second in the text color. Pair it with words that say what is happening; mark it `decorative` when the control already says it is busy.
- **Inputs:** `raised` background and a 1.5px ink (`control-border`) edge; focus adds a flat 3px yellow ring with no blur. Invalid fields use danger styling. Show errors after blur or submission, with a
- **Switches:** prefer `SwitchRow` so the label is part of the target. The off track is `control-border`, the on track `accent`. Checkboxes are 18px with a 6px radius and a 1.5px `control-border` edge; radios are 18px with an 8px accent dot.
- **Codes:** `OTPField` boxes are 36px, 44px on phones; pass a translated `digitLabel` (“Digit 2 of 6”) so each box has a name.
- **Shortcuts:** write shortcuts with Mac glyphs (“⌘K”, “⇧⌘Z”). `Kbd` always reads left to right; `formatShortcut` shows them as “Ctrl+K” and “Ctrl+Shift+Z” off Apple devices (`IconButton` tooltips already do), and `ariaShortcut` gives the matching `aria-keyshortcuts` value.
- **Segments and tabs:** use `SegmentedControl` for 2–4 options in a radio group. Use `Tabs` to switch panels; set `TabsList variant="line"` for underline tabs.
- **Menus:** 12px radius and 36px items with 8px corners; past six items, groups get small labels. Size popups for their content and trigger; put destructive items last, after a separator.
- **Layers:** menus and popovers provide lightweight choices; sheets hold tasks beside the document and use the bottom variant on mobile; dialogs hold decisions. Use `AlertDialog` for destructive confirmation and name what cancel keeps. Dialog and sheet close buttons need a translated `closeLabel` whenever they show. `right` and `left` sheets open from the inline end and start, so they swap sides in RTL.
- **Creating things:** a short create form (up to about six fields, such as New document or Save a job) is a dialog. New document uses a bottom sheet on phones, matching the native creation form; its presentation stays fixed while open so a resize cannot discard work. A long form, or one that needs the page behind it, is a sheet (New schedule, Add offer on Offers). A form tied to one item already on screen opens in place beside it (Add fact, Add offer in a job's Offer stage).
- **Toasts:** one visible at a time, bottom center, with `bg-ink` and `text-bg`. The default timeout is six seconds; `timeout: 0` keeps a toast visible. Undo is an optional underlined action. Pressing an action closes its toast after the action's handler runs, and a second press while it leaves does nothing. A toast with an action burns a 2px fuse along its bottom edge for the time it has left; the fuse pauses while the toast is hovered or focused and is hidden under reduced motion. Pass translated `closeLabel` and `regionLabel` to `Toaster`; a view with floating bottom controls lifts toasts above them with `--toast-bottom`.
- **Chats:** the assistant and career coach transcripts use `MessageScroller` (shadcn, behaviour from `@shadcn/react`): it follows a streaming reply only while the reader is at the latest message, settles each question near the top, reopens a saved thread on its last question, and shows a “Latest” button after scrolling away. Agent steps are `Trace` lines: spinner and shimmer while running, check when done, danger when failed, dimmed dash when unfinished. Mobile mirrors both.
- **Alerts:** `info`, `success`, `warn`, and `error`; only the error variant adds `role="alert"` by default.
- **Empty states:** use `EmptyState`: a `surface` card with an ink outline at `rounded-3xl` holding a spot illustration (`Doodle`), a 20px Bricolage Grotesque headline (`t-heading`), concise 14px body text (at most two lines) and at most two actions. Large empty-state pictures may sit over halftone dots.
- **Stamps:** company or employer initials are always a `Stamp` (`apps/web/src/components/art/stamp.tsx`), never a grey initials tile: a flat sticker avatar, a rounded square with a 1.5px ink outline, a 2 to 3px offset shadow and a pastel fill chosen by hashing the name from eight accessible pastels (`STICKER_FILLS` in `packages/utils/src/stamp.ts`), with ink lettering in Bricolage Grotesque 700. `tilt` turns it -3 degrees.
- **Calendar page:** `CalendarPage` is a flat comic calendar sticker (a yellow month band, the day large in Bricolage Grotesque, the weekday small, ink outline and offset shadow) for a card whose point is one date, such as the next interview.

## AI features

AI is optional and runs on a provider the person connects. Every AI surface follows “AI proposes, you decide”: say what will be sent and where, show progress, return proposals to review, and keep the person's words when something fails. Shared parts live in `apps/web/src/features/assistant/chat-chrome.tsx` and `apps/web/src/features/career/shared.tsx`.

- **Mark:** `sparkle` is the AI glyph: 20px in `accent-text` beside the Assistant and Coach titles, and 16–18px before the label of a button that starts AI work (the button's spinner replaces it while the work runs). Don't use it for anything that makes no AI request.
- **Disclosure:** no standing disclaimers. Context chips show what goes and the connection menu shows where. `PrivacyLine` (12px `ink-3` with a 15px `lock`) appears only when a send is blocked or waits: a conversation whose connection was switched off, or Knowledge still loading or failed. The `cost` variant is a `warn-soft` callout with a `key` icon for billing reminders, and the connection-changed notice stays. Nothing leaves before the person presses send or approves.
- **Approvals:** a request the model makes on its own, such as a web search query or saving a story to Knowledge, waits in a `raised` card with a `line` border that shows the exact text and explicit verbs: “Search the web”, “Save story”, “Edit first”, “Skip” (`apps/web/src/features/assistant/tool-approvals.tsx`).
- **Composer:** `ChatComposer` is a `raised` box with a `control-border` edge and the input focus treatment. Enter sends, Shift+Enter adds a line, and Escape stops a reply; the send button becomes a filled stop button while a reply streams. Context chips are 26px: included context is `sunken` with an icon and a remove button; context left out stays as a dashed `line-2` outline in `ink-3`, and selecting it includes it again. A 12px `ink-3` line under the box appears only when sending is blocked. The connection menu in the header reads “Name · model” on a 28px `sunken` chip.
- **Starting points:** an empty conversation opens with an 18px Bricolage Grotesque question (`t-section-title`), a 14px `ink-2` line and starter rows: 44px, `raised`, `line` border, a 20px `ink-2` icon, a 14px medium label and a 12px `ink-3` hint (“Suggests cuts, never deletes on its own”).
- **Progress:** agent steps are `Trace` lines. A 10–30 second task shows `Working`: its label moves through the task's steps every 2.2 seconds (“Reading the posting”, “Matching your facts”) and then rests on “Still working”, and the button keeps the width of its longest phrase. Stop stays available while work runs.
- **Questions:** when the assistant needs something the document doesn't say, it asks on an `info-soft` card in `info-text` (`apps/web/src/features/assistant/question-card.tsx`): the question in 14px medium, choices as small secondary buttons and an “Or in your own words…” field. Answered, passed-over and failed questions say so in 13px.
- **Proposed edits:** edits arrive as a numbered list to review (`apps/web/src/features/resume/editor/proposals/proposal-list.tsx`). The header sits on `bg` with the count, Reject all and Accept all; each edit is numbered on a 20px `accent` square; only the changed words are marked, removed words struck through in `ink-2` and added words on `accent-soft`; the reason follows in 12px `ink-2`. Tailoring adds “Posting asks for:”, the sources the model cites (“check they say this”), and a `warn-soft` box, “Nothing checked backs these. Confirm each before accepting:”, for figures and words the resume doesn't contain. An edit that adds a detail carries a `warn-soft` “New detail: check it's true” tag and is accepted on its own. Each edit offers Accept, Edit (rewrite the wording first) and Reject; A and R act on the focused edit, ↑ and ↓ move between edits. A decided edit folds to one line (“Applied” or “Rejected”, with Undo and Show); an edit whose passage has changed says it is out of date and offers “Suggest again”.
- **Improve:** on the line holding the caret, Improve offers presets (Stronger verb, Add a result, Make it shorter) and a free request. The original sits on `sunken` and the suggestion on `accent-soft`, with Replace, Keep mine and Try another.
- **Evidence:** status pills pair color, icon and words: Supported and Added by you on `accent-soft`, Partly supported on `warn-soft`, No evidence yet on `sunken`. A gap is missing evidence, never missing ability; the assistant leaves it open rather than invent experience.
- **Memory:** an offer to remember facts is an `info-soft` row with a `bookmark-simple` icon, the quoted fact (a checklist for several) and Remember / Not now.
- **What an answer used:** under a reply, “Used” chips (24px, `line-2` outline, 12px medium `ink-2`) open a popover listing the exact facts, stories or documents it relied on; web results list as “Sources” links in `accent-text`. A citation is a pointer to check, not proof.
- **Failures and stops:** a failed request is a `danger-soft` card with `role="alert"`: what failed, “Your message is kept.”, Retry (secondary) and, when the provider caused it, Switch model (ghost). A stopped reply says “Stopped. No edits were proposed.” with Continue. A conversation whose connection was switched off shows a `warn-soft` notice to choose the next one; a locked document shows an `info-soft` note that questions still work and edits wait for Unlock.
- **Usage:** a result that came from AI keeps a receipt in 12px `ink-3`: the request attempts, then the connection, provider and model (`apps/web/src/features/ai/usage.tsx`).
- **Voice:** the assistant and coach may say “I” in their own replies and notices; the app around them stays in the second person.

## Accessibility

Target WCAG 2.2 AA:

- Show a 2px accent focus outline with a 2px gap on `:focus-visible`, only while navigating by keyboard: after a tap or click `data-pointer` on `<html>` (`apps/web/src/libs/input-modality.ts`) hides rings on focus the app moves itself, and the first Tab, arrow or Escape brings them back. `focus-visible:` utilities follow the same rule. Inputs use their border and soft ring instead.
- On touch screens a long press on a document card or row selects it, as in the mobile app; selection checkboxes appear only once selecting starts, and the ⋯ menu keeps every action.
- Provide at least 24px pointer targets and 44px touch targets. Every drag operation needs keyboard and menu alternatives. Each `DndContext` takes `dndContextProps()` (`apps/web/src/libs/dnd.ts`): drags are announced in the UI language by the item's visible name and its page or column, never by an id.
- Pair color signals with text; add icons where they clarify status.
- Trap focus in modal sheets and dialogs. Escape closes the top layer; closing returns focus to its trigger.
- Announce save state and routine feedback politely. Reserve assertive announcements for errors that need immediate attention.

## Themes

The shared `theme` cookie stores `light`, `dark`, or `system` (the default). System mode follows `prefers-color-scheme` live. `ThemeProvider` manages the `.dark` class on `<html>`; an inline script in `apps/web/index.html` applies it before first paint. The homepage uses this same preference.

## Internationalization

- Translate user-facing text and accessible labels through Lingui (`t`, `msg`, or `<Trans>`). Catalogs live in `apps/web/locales`.
- UI primitives receive translated labels as props, such as `closeLabel`; they do not depend on Lingui.
- Supported locales come from `packages/utils/src/locale.ts`. The root route updates `<html lang>` and `<html dir>` and passes direction to Base UI's `DirectionProvider`.
- Prefer logical properties and utilities (`ps`, `pe`, `ms`, `me`, `start`, `end`, `inset-s`, `inset-e`).
- Allow 30–50% text expansion; avoid fixed widths for translated labels.
- What people type keeps its own direction: inputs, textareas and Typeset blocks use `unicode-bidi: plaintext`, so German stays left to right in the Arabic interface and Arabic right to left in an English one. Email, URL and phone inputs and `Kbd` always read left to right.

## Marketing site

The public homepage in `apps/web/src/features/homepage` shares app colors, themes, the radius scale and control shapes, but has its own typography, illustrations, and motion. Paper (resume pages, notes, the FAQ answer) keeps `rounded-paper`; mock app UI inside scenes follows the app: `SegmentedControl` unstyled, small buttons at `rounded-sm`, badges at `rounded-xs`, em-based radii where a mock scales with its container. `landing.css` defines its fonts, graphite color, paper shadows, and ambient animations. Other illustration colors in the front matter are scene values, not global app tokens.

### Brand and type

- **Header:** a 30px logomark, the ladder bent into a loop (yellow racetrack, ink outline, three rungs), from `apps/web/public/icon/{light,dark}.svg`. Keep the product name (`APP_NAME`) as visually hidden text inside the home link.
- **Footer:** a 140px logo from `apps/web/public/logo/{light,dark}.svg` above the hero's promise (its two highlighted phrases in `accent-text`), the link columns, then a line of community, MIT license and version copy.
- **Footer band:** the inherited marketing footer is a flat comic band with halftone dots, ladder and rocket drawings, sticker buttons for the page sections and the theme switch (the watercolour desk paintings are retired).
- **Bricolage Grotesque (`font-anybody`, an alias of `font-display`):** hero and closing headlines, selected scene titles, and large numerals, often light (300) and set tight.
- **Bricolage Grotesque (`font-display`):** scene body copy, italic accents in `accent-text`, and the title treatments in the Design scene.
- **Labels (`font-martian`, an alias of `font-ui`):** Figtree 13px, weight 500, sentence case (`labelClass`).
- **Figtree:** buttons and mock app UI. The receipt keeps IBM Plex Mono (`public/fonts`).

### Controls

- Repeat the same primary CTA, “Build your resume,” in the header, hero, and closing section. Buttons have 12px corners (`rounded-lg`), in Figtree 600, at 38px, 54px, and 56px respectively.
- Scene navigation appears from 1240px. Sentence-case labels use `ink` when active and `ink-3` when inactive; a 6px accent dot marks the active scene. The Share night scene uses its own light inks.
- The GitHub link appears from 1024px, with the GitHub mark and, when available, a filled gold star and live compact count. Format counts with the locale's `Intl.NumberFormat`; include the full count in the accessible name. Failed counts leave the GitHub link available without a star or number.
- Community totals need at least two eligible rows. Hide failed totals and values below 100; reserve loading placeholders and announcements for pending queries.
- The homepage theme control is a fixed 30px pull-cord button at the top end corner. Its height is 92px at rest, 112px on hover, and 124px during a pull. It uses a 450ms spring curve, toggles the shared theme after 170ms, and sways every seven seconds until first activated. The bulb glows in dark mode.

### Motion

Pinned scenes contain a sticky `100svh` stage. Scroll progress is `p = clamp(0, −top / max(1, height − viewportHeight), 1)`; `scroll.ts` writes it to `--p` through one animation-frame-throttled scroll listener. CSS derives continuous motion from progress; React receives only coarse scene and step changes.

| Scene   | Below 900px | From 900px |
| ------- | ----------- | ---------- |
| Hero    | 170vh       | 220vh      |
| Write   | 280vh       | 330vh      |
| Design  | 280vh       | 320vh      |
| Check   | 245vh       | 295vh      |
| Tailor  | 260vh       | 300vh      |
| Share   | 240vh       | 300vh      |
| Prepare | 310vh       | 330vh      |

Light mode combines breathing window light (16 seconds), a drifting mullion shadow (90 seconds), and 18 dust motes. Dark mode adds a neutral 620px cursor glow at 6% opacity. These are decorative and must not obscure text.

Scroll performance (Firefox and phones dropped frames here): the mullion shadow's softness is drawn into its gradients, never `filter: blur()`; backdrop blur uses the `blur-ok` variant (fine pointer, non-Gecko only) and falls back to the plain tinted backdrop; components that follow fast-changing scroll steps (Check's score, Prepare's clock and countdown) subscribe to `useLanding` on their own so the scene around them doesn't re-render.

Scene navigation scrolls smoothly within a scene or to the next one, since scrubbing through is the story. A longer jump cuts to the scene, fading through like a page change, instead of fast-forwarding through every scene between; reduced motion always cuts. Pinned scenes skip rendering offscreen (`content-visibility: auto`); the scroll engine renders a scene and decodes its images while it is within about two screens (`data-warm`) and lets it skip again once it is further away.

Reduced motion fixes scenes at their end state and collapses pinned sections to `100svh` at every width (one rule in `landing.css`). Disable scroll scrubbing, parallax, ambient movement, cord sway, and count animations. The Languages word rotation has a pause control and stays still with reduced motion.

### Illustration

- The watercolour doodles and desk paintings are retired (D-081). Illustrations are flat comic spot drawings in inline SVG: `components/art/drawings.tsx` holds 17 drawings on a 100 x 100 grid (ladder, loop, burst, bubble, rocket, trophy, check-badge, curve, eraser, globe, jar, magnifier, note, paperclip, pencil, plane, scissors), each a list of shapes painted twice, an offset shadow layer and a colour layer, with a 3px outline at 96px, flat fills from the comic palette and ink detail lines.
- `Doodle` (`components/art/doodle.tsx`) keeps its API (`name`, `width`, `motion` of `bob` or `land`) and renders one drawing; the inherited marketing pages use the same drawings through their own wipe-aware wrapper in `features/homepage/ui.tsx`.
- Other art: `Burst` (`components/art/burst.tsx`) is the starburst badge for offers and wins; the `bubble` utility draws speech-bubble callouts; `halftone` dots appear only in the hero and large empty-state pictures; `tag-tilt` and `scribble` are the sparing comic touches. Idle animations run a few cycles and stop.
- Illustrations are decorative: hidden from assistive tech, never interactive, and clear of readable text.

### Content and delivery

- Prerender the homepage and public ATS checker per locale at build time through `prerender.tsx` and `apps/web/vite.config.ts`. The app is a client-rendered SPA; `apps/server/src/static/web.ts` serves the generated HTML and adds canonical, Open Graph, `hreflang`, and structured data. Keep headings and body copy in the initial HTML. Prerendered pages start the app's JavaScript only after the first contentful paint (the loader in `vite.config.ts`), so their first screen must not depend on it, and must not fade in on load: the largest paint would wait for the fade.
- Include title and description metadata and `SoftwareApplication` structured data with a zero-price offer.
- **Template previews** come from each template's sample PDF (`apps/web/public/templates/pdf/<id>.pdf`), never at print resolution: `templates/jpg/<id>.jpg` at 600×848 (builder and letter cards, the mobile picker and the README; old mobile builds load this URL, so it stays a JPEG), and `templates/thumb/<id>.webp` at 596×843 with a 300×424 `<id>-small.webp` (homepage and gallery). Regenerate them with the server's sharp:

  ```sh
  id=gengar
  pdftoppm -png -r 300 -singlefile "apps/web/public/templates/pdf/$id.pdf" "/tmp/$id"
  (cd apps/server && node --input-type=module -e '
  import sharp from "sharp";
  const id = process.argv[1], dir = "../web/public/templates";
  const page = (width) => sharp(`/tmp/${id}.png`).resize(width, Math.round((width * 3508) / 2481), { fit: "fill" });
  const webp = { quality: 75, effort: 6, smartSubsample: true };
  await page(600).jpeg({ mozjpeg: true, quality: 75 }).toFile(`${dir}/jpg/${id}.jpg`);
  await page(596).webp(webp).toFile(`${dir}/thumb/${id}.webp`);
  await page(300).webp(webp).toFile(`${dir}/thumb/${id}-small.webp`);
  ' "$id")
  ```

- Use one `h1`, section headings, landmarks, and a skip link. Animated character treatments expose the complete string once to assistive technology. Nothing relies on hover alone.
- Translate copy, accessible labels, and demo resume text through Lingui. Names and addresses may stay literal; the Languages display intentionally preserves native words and language names. Allow text expansion and RTL layouts.

## Do and don't

- **Do** give each view exactly one accent button; a second primary action is secondary or ghost.
- **Do** build lists from flat rows and order pages with Bricolage Grotesque titles at 600.
- **Do** give every full empty state a doodle, show employer initials as a `Stamp`, and mark lists and grids that arrive with `data-stagger`.
- **Do** keep art and colour to one or two places per screen.
- **Do** keep text readable and pair color signals with words.
- **Do** provide empty, loading, error, and success states; keep loading placeholders at their final size.
- **Don't** introduce arbitrary app colors or palette classes such as `amber-600`; use semantic tokens.
- **Don't** use Bricolage Grotesque for small functional app text, set labels in all caps, put a card inside a card, or round paper past 2px. Homepage prose follows its separate type rules.
- **Don't** use emoji, gradient text, glows or hue-to-hue gradients on surfaces, or use the accent or the art palette as a background wash.
- **Don't** run endless motion (art idles settle after a few cycles; live status such as spinners is the exception), animate width, height, top or left (the pipeline bars are the one exception), or fire confetti for anything but an offer.
- **Don't** confirm reversible actions; offer undo.
- **Don't** send anything to an AI provider without naming what goes where, or apply an AI edit the person hasn't accepted.
- **Don't** omit `data-slot` on UI primitives; styles and tests rely on it.
