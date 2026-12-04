/**
 * Product identity, in one place. "LadderLoop" is the product name (chosen 2026-12-04, D-076). To change it, edit it here, then
 * update the few static files that cannot import it (`apps/web/index.html`, `apps/web/public/manifest.webmanifest`)
 * and regenerate the images in `apps/web/public` (logo, icon, favicons, PWA icons, social banner).
 *
 * Interface strings take the name as an `{appName}` placeholder (Lingui), so translations never contain it and a rename
 * needs no catalog changes. Upstream format names stay literal where they name a file format users import (for
 * example "Reactive Resume" JSON exports); see UPSTREAM.md.
 */
export const APP_NAME = "LadderLoop";

/** The vendor segment of identifiers that must stay stable across renames (iCalendar PRODID). */
export const APP_ID = "lol";

/**
 * The product mark in one colour: a ladder bent into a loop. A rounded racetrack ring with three rungs cut through its
 * top, on a 256 × 256 grid, drawn with `fill-rule="evenodd"` in the current ink. Used where one colour fits (the web
 * page credit, export watermarks) and legible at 24px. The full-colour mark (yellow fill, ink outline, offset shadow)
 * is `apps/web/public/{logo,icon}`; the favicons and PWA icons are rendered from it.
 */
export const BRAND_MARK_PATH =
	"M104 52H144A76 76 0 0 1 144 204H104A76 76 0 0 1 104 52ZM104 92H144A36 36 0 0 1 144 164H104A36 36 0 0 1 104 92ZM82 62H94V86H82ZM122 60H134V82H122ZM162 62H174V86H162Z";
