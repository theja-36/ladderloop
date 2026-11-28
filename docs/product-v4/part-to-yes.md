# Plan: the five Part rows to Yes

Written 2026-11-27. This is a plan. Nothing in it has been downloaded, activated, sent or bought, and no row has changed.

**Built** means the behaviour exists and passes tests on this machine. **Live-verified** means it has run against the real
thing (a model, a source, a device, a destination, a person). A row can be Built and Yes with Live-verified still No.
Each row below says what would earn each.

## Order

| Order | Row                  | Why here                                               | First thing needed from you                  |
| ----- | -------------------- | ------------------------------------------------------ | -------------------------------------------- |
| 1     | 24 Local-only AI     | One approval; runs on this machine; no fee, no account | Approve the install and two downloads (O-17) |
| 2     | 9 Live job discovery | Adapter built; the USAJOBS key is free per its terms   | A role email, a key, written approval        |
| 3     | 28 Expert review     | Workflow built; the gap is people and terms            | Name one or two reviewers for a pilot (O-24) |
| 4     | 26 Native mobile app | Separate project with accounts and fees                | Names, identifiers, domain, accounts (O-25)  |
| 5     | 8 Bulk auto-submit   | Depends on a third party that may never agree          | A destination willing to permit it (O-27)    |

Hosting is shared by rows 9, 28 and 26 (a scheduler, real users, a domain). Nothing is deployed, and deploying is a
separate approval.

## Row 24: local-only AI and spend cap

**Built:** local-only mode, caps, metering, credits, health check, cost report, `tooling/ops/local-model-eval.mjs`.
**Missing:** no local model has ever been installed or run.

| Step | Work                                                                                             | Who | Gate                |
| ---- | ------------------------------------------------------------------------------------------------ | --- | ------------------- |
| 1    | Extend the evaluation from five cases to every kind of work local-only mode offers               | Me  | None                |
| 2    | Propose one model of about 3 B and one of about 8 B, with exact names, sizes, source and licence | Me  | None (reading only) |
| 3    | Approve installing Ollama and those downloads                                                    | You | O-17                |
| 4    | Run the evaluation three times per model; record pass counts, seconds, memory and hardware       | Me  | Step 3              |
| 5    | Run tailoring, a letter and interview practice in the app with local-only mode on                | Me  | Step 3              |
| 6    | Confirm nothing leaves the machine during step 5, and state which features a model can't do well | Me  | Step 5              |

**Yes when** at least one model passes every case in all three runs, the app journeys work with it, and the results are
written down, failures included. **Fails the bar if** it ever follows the instruction planted in a posting, or invents a
figure or a salary. A pass on a small synthetic set is not an accuracy claim.

The spend cap is a separate check: it needs real prices and a paid provider (`AI_MODEL_PRICES`,
`AI_MONTHLY_COST_CAP_USD`, O-18). Until then the cap is Built, not Live-verified.

## Row 9: source activation

**Built:** registry with three gates, five parsers on fixtures, scheduler, dedupe, closing, health. **Missing:** no
source is approved, so discovery has no real jobs. Steps for the first source are in
`../product-v2/usajobs-activation.md`.

| Step | Work                                                                                          | Who  | Gate                    |
| ---- | --------------------------------------------------------------------------------------------- | ---- | ----------------------- |
| 1    | Read the terms; request a key under a role address (it is sent in every request)              | You  | Your decision           |
| 2    | Approve `usajobs` for ingestion and display in writing (D-020)                                | You  | D-020                   |
| 3    | Record the approval in the registry; put the key in a local secret file, never in chat or git | Both | Step 2                  |
| 4    | One manual read from this machine; compare the real response with the fixture; fix the parser | Me   | Steps 2 and 3           |
| 5    | Check listings show the source, link and retrieval time, and that nothing claims eligibility  | Me   | Step 4                  |
| 6    | Run the scheduler for several days; watch closing, duplicates and failures                    | Me   | A machine that stays on |

**Yes when** one approved source delivers real listings on a schedule, closes ended ones correctly and shows
attribution. USAJOBS alone is US federal only and often limited to citizens, so say that wherever the row is claimed.

**Next sources**, each needing its own written approval: Himalayas (needs expiry closing built first) and Job Market
Finland (activation by the provider), both with stated reuse terms. Greenhouse, Lever and Ashby state no
third-party-display terms; send the question first (O-13). Not to be used: Bundesagentur für Arbeit.

