# External actions and the approval ledger (D-037 reassessed)

Reassessed 2026-11-19 after the digest email and LinkedIn consistency work. **Decision unchanged: the ledger is
deferred and every external action it would protect stays disabled.**

## The rule

Any capability that submits an application, or sends a follow-up or any other message to an employer or recruiter,
may be enabled only after both of these exist:

1. **Exact-payload approval.** The person sees the exact payload (recipient, subject and body, or every field and file of
   the submission) and approves that payload. An approval is bound to a hash of it and is superseded when anything in it
   changes. (Design in D-035 and `architecture.md`.)
2. **An audit record.** Who approved what, when, the payload hash, what was sent and what the destination answered.

Neither exists. So no such capability exists. "Automatic mode" is never offered, and a setting that says "automatic"
would not count as permission: permission is a specific approval of a specific payload.

## What exists today, by external effect

| Effect                                                          | State                                                                                                                  | Why it is allowed without the ledger                                                                 |
| --------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Submit an application to an employer                            | **None.** "Start an application" makes a `saved` record with provenance; the person submits on the employer's own page | Nothing is sent                                                                                      |
| Record that the person sent it themselves (`submitApplication`) | Writes the person's own answers and stage into their record; no network or mail                                        | Local record, no I/O (guard test inspects the function body)                                         |
| Follow-up to an employer                                        | **None.** A follow-up is a date and a reminder to the person                                                           | The reminder goes to the account's own verified address                                              |
| Reminders from the person's own schedule                        | Exists (inherited). To the account's own verified address, only when the person set the schedule                       | Not an employer action                                                                               |
| Saved-search digest email                                       | Built, **delivery disabled** (mode `off`; `outbox` keeps files locally; `smtp` needs owner approval and credentials)   | To the account's own address, opt-in, one a day, unsubscribe on every message. See `digest-email.md` |
| Account emails (sign-in, verification, password)                | Inherited                                                                                                              | To the account's own address                                                                         |
| Anything to LinkedIn                                            | **None** (D-030, D-035)                                                                                                | Nothing is sent or read                                                                              |

Draft preparation (resume and cover-letter versions for a listing, answers, packets, fit checks) and monitoring
(saved searches, digests, source health) continue; they produce things the person reads, edits and sends themselves.

## What stops it being added by accident

`packages/api/src/outbound-actions.guard.test.ts` fails when:

- any file other than the four known senders (career reminders, the digest module, account authentication, the one SMTP
  transport) can send email;
- any source contains an employer-send or auto-apply name (`submitToEmployer`, `autoApply`, `sendFollowUp`,
  `emailEmployer`, `messageRecruiter`, `sendApplication`);
- `submitApplication` appears outside the record-keeping path, or that function does network or mail I/O;
- an `application_action`, `approval_ledger` or similar table appears in the schema;
- the digest builds a recipient from anything but the account's own address.

Adding any of these is therefore a visible, deliberate change that must also add the mechanism above, or edit the guard
in the same diff where a reviewer will see it.

## Dependency and release impact

| Gate                                                                                                                | Needed before            | Owner or build                      |
| ------------------------------------------------------------------------------------------------------------------- | ------------------------ | ----------------------------------- |
| Verified submission integration for at least one named employer system, with written permission                     | Any "send for me" button | Owner (O-1) and build               |
| Approval ledger table, exact-payload hash, supersede-on-change, audit rows, owner-only access with cross-user tests | Same                     | Build, after the integration exists |
| Approval screen showing the payload and a confirmation that names the recipient                                     | Same                     | Build                               |
| Legal read of "sent on your behalf" wording                                                                         | Same                     | Owner (O-8)                         |

**Release impact: none for the current product.** Manual and Assisted modes are complete without it and nothing in the
journey depends on it. A launch that includes "send for me" is blocked on the rows above; a launch that does not is not.
The ledger is not built early because a table that records approvals for sends that cannot happen would look like safety
without being any.

## Not a promise

Even with the ledger, lol would not promise an interview, acceptance by an employer's system, or any outcome.
