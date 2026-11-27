# Visual review walkthrough (local environment)

For you to judge, with your own eyes, whether the redesign reads as a premium, calm product. Automated accessibility checks
do not establish that and are not offered as evidence of it.

**URL:** http://localhost:3100 (this machine only; nothing is deployed or tunnelled)
**Sign in:** http://localhost:3100/auth/login
**Demo account:** `demo@lol-review.test` (a synthetic account that exists only in this local database; its password is generated on
first seed and kept in `~/.lol-review/demo-password`)

Start or reset it: `bash tooling/review/start.sh && node tooling/review/seed.mjs`. Remove it and all its data:
`bash tooling/review/stop.sh`. It runs the production build with `FLAG_ENABLE_SAMPLE_LISTINGS=true` and
`DIGEST_EMAIL_MODE=outbox` (messages would be written to `~/.lol-review/outbox`, never sent).

## What is a sample, what is real, what is unavailable

| What you see                                                 | Status                                                                                                                                                                         |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Every listing in Discover (17 under Search; 3 under For you) | **Sample.** Made up, labelled "Sample listing", with a purple banner above the list and a notice in the sheet. Employers, pay and links are not real; you cannot apply to them |
| Sponsor evidence ("Listed on SAMPLE register …")             | **Sample.** The register is labelled "synthetic entries for review, not an official list" (4 made-up employers across Ireland, Netherlands, United Kingdom)                    |
| Sources: "Sample board A / B (synthetic)"                    | Made up. **No live source is registered**; the panel says so                                                                                                                   |
| Applications, resume, cover letter, offers, interview        | Synthetic records typed in by the seed script ("SAMPLE …", "(synthetic)")                                                                                                      |
| Applicant counts                                             | **Unavailable.** Each listing says "Applicant count unavailable. This source doesn't publish one."                                                                             |
| Live job reading, continuous checking                        | **Not operating.** "No background worker is running in this environment"                                                                                                       |
| Email digests                                                | Off by default; the switch is disabled until the address is verified. No email is sent                                                                                         |
| LinkedIn                                                     | Not connected and not readable. The capability page and the consistency check use only what you provide                                                                        |
| Automatic submission, follow-ups to employers                | **Do not exist.** You prepare and send everything yourself                                                                                                                     |
| AI drafting and tailoring                                    | No AI provider is configured here, so AI steps say what needs AI and what works without it                                                                                     |

## Walkthrough

Use a wide desktop window first, then narrow it (or use a phone) for the responsive pass at the end.

1. **Sign in** at `/auth/login`. The first thing you see is **the welcome questions** (the demo has not answered them).
   Check: one question at a time, ten steps, "Skip this question" and "Skip setup for now" both visible, calm spacing.
   Either skip, or answer them (choose an internship, add a role, pick Student, add a country). The resume step offers
   "Pull from my resume" (reads the SAMPLE resume on the server with no AI) and "Choose a file".
