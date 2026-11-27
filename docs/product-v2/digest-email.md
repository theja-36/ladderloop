# Saved-search digest email

Status: **built and tested against a local transport. Real delivery is pending** (owner action O-4). Nothing has been
sent to anyone, and the default setting cannot send.

## What a person gets

A person who saves a search and picks "Daily digest" or "Weekly digest" already gets an in-app notice when something new
matches. Email is a second, separate opt-in: **Discover, Filters, Saved searches, "Also email me these digests"**.

- Off by default, per account. Turning it on needs a verified email address; without one the switch is disabled and says
  why.
- At most one email per person per day, however many searches matched (unique key on user and day).
- Only searches that have new matches since the last digest. Up to five listings per search, with the total count.
- Only live listings from approved sources. Sample listings are never put in an email.
- Pay appears exactly as the listing published it. Nothing is converted, estimated or scored.
- Every message ends with a link that turns digest email off, and carries `List-Unsubscribe` and
  `List-Unsubscribe-Post: List-Unsubscribe=One-Click`.
- Turning email off (switch or link) leaves saved searches and in-app notices unchanged.

## Transport modes (`DIGEST_EMAIL_MODE`)

| Mode     | What happens                                                                                                                                                       | Default |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------- |
| `off`    | The preference is stored; nothing is rendered for delivery. The Discover switch says email isn't switched on here.                                                 | Yes     |
| `outbox` | Each message is written as a JSON file plus a readable `.txt` under `DIGEST_EMAIL_OUTBOX_DIR`. Nothing leaves the machine. The local review environment uses this. | No      |
| `smtp`   | The message is handed to the configured SMTP server. **Needs owner approval and SMTP credentials; none are configured.**                                           | No      |

## Rules the code enforces

- Recipient is read again at send time: opted in, verified address, not banned. A person who opts out between queueing
  and sending is skipped (`skipped: not-allowed`).
- Each queued delivery is tried at most three times, at least ten minutes apart, and abandoned after 24 hours
  (`gave-up: delivery-failed` or `expired`). A row is claimed by its pending status, so two workers cannot both send it.
- No transport configured means `skipped: no-transport`, never a silent success.
- Unsubscribe links carry a signed token and need no sign-in. A `GET` only shows a confirmation page, because mail
  scanners and link previews open links; a `POST` (the button, or a mail client's one-click request) does it. An invalid
  link says so and reveals nothing about any account.

## Evidence

| Behaviour                                                                                                                    | Test                                                                      |
| ---------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| Rendering, token signing, outbox writing, transport selection                                                                | `packages/api/src/features/listings/digest-email.test.ts`                 |
| Opt-in required, one per day, retry limits and spacing, expiry, opted-out-after-queued, sample listings excluded, owner-only | `packages/api/src/features/listings/digest-email.integration.test.ts`     |
| Unsubscribe GET does nothing, POST does, invalid token reveals nothing                                                       | `apps/server/src/http/digest-unsubscribe.test.ts`                         |
| Another person's preference is untouched: one account turning email off or on never changes another's                        | `digest-email.integration.test.ts` ("unsubscribes from the signed link…") |
| Switch is off and disabled until the address is verified                                                                     | `tests/e2e/specs/discover.spec.ts`                                        |

Also checked by hand on the local review build (outbox mode): switching on and off persists through the API and the page.

## Still pending (owner)

1. Choose a provider and sender domain (O-4). The sender address must be one the owner controls.
2. Set `DIGEST_EMAIL_MODE=smtp` and the SMTP variables in the deployment's environment. Not before the owner approves.
3. Send one test message to the owner's own address and check how it renders and that the unsubscribe link works from a
   real mail client, before any other person can opt in.
4. Privacy notice: say that digest email exists, what it contains, and how to stop it.

No real email has been sent by any part of this work.
