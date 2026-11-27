# Automation model

Three levels. They differ by who causes the external effect. Consistent with D-003, D-008, D-035, D-037 and
[`../product-v2/external-actions-and-approval.md`](../product-v2/external-actions-and-approval.md).

## Levels

| Level              | lol does                                                                                                                     | The person does                                                 | State today                                           |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- | ----------------------------------------------------- |
| **Manual**         | Stores records, shows the checklist                                                                                          | Everything, on the employer's own site                          | Built                                                 |
| **Assisted**       | Monitors, ranks, drafts documents, proposes edits, prepares a reviewed packet of documents and answers, queues what is ready | Reviews each proposal, submits and sends themselves, records it | Built, except a dedicated "ready to apply" queue view |
| **Approval-based** | Sends one exact payload to one named destination after approval                                                              | Approves that payload                                           | **Not built and not offered**                         |

## What may run without a click

| Action                                                                       | May run unattended                      | Limits                                                                                  |
| ---------------------------------------------------------------------------- | --------------------------------------- | --------------------------------------------------------------------------------------- |
| Poll an approved source                                                      | Yes                                     | Registry permission, adapter and operator switch; host budget; backoff                  |
| Rank and explain matches                                                     | Yes                                     | Rules over published fields; unknown stays unknown                                      |
| Digest to the account's own address                                          | Yes, if opted in                        | Delivery is off until the owner approves a mail provider                                |
| Prepare a draft document                                                     | Yes, only on a schedule the person made | A draft is never applied to a document without acceptance; counts against AI caps       |
| Queue an application                                                         | Yes                                     | A queue entry is a reminder with its documents; it causes nothing outside lol           |
| Submit an application                                                        | **No**                                  | Level 3 only                                                                            |
| Send a follow-up or message                                                  | **No**                                  | Level 3 only                                                                            |
| Answer work-authorisation, sponsorship, legal or equal-opportunity questions | **No**                                  | Never guessed. Blank until the person answers; a saved answer is shown for confirmation |
| Solve a CAPTCHA, sign in to a job board, evade a block                       | **No, ever**                            |                                                                                         |
| Bulk apply                                                                   | **No, ever**                            |                                                                                         |

## Conditions before level 3 can exist

All of these, per destination:

1. Written permission from the destination for this integration.
2. The person sees the exact payload: recipient, every field, every file.
3. Approval bound to a hash of that payload; any change supersedes it.
4. One approval sends one payload once. No standing approval, no "send all".
5. Audit record: who, when, hash, what was sent, what came back.
6. Rate limits, stop conditions and a visible kill switch.
7. Owner-only access with cross-user denial tests.

A guard test (`packages/api/src/outbound-actions.guard.test.ts`) fails if a sender, an employer-send function or an
approval table appears without a deliberate change.
