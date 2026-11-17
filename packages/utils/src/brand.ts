/**
 * Product identity, in one place. "lol" is a working name: when the final name is chosen, change it here, then
 * update the few static files that cannot import it (`apps/web/index.html`, `apps/web/public/manifest.webmanifest`)
 * and regenerate the placeholder images in `apps/web/public` (logo, icon, favicons, PWA icons, social banner).
 *
 * Interface strings take the name as an `{appName}` placeholder (Lingui), so translations never contain it and a rename
 * needs no catalog changes. Upstream format names stay literal where they name a file format users import (for
 * example "Reactive Resume" JSON exports); see UPSTREAM.md.
 */
export const APP_NAME = "lol";

/** The vendor segment of identifiers that must stay stable across renames (iCalendar PRODID). */
export const APP_ID = "lol";

/**
 * The placeholder product mark: a rounded document with three text lines, on a 256 × 256 grid, drawn with
 * `fill-rule="evenodd"`. It stands in until a designed mark exists; `apps/web/public/{logo,icon}` are drawn from it.
 */
export const BRAND_MARK_PATH =
	"M48 24H208A24 24 0 0 1 232 48V208A24 24 0 0 1 208 232H48A24 24 0 0 1 24 208V48A24 24 0 0 1 48 24ZM72 76V100H184V76ZM72 116V140H184V116ZM72 156V180H144V156Z";
