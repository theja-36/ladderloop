# Screen flows (v2)

Routes are under `/dashboard`. Old routes keep working or redirect.

## 1. Onboarding (`/dashboard/welcome`)

Entered automatically once for an account with no `onboarding.status`; re-enterable from Profile ("Review your search setup"). Nothing is required. Every step has **Skip** and **Back**; leaving mid-way saves what was answered.

| #   | Question                        | Controls                                                                | Stored as                                      | Notes                                                                                                                                                                                                                                                         |
| --- | ------------------------------- | ----------------------------------------------------------------------- | ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | What are you looking for?       | Jobs / Internships / Both                                               | `seeking`                                      |                                                                                                                                                                                                                                                               |
| 2   | Which roles or fields?          | Free text list + suggestions from existing role suggestions             | `targetRoles`, `sectors`                       |                                                                                                                                                                                                                                                               |
| 3   | Where are you in your career?   | Student / Recent graduate / Early career / Experienced                  | `experienceLevel`                              | Self-described, not inferred                                                                                                                                                                                                                                  |
| 4   | Where do you want to work?      | Up to 3 countries (existing), cities, radius                            | `searchRegions`, `cities`, `radiusKm`          | Separate from residence (D-019). No device or time-zone inference                                                                                                                                                                                             |
| 5   | How do you want to work?        | Remote / Hybrid / On-site / Any (multi)                                 | `arrangements`                                 | Existing `maxOfficeDays` offered as detail                                                                                                                                                                                                                    |
| 6   | Pay expectations                | Min and max, currency, period                                           | `salaryRange`                                  | "Prefer not to say" is allowed; currency is never converted                                                                                                                                                                                                   |
| 7   | Will you need work sponsorship? | Yes / No / Not sure / Prefer not to say                                 | `sponsorship.need`                             | Used only to surface evidence; never to decide eligibility                                                                                                                                                                                                    |
| 8   | Work authorization              | "Share" toggle, then free-text statements per country                   | `workAuthorization`                            | Off by default. Never inferred from nationality, residence or resume. Copy: "Only share what you want matched."                                                                                                                                               |
| 9   | Type and timing                 | Full-time / Part-time / Contract / Internship; start date; availability | `employmentTypes`, `startDate`, `availability` |                                                                                                                                                                                                                                                               |
| 10  | Your resume                     | Upload / Create new / Skip                                              | resume + facts review                          | Upload parses into a **review screen**: each detected field (name, contact, roles, dates, skills) is shown with a Confirm / Edit / Remove control; nothing is saved to the profile until confirmed. Nothing infers citizenship, visa status or qualifications |

Final screen: summary of choices with edit links, the unknowns policy ("When a job doesn't say its pay or arrangement: show it / hide it"), and **Go to Discover**. Copy states honestly what Discover shows today (see coverage).

## 2. Discover (`/dashboard/discover`)

Regions: header (search box, saved-search switcher, "New since you last visited N"), filters, list, detail. Tabs: **For you**, **Search**, **Saved**, **Dismissed**.

- **For you**: listings that satisfy the profile, each with named reasons. Unknowns follow `unknownsPolicy`.
- **Search**: free text plus all filters from the spec (roles, sector, country/city/radius, arrangement, experience, skills, type, pay range/currency/period, sponsorship evidence, posted within, deadline, internship duration/start, employer/source, exclusions). Active filters show as removable chips; "Save this search" asks for a name and notification frequency.
- **Listing detail**: title, company, place; published pay; Why matched / Gaps / Unknown; sponsorship evidence (four states, with the quote and the register date); applicant count or "Applicant count unavailable"; source, first seen, last checked, "Open original listing"; actions **Save**, **Dismiss**, **I already applied**, **Prepare application**.
- **Empty and degraded states**: no profile → prompt to finish onboarding; no live sources → plain explanation of coverage with link to Coverage; sample data → every row labelled.

## 3. Coverage (`/dashboard/profile/coverage`)

Sources and boards with last poll, status, count, next poll, paused; per market (US, UK, IN, AU, each individually configured European country) what is and is not available, including sponsorship evidence coverage. Operators see pause/resume controls; users see read-only status.

## 4. Prepare application (from a listing)

Listing → **Prepare application** → creates the tracked application (provenance = the listing) → workspace opens on **Fit**. A **Tailor** step shows requirements extracted from the posting, the matching confirmed facts, gaps (as questions to the user), proposed resume changes (each with the requirement it addresses and the supporting fact; accept/reject one by one; before/after), and a cover-letter draft with the same rules. Saving a sent version is immutable.

## 5. Approvals and follow-ups (`/dashboard/plan`)

Queue of items needing the user: confirm "I applied on the employer's site", approve a follow-up draft (recipient, text, send-on date), answer a sensitive question. Each card shows the exact payload; editing resets approval. Follow-ups never send automatically; the user copies or opens their own mail.

## 6. Profile (`/dashboard/profile`)

Preferences (edit any onboarding answer), confirmed facts, work-authorization sharing, **LinkedIn** (capability matrix, profile link, export import, consistency check, drafts), coverage, mode (Manual / Assisted / Authorized automation, the last disabled with its reason).

## 7. Cross-cutting

Keyboard: `/` focuses search, `j`/`k` move through the list, `s` saves, `x` dismisses (shown in the shortcuts sheet; all have visible buttons). Loading: skeletons. Errors: say what failed and what the user can do. Sample banner: "You are looking at sample listings made for review. They are not real jobs." appears at the top of Discover whenever any visible row is a sample.
