# Installable app, notifications and the native app

Built **2026-11-27** (D-074).

## What exists now

| Part             | Behaviour                                                                                                         |
| ---------------- | ----------------------------------------------------------------------------------------------------------------- |
| Install          | Web app manifest and icons; Settings → Preferences → Install lol offers the browser's install where it has one    |
| Offline          | One page, `offline.html`, shown when a page load fails. It says what isn't saved                                  |
| Stored by worker | Only that page. No app pages, account data or API answers. The browser's ordinary HTTP cache is unchanged         |
| Updates          | `sw.js` and `offline.html` are served `no-cache`, so a release replaces them on the next check                    |
| Notifications    | Handlers only. No permission is asked, nothing subscribes, nothing is sent. Message words are fixed in the worker |

**Offline-safe here means** a clear page instead of a browser error. It does not mean reading or editing offline.
Storing records on the device would need encryption, sign-out clearing and conflict handling, none of which is built.

## Before notifications can be sent

VAPID keys, a subscription table with owner deletion, a settings opt-in with per-kind choices, quiet hours, a sender
job, expiry handling, and tests on real iOS (installed app only) and Android devices. Not started.

## The native app in `apps/mobile`

It is the upstream Reactive Resume Expo app: its name, bundle identifier `me.rxresu`, Apple team, associated domain,
store listings and screens are upstream's. It was **not** built, run or changed. It has none of lol's jobs, discovery,
career, portfolio or team features. Shipping it as lol would be wrong, and bringing it up to date is a separate
project that could not be tested here (no devices, accounts or signing), so the web app is the phone product for now.

| Step | Work                                                                      | Gate                                      |
| ---- | ------------------------------------------------------------------------- | ----------------------------------------- |
| 0    | Use the installed web app; collect what people can't do on a phone        | Real users                                |
| 1    | Own identifiers, name, icons, links; remove upstream team and store files | Owner chooses names; domain               |
| 2    | Sign-in and read-only applications, deadlines and interview notes         | Auth deep links on lol's domain           |
| 3    | Capture a posting by sharing to the app; reminders                        | Push service; privacy notice              |
| 4    | Device testing, accessibility, crash reporting                            | Physical devices                          |
| 5    | TestFlight and Play internal testing, then review                         | Paid developer accounts, signing, consent |

## Automatic publishing was switched off

Three inherited workflows would have published on their own once this repository reached GitHub:

| Workflow                 | Did                                                            | Now         |
| ------------------------ | -------------------------------------------------------------- | ----------- |
| `mobile-release.yml`     | Push to `main` → signed builds to TestFlight and Play internal | Manual only |
| `mobile-android-apk.yml` | Daily schedule → GitHub release of an APK                      | Manual only |
| `docker-publish.yml`     | Push to `main` or a tag → image published, deploy on release   | Manual only |

`ci.yml`, `autofix.yml` and `issue-maintenance.yml` still run automatically and were not reviewed for lol. Review them
before the first push.

## Evidence

`tests/e2e/specs/installable-app.spec.ts` (Chromium: stored entries, offline page, accessibility, return). No install
on a physical phone was tried.
