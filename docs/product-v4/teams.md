# Teams and human review

A careers service, a course or a group of friends can run a shared space: invite people, review documents, share
resources and, if they choose, a pipeline. Built **2026-11-27** (D-073). lol supplies no reviewers, coaches or
experts, sends no email for it and sells no team plan.

## Roles

| Role     | Can                                                                                         |
| -------- | ------------------------------------------------------------------------------------------- |
| Owner    | Everything an admin can, plus roles, inviting admins, handing the team over and deleting it |
| Admin    | Invite members and reviewers, remove them, change settings, assign and approve reviews      |
| Reviewer | Review what they are assigned                                                               |
| Member   | Ask for reviews, add resources, put their own applications on the board                     |

## What a team can see

| Item       | Who sees what                                                                                          |
| ---------- | ------------------------------------------------------------------------------------------------------ |
| Membership | Everyone in the team sees names and roles                                                              |
| Board      | Only applications a member put there: employer, job title, stage. Never notes, pay, contacts or files  |
| Document   | A copy of the words, made when the review is asked for. Contact fields and photo are not copied        |
| Reading it | The person who asked; the assigned reviewer; an admin only while their approval is pending             |
| Comments   | Reach the person who asked only once the review is delivered                                           |
| Admins     | See that a review exists and its state. They do not get the document's name unless they are part of it |
| Activity   | Admins see the team's actions; others see their own. Action names, not document text                   |

The copy leaves out structured contact fields only. An address or number typed into a summary or bullet is copied, and
the screen asks the person to check.

## Review workflow

Asked for → being reviewed → (waiting for approval) → delivered → closed. A due date of 1 to 30 days is shown and
marked overdue; it is a target the team sets, with no reminder sent and nothing enforced. Approval by a second admin is
a team setting and applies to requests from people who are not admins. Withdrawing deletes the copy, the question and
every comment.

## Leaving and deleting

Leaving or being removed takes the person's board entries off and deletes the reviews they asked for. A review they
were assigned goes back to waiting. Deleting a team deletes everything in it. **Deleting the owner's account deletes
the teams they own**, so a team should be handed over first. Account export includes memberships, board shares,
resources, review requests and own comments.

## Limits

5 teams owned, 100 people, 20 invitations a day, invitations valid 7 days for one address, 200 resources, 10 open
reviews per person, 200 comments per review.

## Membership changes need a browser

Creating a team, inviting, joining, roles, removal, settings, sharing to the board and asking for a review are refused
for API keys and OAuth tokens, and no team route is an MCP tool. Reading, commenting, assigning and deciding are
available to a credential with the matching scope.

## Not built or not decided

- Sending invitations, reminders or any notification.
- Billing, seats, contracts, pooled AI credits, single sign-on, domain capture, data-processing terms.
- Vetting of reviewers, payment to them, or a directory of them.
- Reporting or moderation of comments.
- A retention period: records stay until withdrawn, removed or deleted.

## Evidence

`packages/api/src/features/teams/teams.integration.test.ts` (10), the export and deletion test in
`workspace.integration.test.ts`, `apps/web/src/features/teams/review-page.test.tsx` (3), and
`tests/e2e/specs/teams-review.spec.ts` (two accounts, Chromium and WebKit, accessibility and 375 px). No team outside
these tests has used it.