2. **Discover, For you** (`/dashboard/discover`). It says what it matched on ("Roles: Data analyst · Countries: United
   Kingdom, Ireland") and "Nothing here is guessed from your resume." Three sample listings.
3. **Open a listing.** Look for: the "Sample listing" label; "Why this matched" with no score; "Skills it names that aren't
   in your confirmed facts" as questions, not claims; "Visa sponsorship evidence" with three separate lines and the
   sentence "It is not an immigration decision"; the Applicants line; the Source block (first seen, last checked, "Also
   listed by"). "Start an application" creates a practice application and says nothing is sent to anyone.
4. **Search tab and filters.** 17 listings. Open the filters: pay is compared only in its own currency and period;
   visa sponsorship has four distinct choices; "When a listing doesn't say" lets you keep or hide unknowns. Save a search
   and look at "Also email me these digests" (disabled, with the reason).
   **New in this build:** on a listing, **Follow {employer}**, **Hide {employer}** and **Not relevant** (it offers an
   optional private reason, or "Skip, just set aside"). Follow moves that employer's roles first under "Most criteria
   met"; Hide removes them from every list but Saved, Applied and Set aside; the **Set aside** tab has "Bring back". Open
   Filters to see the followed and hidden employers with **Clear**. Then open **Settings, Alerts**
   (`/dashboard/settings/alerts`): it states that following sends no alerts and checks nothing on its own, and why
   nothing is being checked in this environment. The **Plan** page (`/dashboard`) also carries a "From Discover" briefing
   built from your setup, marked as sample listings.
5. **What's covered** (top right). Live listings: none, and why. Sample listings: "18 made-up listings" (the Search tab
   shows 17; the difference was not investigated). Sources, sponsor registers, the LinkedIn statement, and "No background
   worker is running in this environment".
6. **Applications** (`/dashboard/applications`): list, board, calendar and insights views over five synthetic records.
   Open "Sample Analytics (synthetic)" and walk its tabs: Fit, Apply (packet and answers; you record what you sent
   yourself), Prepare (interview prep for the sample interview), Debrief.
7. **Documents**: "SAMPLE Resume (synthetic)" and "SAMPLE Cover letter (synthetic)"; open the resume editor.
8. **Career, LinkedIn** (`/dashboard/career/linkedin`) states plainly what is not possible. **Check your resume against
   LinkedIn** (`/dashboard/career/linkedin-check`): paste a few lines about a degree or a job and compare; nothing is
   stored and nothing is read from LinkedIn.
9. **Offers** (`/dashboard/career/offers`): a GBP monthly and a EUR yearly offer side by side, never converted.
10. **Settings, AI** (`/dashboard/settings/ai`): no provider connected; this is where one would be added (with your spend
    approval, O-5).
11. **Pipeline and workspace:** the Applications page opens with stage tiles (your own counts, "not predictions"). Open
    "Sample Analytics (synthetic)": the **Documents for this job** panel shows the exact resume and letter version sent.
12. **Responsive pass:** narrow the window below about 700 px and repeat Discover, the listing sheet and Applications:
    navigation, filter button, sheet.

### Added 2026-11-27: guide, described search, AI controls

13. **Plan** (`/dashboard`): "Suggested next step" names one thing, why, and where it was read from. "Not now, set aside"
    removes it and the next one takes its place.
14. **A saved job** (for example "Sample Labs (synthetic)"): "Before you apply" sits under the documents panel. Set one
    aside, then open "# set aside" and "Bring back". The findings are rules, not a model.
15. **Discover, Search**: "Describe what you want instead", type "remote data internships in London", **Read filters**.
    Nothing changes until "Use these filters"; "Undo" brings the earlier ones back. It says it used word rules.
16. **Settings, AI**, "Where AI runs": no local model is set up and no connection exists, and it says so. "Local models
    only" and the monthly cap are saved per account. The spending figure is an estimate, not a bill.
17. **What's covered**: each source also shows roles not read for 14 days and closed roles.

Screenshots of these: `docs/product-v2/screens/strategy`.

## Optional: see the operator control

Pausing a source is for operators only and appears only for a registered source; this environment has neither. To see it:

```bash
node tooling/review/operator-demo.mjs          # makes the demo account an operator and adds one FICTIONAL, unreadable source
node tooling/review/operator-demo.mjs --undo   # puts everything back
```

Then reload Discover, open What's covered, and use "Pause reading" and "Resume reading" on "Fictional board (review only,
not readable)". It reads nothing: no registry entry permits that source and fetching is switched off.

## What to judge, and what this cannot tell you

Judge by eye: hierarchy and spacing, whether the sample banner is clear without being loud, whether the honest
"unavailable" text builds trust or reads as clutter, the welcome flow's pace, the sheet's density, the narrow layout.
Not established by anything here: how it feels with real listings, a real screen reader, real devices, or real students.
