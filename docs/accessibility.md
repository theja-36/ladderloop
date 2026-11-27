# Accessibility

What was checked on 2026-11-18, how, and what was not. Not a conformance claim: automated rules decide only part of WCAG, and nobody has done a screen-reader pass.

## Automated checks (axe-core through `@axe-core/playwright`, rules for WCAG 2.0 and 2.1 A and AA)

`tests/e2e/specs/accessibility.spec.ts`, run against the production build in Chromium. Serious or critical violations fail the test; every violation found is printed.

| Screen                                                        | Result        |
| ------------------------------------------------------------- | ------------- |
| Front page (`/`), signed out                                  | No violations |
| Sign-in                                                       | No violations |
| Applications list (with a saved internship)                   | No violations |
| Save a job dialog (country chosen, coverage note shown)       | No violations |
| Application detail (type, country, deadline, pay, provenance) | No violations |
| Career preferences (countries field)                          | No violations |

Note: the first run of the list screen reported a `color-contrast` failure on the table headers. It was measured while the headers' colour transition was running; after waiting for animations to finish, three runs in a row reported none. A real contrast problem in some other state is not excluded; axe samples the state it is given.

`@axe-core/playwright` is a development dependency only (axe-core is MPL-2.0; nothing is shipped to users). Recorded in `license-review.md`.

## Keyboard-only (automated)

The intake journey is run with the keyboard alone: the dialog opens on its first field; Tab reaches company, role, the Job/Internship radio group (arrow keys change the choice), the country select (typing a name selects it) and Save job; Enter saves; the record is checked through the API. Passes.

## Responsive

The Save a job dialog at 375 px wide has no horizontal scrolling and keeps its Save button reachable. Passes. Other screens were not checked at phone width.

## Not done (limits of this environment)

- **Screen reader:** none is available to this session (no VoiceOver, NVDA or TalkBack run). Names, roles and live regions are reviewed through the accessibility tree that Playwright and axe expose, which is not the same as listening to a screen reader. **Open: a manual pass by a person using one.**
- Keyboard-only checks of the resume editor, application detail tabs, offers and interview screens.
- Focus order and visible-focus review beyond what axe checks; reduced-motion and zoom to 200%.
- Safari and Firefox behaviour of the new form fields (WebKit ran the form-fill engine specs only).

## Known finding: WebKit dialog focus guards (2026-11-19)

Running the intake screens on WebKit (`E2E_WEBKIT=1 … --project=webkit`) makes axe report `aria-command-name` (serious) on
the two `span[data-base-ui-focus-guard][role="button"]` elements inside the Save a job dialog. They come from the UI
library's focus management, which renders them as unnamed buttons in Safari so VoiceOver can step past them. We do not
render them and the finding does not appear in Chromium. The WebKit run excludes exactly that selector and nothing else;
whether VoiceOver announces them confusingly has **not** been tested (no screen-reader pass was possible). Treat as an open
item for a real VoiceOver check.
