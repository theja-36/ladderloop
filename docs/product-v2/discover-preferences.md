# Discover preferences: what Follow, Hide and Not relevant actually do

Written 2026-11-19 against the build described in `verification.md`. This describes behaviour that exists and is tested,
not intentions.

## The three choices

| Choice                | Where          | Effect on the signed-in person's own screens                                                                                                                 | Stored as                                                                                        |
| --------------------- | -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------ |
| **Follow {employer}** | Listing detail | That employer's roles are listed first when results are sorted by "Most criteria met". Nothing else changes.                                                 | `employer_preference` row, kind `follow`, owner = the person (keyed by normalised employer name) |
| **Hide {employer}**   | Listing detail | That employer's roles are left out of every list except the person's own Saved, Applied and Set aside views (so nothing the person already kept disappears). | same table, kind `hide`                                                                          |
| **Not relevant**      | Listing detail | The single listing moves to "Set aside". It can be brought back. An optional private reason (for example "Pay") can be given, or skipped.                    | `job_listing_state` row, state `dismissed`, owner = the person, `reason` optional                |

Each can be undone: "Bring back", the "Following" or "Hide" button pressed again, or **Clear** beside the employer in the
filters panel and on Settings → Alerts. Choices survive a reload.

## What Follow does not do

- It does **not** send alerts, emails or notifications.
- It does **not** start any background monitoring of that employer. The background reader runs on its own schedule over
  approved sources only, whether or not anyone follows anyone, and only when a source is configured and permitted.
- It does **not** rank by a score. There are no match scores anywhere in Discover.

Settings → Alerts says this in plain words ("It does not send alerts or check anything on its own") and lists what the
reader is doing, with sample listings labelled as samples. Email digests for saved searches are a separate control: off
by default and unavailable until the address is verified.

## Privacy

- All three are owner-filtered on the server. A person can read and change only their own rows.
- The private reason is never returned to anyone else, never shown to an employer, and never used to contact anyone.
- Employers have no view into who followed, hid or set aside their listings. There is no employer-facing surface.
- Evidence: `tests/e2e/specs/discover-preferences.spec.ts` ("these choices are private") signs in a second account and
  checks that it sees the hidden employer's roles, the set-aside listing, no "following" state, and that the list endpoint
  returns none of the first account's employers. The service tests in `packages/api/src/features/listings/` cover the
  owner filter.

## Journeys exercised in a browser

Run on Chrome (Chromium engine) against the production build, with the synthetic sample listings switched on, which are
labelled as samples in the product: follow and persistence after reload; hide, effect on results, reload, clear; set aside
with a reason and without one, and bring back; isolation between two accounts; keyboard operation; the phone listing
sheet. See `verification.md` for the revision these ran against and what was not run.

## Open items

- The "(following)" and "Hide" state is per employer name as normalised from the listing. Two sources that spell an
  employer differently are two employers until employer matching is improved. This is a known limit, not a bug fix pending.
- Nothing here is a notification feature. If follow-based alerts are ever added they need their own consent, delivery
  configuration and tests, and this page must be updated first.
