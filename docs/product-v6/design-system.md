# LadderLoop design system v6: paper and ink (D-081)

Comic, minimal, premium. It replaces the v5 "morning post" look and keeps its layout and behaviour. The full reference is `apps/web/DESIGN.md`; this is the short version.

## Principles

- Flat paper, ink outlines, hard offset "sticker" shadows. No gradients, glows, blur or emoji.
- One accent: ladder yellow, used as a FILL with ink text on it. Accent-coloured words use `accent-text` (amber, or yellow in dark).
- Comic touches are sparing: speech-bubble coach callouts, a starburst badge, halftone dots only in the hero and large empty-state art, tilted stickers, a hand-drawn underline.
- Document paper stays white in both themes.

## Tokens

| Token              | Light     | Dark         |
| ------------------ | --------- | ------------ |
| page `bg`          | `#fbf8f1` | `#14110d`    |
| `surface`          | `#ffffff` | `#1d1913`    |
| `sunken` (wells)   | `#f1ece0` | `#0f0d0a`    |
| `ink`              | `#14110d` | `#f6f0e2`    |
| `outline`          | `#14110d` | cream at 85% |
| `sticker` (shadow) | `#14110d` | cream at 30% |
| `accent`           | `#ffcf3f` | `#ffd45a`    |
| `on-accent`        | `#14110d` | `#14110d`    |
| `accent-text`      | `#7a4f00` | `#ffd45a`    |

Comic palette for art only: yellow, blue, coral, red, white, ink (`--c-*`). Confetti uses yellow, ink, white, one red and one blue.

## Shape, depth, motion

- Radii: controls 10 to 12, cards 16, dialogs 20 to 24. Outlines 1.5 to 2px.
- Raised things (`sticker`, `card-link`): 3px hard shadow; hover moves -1px -1px with a 4px shadow; press moves 2px with a 1px shadow. Flat list rows and tables have none.
- Dark theme uses a cream shadow at about 30% so a hard shadow is still visible. This is a deliberate exception to "dark has no light shadow".
- Motion is springy and short (140 to 220ms). Idle animations run a few cycles and stop. Everything is off under reduced motion.

## Type

Bricolage Grotesque 700 for titles, Figtree for interface text, Geist Mono for figures.

## Art

Watercolour doodles and desk scenes are retired. `components/art/drawings.tsx` holds 17 inline SVG comic spot drawings; `Doodle` keeps its API. `ComicHero`, `Burst`, `Stamp` (flat pastel sticker avatars) and `CalendarPage` sit beside it. Brand: the ladder bent into a loop (`public/icon`, `public/logo`, `BRAND_MARK_PATH`).

## Rules for new work

- Use tokens, never raw colours. Text on `accent` is `on-accent`.
- A card that opens something is a `card-link`; a plain group is a `card`; never a card inside a card.
- Illustrations are decorative, never carry text, and use the `--c-*` palette.
