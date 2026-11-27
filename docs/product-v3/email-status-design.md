# Application updates from email: design

Date **2026-11-27**. Goal: notice that an application's status probably changed, let the person confirm, and keep as
little of the message as possible.

## Options compared

| Option                    | What lol can see                   | Setup and approval                                                                     | Cost and risk                                                    | Decision            |
| ------------------------- | ---------------------------------- | -------------------------------------------------------------------------------------- | ---------------------------------------------------------------- | ------------------- |
| Manual status             | Nothing                            | None                                                                                   | None                                                             | Exists              |
| Pasted message            | Only the text the person pastes    | None                                                                                   | Person's effort                                                  | **Built**           |
| Forwarding or BCC address | Only what is forwarded             | A receiving domain, a mail provider, webhook verification, abuse and spoofing controls | Mail provider fee; anyone who learns the address can write to it | Designed; not built |
| Gmail API                 | The whole mailbox the scope allows | Google OAuth verification; restricted scopes                                           | Verification plus yearly security assessment                     | **Not requested**   |

## Gmail API: what it would cost

From Google's pages, read 2026-11-27:

- `gmail.readonly` **and** `gmail.metadata` are **restricted** scopes. Even headers-only access is restricted.
  (https://developers.google.com/workspace/gmail/api/auth/scopes)
- Restricted scopes need verification; an app that stores or transmits that data on servers also needs a security
  assessment (CASA), renewed at least every 12 months. Testing status with listed testers, personal use and
  internal-only apps are exceptions. (https://developers.google.com/identity/protocols/oauth2/production-readiness/restricted-scope-verification)
- Limited Use: only for prominent user-facing features; no sale, advertising or credit decisions; human reading only
  with agreement or for security or law. (https://developers.google.com/terms/api-services-user-data-policy)

The narrower add-on scopes (`gmail.addons.current.message.readonly` is _sensitive_) would suit a Gmail add-on that
reads only the open message. That is a separate product surface and still needs verification.

**No restricted scope may be requested in any deployment without the owner's written approval.**

## What is built

- The pasted text is read in memory by word rules and discarded. It is not stored, logged or sent to a model.
- Stored per suggestion: the matched sentence (at most 200 characters), the sender's domain if the paste names one, the
  subject line (at most 200), the suggested status, the application it matched, and what the person decided.
- Suggested states: confirmation of receipt (applied), screening, interview, offer, rejected (closed). Marketing,
  job alerts and anything unclear yield **nothing**.
- Nothing moves until the person confirms. They may choose a different status or application.
- Retention: a suggestion not decided is removed after 30 days; decided ones after 180 days; the person can delete any
  of them at once; deleting the account removes all.
- Audit: the suggestion row records the decision and time; the application's own history records the change.

## If a forwarding address is built later

One unguessable address per account, revocable; verify the provider's signature; accept only the person's verified
sender addresses; parse then discard the body; rate limit; never reply or bounce with content.

## Disconnect and deletion (any future connection)

Disconnect revokes the token at the provider, deletes it here, and offers to delete past suggestions. Tokens would be
encrypted like AI keys and never shown again.

## Added in product-v4 (2026-11-27)

- **Saved email files.** The updates page opens an `.eml` file in the browser (`packages/utils/src/eml.ts`), puts the
  sender, subject and text in the paste box, and sends nothing until the person presses Read message. Attachments are
  ignored. Limits: 1 MB, 5 nested levels, 40 parts. Not tested against real mail clients' files, only synthetic ones.
- **Gmail reader, switched off.** `status-signals/gmail.ts` asks only for `gmail.readonly`, a narrow 30-day search and
  at most 20 messages, and hands each to the same suggestion step. It refuses to run unless `FLAG_ENABLE_GMAIL` is set.
  No route calls it and nothing in lol can obtain a token. Tested against fixtures only.
- **Before any real use:** owner approval, a Google Cloud project, OAuth consent screen verification for a restricted
  scope, the annual third-party security assessment, a privacy notice covering mail reading, token storage encryption and
  revocation. None of these is done.
