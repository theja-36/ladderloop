# Sponsor register, instant alerts and autopilot

Backend and web screens (Autopilot inbox and settings, alert choices in Discover and Settings, sponsor check). No mobile screens yet. Product rules (D-077, D-082) apply throughout: autopilot
prepares, the person approves each packet; untrusted posting text is data; nothing is invented about the person.

## UK sponsor register

- Table `sponsor_register_entry` (market, register name, organisation, normalised keys, town, county, licence type, route,
  rating, batch id). Importer: `packages/db/src/sponsor-register-import.ts`, country keyed (`SPONSOR_IMPORTERS`, GB only).
  Run with `pnpm db:import-sponsors` (see `external-dependencies.md`, E-9 detail).
- Matching: `packages/utils/src/sponsor-name.ts`. Exact, same words in another order, or same letters with other spacing
  (a possible match only). Never a prefix or subset.
- `sponsors.lookup` and `sponsors.registers`; the listing explanation gains a `sponsorRegister` sentence and Discover's
  "on a register" filter uses exact and same-words matches only.

## Instant alerts

- Saved search `notify`: `off | instant | daily` (and `weekly`). Instant looks back six hours from `instantSince`, deduplicated
  per person and listing in `listing_alert`, and sends one in-app notice and at most one email per person per run.
- Email only for people who opted in with a verified address, through the existing digest delivery (`DIGEST_EMAIL_MODE`),
  with one-click unsubscribe, a subject that carries no private data, and `INSTANT_ALERTS_PER_HOUR` (default 6).
- Never for listings with strong scam signs, closed listings or samples. A `push` channel interface exists with no
  implementation (E-7).

## Autopilot

- Settings per person, off by default: `enabled`, `maxPerDay` (10), `minStrength`, kinds, countries, only employers on a
  sponsor register, quiet hours, a kill switch (`pause`/`resume`), excluded employers. Turning it on needs a signed-in
  session and starts from that moment.
- Scheduled after discovery (a few people per tick, three items each) and `runNow` (once per ten minutes). It reads only the
  listings store: no network, no sign-in, no fetching behind access controls.
- Per item: a `saved` application with source "Autopilot · ...", `intake.origin = "autopilot"`, tag `autopilot`, queued as
  needs-review. Cover letter and resume tailoring are proposals accepted one at a time. Without an AI provider the drafts are
  local and say so; they use only confirmed facts and resume lines, and leave `[blanks]` and questions for what only the
  person can say. Visa, authorisation and demographic questions are never answered. Every item says "Prepared because ...".
- Dismissing stores the reason and can exclude the employer or the kind of role; the application goes to Trash and out of the
  queue. There is no approve-all: `reviewNext` only reads, and approval is `applyQueue.approve` for one packet bound to its
  payload hash. The guard test fails if autopilot gains a network, mail, approve or take path.