**No approval needed now:** paging past 500 USAJOBS results, and expiry closing for Himalayas.

## Row 8: bulk submit permissions

**Built:** a queue of up to 25 with approval of the exact payload, limits, duplicate checks, pause and a log. There is
no submit route. **Missing:** a destination that permits it.

What research found (`../product-v2/research.md`): applying through the Greenhouse or Lever APIs needs the
**employer's** key, and LinkedIn's apply products are partner-only. So lol has no legitimate way to submit to someone
else's employer. Browser automation, stored job-board passwords and CAPTCHA handling stay excluded (D-003).

The only realistic route is an employer, or a platform acting for employers, that agrees in writing. Questions to put to
one (you send them; nothing has been sent):

1. May an application be submitted through your API by a candidate's tool, on the candidate's explicit confirmation?
2. Which credential would lol hold, who issues it, and how is it revoked?
3. Which fields are required, and which questions must the person answer themselves?
4. Rate limits, duplicate handling, and how a receipt or a rejection is reported.
5. Is there a test job or sandbox?
6. Who is responsible for the candidate's data, how long is it kept, and how is it deleted?

Only after a yes: build the approval ledger deferred by D-037 (approval bound to a payload hash, one-time use,
idempotency key, daily cap, kill switch, full log), keep sensitive questions manual, test against the sandbox, then ask
you before the first real submission. A permission from one employer covers that employer only, and the row's wording
should say so.

**Recommendation:** leave this row at Part and do not build the executor ahead of a destination. Only one of the seven
rivals states the feature.

## Row 26: native mobile path

**Built:** an installable web app with an offline page. **Missing:** a native app. `apps/mobile` is the upstream app and
still carries upstream's name, bundle identifier (`me.rxresu`), Apple team, associated domain and microphone prompt.

| Step | Work                                                                               | Who  | Gate                                          |
| ---- | ---------------------------------------------------------------------------------- | ---- | --------------------------------------------- |
| 0    | Try the web app on your own phone and note what it can't do                        | You  | A reachable host                              |
| 1    | Decide: build the native app, or drop the row and call the phone product a web app | You  | O-25                                          |
| 2    | Own names, identifiers and icons; remove upstream team, domain and store files     | Me   | Names chosen                                  |
| 3    | Build and run in the iOS Simulator and an Android emulator                         | Me   | Approval for any new tool or package download |
| 4    | Sign-in, then read-only applications, deadlines and interview notes                | Me   | Step 3; lol's domain for sign-in links        |
| 5    | Share a posting into the app; reminders                                            | Me   | Push service and privacy notice               |
| 6    | Physical devices, accessibility, then TestFlight and Play internal testing         | Both | Paid developer accounts, signing              |

**Yes when** a lol-branded app signs in and does the agreed jobs on a real iPhone and a real Android phone. A simulator
run is Built, not Live-verified. The size of step 3 onwards is unknown until the app is built once: it has never been
built or run here.

## Row 28: expert reviewer operations

**Built:** teams with a reviewer role, request, assignment, comments, optional second approval, delivery, due dates.
**Missing:** experts. lol has none and must not suggest otherwise.

| Decide before any real person's document is reviewed | Detail                                                                    |
| ---------------------------------------------------- | ------------------------------------------------------------------------- |
| Who reviews                                          | How they are chosen and what experience is checked, not just claimed      |
| Terms                                                | Contract, confidentiality, pay, who is liable for advice                  |
| Privacy                                              | Notice to the person, reviewer's data-processing terms, retention period  |
| Service                                              | Turnaround target, what a review covers, what it does not promise         |
| Problems                                             | Complaints, comment reporting and removal, taking a reviewer off          |
| Money                                                | Free pilot first; charging needs a billing provider, which does not exist |

Pilot: one or two reviewers you choose, synthetic documents first, then a few people who consent in writing. Invitations
are not sent by lol, so you pass the link yourself. Reviewing advice must make no promise about interviews, jobs or
visas.

**To build, once terms are set:** comment reporting and removal, a retention rule, notifications (needs keys and a
permission design), and a reviewer profile that shows only checked facts.

**Yes when** a named reviewer has delivered reviews to consenting people under published terms. A pilot on synthetic
documents is Built only.

## What I can start without any approval

1. Extend the local-model evaluation and prepare the model proposal (row 24, steps 1 and 2).
2. Expiry closing for Himalayas and paging for USAJOBS (row 9).

Neither changes a row to Yes on its own.
