# Product-v4 review walkthrough

http://localhost:3100, this machine only. Sign in as `demo@lol-review.test`, the account
`tooling/review/seed.mjs` creates (synthetic, local only); its password is in `~/.lol-review/demo-password`. Every record says SAMPLE or "(synthetic)".

If the app is not running:

```bash
pnpm build
```

```bash
bash tooling/review/start.sh && node tooling/review/seed.mjs
```

A server already running is reused. To pick up a new build, stop the old one first:

```bash
kill "$(cat ~/.lol-review/server.pid)"
```

## About twenty minutes, in order

| Step | Where                               | Try                                                          | It should not                                 |
| ---- | ----------------------------------- | ------------------------------------------------------------ | --------------------------------------------- |
| 1    | A resume, Check                     | Parsing checks and job alignment; build a change from a fact | Give one blended "ATS score" or invent a line |
| 2    | A cover letter                      | Draft from your own sentences; change tone and length        | Add a claim you didn't write                  |
| 3    | A saved application                 | Posting checks and sponsorship wording                       | Call anything a scam or decide eligibility    |
| 4    | The same application, Apply         | Approve a packet; copy the fill sheet                        | Submit anything                               |
| 5    | Applications, Queue                 | Add saved applications; approve one; take it; pause          | Offer a send button                           |
| 6    | Applications, Readiness             | Dates and follow-ups; download them for your calendar        | Invent a date                                 |
| 7    | Applications, Email updates         | Paste a synthetic message or open a saved `.eml`             | Ask for mailbox access                        |
| 8    | Interview tab of an application     | Questions from the posting; practise; structure check        | Judge your answer without a model             |
| 9    | Career, Coach                       | Ask your records about an employer or a date                 | Answer without linking the record             |
| 10   | Career, LinkedIn pages              | Headline and About from a resume; consistency                | Sign in to LinkedIn or post                   |
| 11   | Career, Contacts / Project evidence | A contact with follow-up; a project from your own files      | Guess an email address or read GitHub         |
| 12   | Career, Offers                      | Compare; open questions; negotiation notes                   | Convert currencies                            |
| 13   | Career, Teams                       | The sample team; make an invitation link                     | Send an email or offer a paid plan            |
| 14   | Settings, Developer                 | Assistant access limits                                      | Let a key widen its own limits                |
| 15   | Settings, AI                        | Local model health; what can run; cost report                | Claim a model is installed                    |
| 16   | Settings, Preferences               | Install lol; then stop the server and reload a page          | Show stored account data offline              |

To see the review round trip in step 13 you need a second account: register one in a private window, open the
invitation link there, ask for a review from it, and answer it from the demo account.

After many quick reloads a page may say "Too many requests": that is the sign-in rate limit. Wait a minute, then press Try again.

## What you cannot try here

- Real job listings: no source is approved, so Discover shows samples.
- Anything needing a model: none is installed or connected.
- Sending an application or email, reading a mailbox or GitHub, hosting a portfolio: not built or switched off.
- A native phone app: there is none.

Screenshots of this build: `screens/` (desktop 1440, tablet 834, phone 390).
