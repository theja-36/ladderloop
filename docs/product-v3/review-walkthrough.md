# Product-v3 review walkthrough

http://localhost:3100, this machine only. Sign in as `demo@lol-review.test`, the account
`tooling/review/seed.mjs` creates (synthetic, local only); its password is in `~/.lol-review/demo-password`. Every record says SAMPLE or "(synthetic)".

If the app is not running:

```bash
bash tooling/review/start.sh && node tooling/review/seed.mjs
```

## Ten minutes, in order

| Step | Where                            | What to try                                                         | What it should not do                               |
| ---- | -------------------------------- | ------------------------------------------------------------------- | --------------------------------------------------- |
| 1    | Today                            | Read the suggested step, then "Needs you"                           | Invent a score                                      |
| 2    | Discover, then the Employers tab | Open an employer, Follow it, save a note, tag it a startup          | Claim a job count beyond the listings held          |
| 3    | Applications, Readiness tab      | Check the dates and the skill gap link                              | Suggest courses of its own                          |
| 4    | Applications, Email updates tab  | Confirm or correct the waiting suggestion; paste a message of yours | Ask for mailbox access; keep the pasted text        |
| 5    | Career, Project evidence tab     | Add a repository by typing; write a fact, then find it in Facts     | Read GitHub (switched off) or claim work experience |
| 6    | Career, Portfolio tab            | Preview, edit, download the HTML, print, delete                     | Publish anything                                    |
| 7    | Career, Outreach tab             | Fill the draft's slot, approve, copy; then "Don't write to them"    | Offer a way to send                                 |
| 8    | Settings, Plan                   | Read the credits and billing panels                                 | Show a price                                        |
| 9    | ⌘K                               | Type "Employers", "Readiness" or "Portfolio"                        |                                                     |
| 10   | Narrow the window to phone width | The tab bar and section tabs stay usable                            | Scroll sideways                                     |

Use a synthetic message in step 4. Anything you paste is processed by this local server only.

## Before and after

Start with the sheets in `screens/sheets`. The full sets are `screens/before` and `screens/after`, at desktop (1440),
tablet (834) and phone (390) widths, same file names. The new screens have no "before", and the phone "before" set is
partial (`screens/before/README.md`).

## Your calls

- Whether the new look reads as intended. Automated checks cannot judge that.
- The gates in `roadmap.md` and `../backlog.md` (P3-1 to P3-7).
