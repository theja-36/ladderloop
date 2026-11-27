# Reviewed form filling

Status 2026-11-27. Replaces the unreviewed filling removed by D-049 (D-070).

## What a person does

1. On an application, **Review packet**: the form's exact address, contact details, documents and saved answers.
2. Approve. The screen lists every field the helper may write, with its value, and names what it left out.
3. **Copy fill sheet**, open the form, open the helper, paste, **Check this page**. Nothing is written by a check.
4. **Fill these fields**. Then attach the files, answer the rest and press submit.

## Rules

| Rule                                      | How it is held                                                                                                                                                        | Test                                                    |
| ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| Started by the person, one page at a time | `activeTab` only; no host permissions; no background script                                                                                                           | `tooling/capture/popup.test.ts`                         |
| Only the reviewed address                 | Popup compares the tab address; the engine compares `location.href` again                                                                                             | popup test, engine spec                                 |
| Only the reviewed values                  | The sheet is built from the approved packet; strict schema; refused after 24 hours                                                                                    | `schema/applications/autofill.test.ts`                  |
| Preview before writing                    | Check is a dry run; Fill appears only after it and is withdrawn if the sheet or option changes                                                                        | popup test, `helper-fill-extension.spec.ts`             |
| Never submits, clicks, or ticks           | No such call in the code; checkboxes, radios, selects and custom widgets are listed as manual                                                                         | engine specs                                            |
| Never answers sensitive questions         | Work authorisation, sponsorship, pay, demographic and health, identity numbers, consent: left out of the sheet **and** refused on the page by question and field name | `utils/form-fill.test.ts`, `form-fill-reviewed.spec.ts` |
| Keeps what is already there               | A field holding text is skipped                                                                                                                                       | engine spec                                             |
| No CAPTCHA, login or anti-bot handling    | Not implemented                                                                                                                                                       |                                                         |
| Files attached by hand                    | The sheet carries no file                                                                                                                                             | schema test                                             |

## Telling the page

Forms built with a framework (React and similar) ignore text written into a field without an event. By default the
helper sends no event and leaves such fields to the person. The person can turn on **Tell the page the fields
changed**: the helper then sends `input` and `change`, and holds a capture-phase `submit` blocker for 1.5 seconds.

What this does not cover, and the helper says so or the person should know:

- The page can react to the events, including saving a draft of what was typed to its server.
- The blocker stops a form submit event. A page that calls `form.submit()` directly, or sends the values with its own
  request from a change handler, is not stopped.
- The English keyword list for sensitive questions will miss questions written in other languages or in unusual words.
  Those are still never invented: only the person's own saved answer for that exact question could be written.

## Which sites

Greenhouse, Lever and Ashby application forms. Any other address is shown as **Copy this one by hand**.

2026-11-27, read-only check (dry run with synthetic values, nothing written, non-read requests blocked) on one public
posting each: Lever's demo board (name, email, phone found), a Greenhouse board (first name, last name, email, phone
found), Ashby's own board (name, email found; no standard phone field). No form had a work-history field: it is listed
as manual. This is a field-matching check at one moment. **No real form has been filled or submitted**, and a site can
change its markup at any time; the helper then reports the field as manual.

## Not done

Outside security review; store listing; Firefox and Safari builds; any employer's permission. The helper is loaded
unpacked on desktop Chromium browsers.
