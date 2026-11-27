# Source pause and resume

An operator (an account with the `admin` role, signed in through the browser session) can pause a job source from
Discover, "What's covered". Ordinary accounts see the coverage list without the control.

## What pausing does, exactly

**Pausing stops future reads. It does not cancel a read that is already running.** Cancellation is not implemented and
nothing in the product says or implies it.

| Moment                                             | Behaviour                                                                                                                                                     | Test (`poll.integration.test.ts`)                                                                                                                                                             |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Source paused, scheduler runs                      | The source is not claimed: no request is made                                                                                                                 | "does not read a paused source, and reads it again straight after it is resumed"                                                                                                              |
| A read began before the pause and is still running | It finishes, its listings are stored, its result and health are recorded, and the source remains paused afterwards (the end-of-read update writes `pausedAt`) | "lets a read that was already running finish and store its listings; the pause then stays in force"                                                                                           |
| Source paused and resumed while a read is running  | Resume leaves the lease alone, so a second worker cannot start a second read of the same source                                                               | "does not start a second read of a board when it is paused and resumed during a read" (this test fails if resume clears the lease again; checked by restoring that line and watching it fail) |
| Resume after the poller backed off on failures     | Clears the failure backoff, for an operator who has fixed the cause                                                                                           | "backs off after failures and resume clears the backoff…"                                                                                                                                     |
| The sample source                                  | Never read by the poller and cannot be paused                                                                                                                 | "never reads the sample source, and cannot pause it"                                                                                                                                          |

Listings already stored from a paused source stay visible with their source label and last-checked time; pausing does not
delete or hide them, and their freshness labels keep ageing, so a long pause shows up as stale.

## Who may do it

| Caller                             | Pause or resume                                                                   | Tests (`service.integration.test.ts`, "lets only an operator pause and resume…") |
| ---------------------------------- | --------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Ordinary account, browser session  | Refused (`FORBIDDEN`), source untouched; coverage says `canManageSources: false`  | Yes                                                                              |
| Admin account via **API key**      | Refused; coverage says `canManageSources: false`                                  | Yes, its own assertion                                                           |
| Admin account via **OAuth bearer** | Refused; coverage says `canManageSources: false`                                  | Yes, its own assertion (same loop, `method: "bearer"`)                           |
| Admin account, browser session     | Allowed; the role is read from the database, not from the session cookie's claims | Yes                                                                              |
| Sample source                      | Refused for everyone                                                              | Yes                                                                              |

The API-key and OAuth denials are separate cases in a loop over both methods, each asserting the refusal and that the
page's `canManageSources` flag is false. The source row is checked to be unchanged afterwards.

## Not covered

- No audit log of who paused what and when beyond the `paused_at` timestamp.
- No pause reason. The page shows "Paused" only.
- No browser test of the operator control: the e2e demo account is not an admin. The control is covered by the
  integration tests above and the page's own render.
