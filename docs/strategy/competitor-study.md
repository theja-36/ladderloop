# Competitor study

Evidence date **2026-11-27**. Data: [`competitors.json`](competitors.json) and [`competitors.csv`](competitors.csv).

## How deep this goes

| Set                     | Count       | What was done                                                                                |
| ----------------------- | ----------- | -------------------------------------------------------------------------------------------- |
| Page-level records      | 52 products | One or two official pages each, read by a fetch tool                                         |
| Attempted, not analysed | 25          | The site refused, timed out or did not render; the reason is recorded and it was not retried |
| Candidates not read     | 103         | Names only. Nothing is claimed about them                                                    |

- No product was signed up for, installed or used. "Deeply analysed" here means a page-level read, not product testing.
- The 40 to 60 target was met at page level (52). No larger number is claimed.
- The dataset has 54 rows: 52 products plus two "AI assistant" rows that look again at Rezi and Prentus.
- Prices, features and numbers are what the vendor's page said on the evidence date. Vendor figures (success rates,
  user counts, "x% rejected by software") are **unverified** and marked so per record.
- Strengths, weaknesses, risks and adopt/improve/avoid are our judgement.
- No text, assets or code were copied.

Page-level records by category: job boards and aggregators 16, ATS and resume 12, interview preparation 8, trackers 7,
autofill and auto-apply 7, sponsorship 2. UK, India, Europe and US products are all represented; India and the rest of
Europe are the thinnest, mostly because their sites refused automated reads.

## What the market does

**ATS and resume tools.** Most sell a single composite score and gate export. Several turn a short paid trial into a
renewing subscription (Resume.io, Resume Genius) or bill weekly (ResyMatch). Good patterns: per-change accept or reject
(Resume Worded), help next to the line being edited (Rezi), a non-renewing pass (Novoresume), a student discount
(Kickresume), a visible usage meter (SkillSyncer).

**lol's upstream.** Reactive Resume already gives away the builder, exports, a browser ATS check, cover letters, a
tracker, interview preparation and bring-your-own AI key (MIT). Charging for those alone is not a position.

**Trackers.** Capture-from-page extensions are normal (Huntr, Eztrackr). Some cap the person's own records. Trackr's
opening and closing windows for graduate programmes are the clearest idea lol lacks.

**Autofill and auto-apply.** Two different things. Simplify Copilot fills a form and the person submits: acceptable.
LazyApply, LoopCV, JobCopilot, AIApply, Wobo and similar autopilots submit or email without the person approving each
payload; some advertise avoiding blocks. lol will not do this.

**Job boards.** Several terms pages that were read ban scraping or republication (Welcome to the Jungle, Wellfound,
Handshake, Jooble). Remotive and Arbeitnow publish APIs with conditions (link back, attribution; Remotive also delays
listings and forbids using them to collect sign-ups). A reachable page is not permission.

**Interview preparation.** Posting-based questions and written feedback are useful. A distinct group sells covert help
during live interviews or assessments (Final Round AI, LockedIn AI, Interview Sidekick). Not a category lol enters.

**Sponsorship.** Interstride and MyVisaJobs surface employer sponsorship history. On the pages read, neither stated the
limits of that evidence beside it. lol's separate states (stated in posting, employer on a register, history, unknown)
are a real difference, but only once a real register is imported.

## Position

lol should not compete on building resumes or on volume of applications. The defensible set is:

1. **Honest discovery**: source, date checked, closed or stale, and what is not covered.
2. **Sponsorship evidence with limits stated**, never an eligibility answer.
3. **Guided readiness**: what is missing, why it matters, what to do next, all explainable.
4. **Truthful tailoring**: proposals accepted one by one, unsupported claims flagged.
5. **Privacy and cost control**: local model for routine work, paid model only where chosen, nothing logged.

Weak points against this: live listing coverage is **zero**, no real sponsor register is imported, and live model
quality is unmeasured. Until those change, the position is a design, not a demonstrated advantage.

## Adopt, improve, avoid

|         | Pattern                                              | Seen at                 | lol status                                                     |
| ------- | ---------------------------------------------------- | ----------------------- | -------------------------------------------------------------- |
| Adopt   | Save the posting from the page                       | Huntr, Eztrackr         | Built (capture helper), unpublished                            |
| Adopt   | Per-change approval                                  | Resume Worded           | Built                                                          |
| Adopt   | Impact-evidence check                                | ResyMatch               | Built (`NO_QUANTIFIED_IMPACT`)                                 |
| Adopt   | Application windows and re-open alerts               | Trackr                  | Missing; needs a lawful source of dates                        |
| Adopt   | Questions generated from the posting                 | Huru                    | Partly (preparation workspace); live model unmeasured          |
| Adopt   | Non-renewing pass, student price                     | Novoresume, Kickresume  | Owner pricing decision                                         |
| Improve | Autofill the person reviews and submits              | Simplify Copilot        | Not offered: the prototype was removed from the helper (D-049) |
| Improve | Visible usage and cost per action                    | SkillSyncer             | Request counts only; money not shown                           |
| Improve | Sponsorship history with its limits                  | MyVisaJobs, Interstride | Model built; no real register                                  |
| Avoid   | Unattended submit or email                           | autopilot tools         | Prohibited (D-003, D-008)                                      |
| Avoid   | Covert live-interview help                           | Final Round, LockedIn   | Prohibited                                                     |
| Avoid   | Auto-renewing trials, weekly billing, export paywall | several                 | Owner decision; recommend never                                |
| Avoid   | One composite score and outcome statistics           | many                    | lol makes no outcome claims                                    |

## Legal and policy risks to carry forward

- Scraping against terms, or republishing without a licence (source registry gates, D-020).
- Advertising block evasion, mass applying or harvested contacts (not offered).
- Presenting sponsorship history as availability or eligibility (wording rules and tests).
- Presenting statistics as proof that a product gets interviews (no such claims).
- Browser extensions that read third-party pages continuously (lol reads only the active tab on a click).
- Training on user data, or unclear retention of recordings (state it per provider).
