# Audit: OpenApply-master

Verdict: **Reference only.** MIT; a Firebase/Vue architecture that conflicts with our relational, server-authorized design, and the hosted service has shut down.

| # | Field | Finding | Status |
|---|---|---|---|
| 1 | Path / origin | `OpenApply-master/`, no Git metadata. README clone URL `github.com/SergeyKhval/OpenApply`. | V |
| 2 | Verified purpose | An AI-powered job-search assistant: paste a job link, track applications, resume-vs-JD match, AI resume reviews, tailored cover letters, interviews/contacts, CSV import. README: **"OpenApply is no longer hosted. openapply.app has been shut down"**; self-hostable. | V |
| 3 | Stack | pnpm monorepo: Vue 3 SPA (`spa`), Astro marketing site (`astro`), Firebase Cloud Functions in TypeScript (`functions`), browser extension (`extension`), shared package; Firebase Auth, Firestore, Storage; Stripe; Vercel config. | V |
| 4 | Main modules / paths | `functions/src/{createTailoredResume,generateCoverLetter,importResume,matchResumeTool,jobApplications,jobs,jobSignals,jobReports,deleteAccount,createStripeCheckoutSession,createBillingPortalSession,emails}`, `firestore.rules`, `storage.rules`, `firestore-tests`. | V |
| 5 | Real vs placeholder | Substantial: 431 non-test source files, 164 test files; TODO 3. | V |
| 6 | Auth / authorization | Firebase Auth with email codes; **authorization is Firestore security rules** (213 lines): owner checks `request.auth.uid == resource.data.userId` (`firestore.rules:14-31`), an admin flag, and a validator for built resumes (`isValidBuiltResume`). Rules have a dedicated test project (`firestore-tests`). Rate-limit collections exist (`jobRateLimits`, `tailorRateLimits`, `signInCodeLimits`). | V |
| 7 | Data model | Firestore collections: `jobApplications`, `jobs`, `jobSignals`(+Private), `tailoredResumes`, `coverLetters`, `interviews`, `resumeJobMatches`, `billingProfile`, `toolUsage`, `linkedinToolUsage`, `promptTemplates`, `emailTemplates`, `signalDisputes`, … | V |
| 8 | External integrations | Gemini, Stripe, Firebase, PostHog, LinkedIn (extension), Hacker News/Reddit signals, Greenhouse/Lever boards. | V |
| 9 | AI providers | Gemini (`gemini-3.5-flash` in function tests). | V |
| 10 | Resume | Import (PDF/DOCX with `pdf-parse`/`docx`), AI tailoring into a "built resume", match scoring against a JD. | P |
| 11 | Discovery / application | Job import from links; no auto-apply. | P |
| 12 | Tracking | Applications with status, interviews, contacts, job signals, reports. | V |
| 13 | Tests / build | 164 test files (Vitest, Firestore rules tests); CI `pr-checks.yml`. **Not run.** | N |
| 14 | Deployment | Firebase + Vercel; a Firebase project is required to run. | V |
| 15 | Maintenance | The hosted service shut down; code left public. | V |
| 16 | Security / privacy | Rules-only authorization is hard to audit and couples tightly to Firebase; PostHog analytics. | P |
| 17 | Licence | MIT (`LICENSE`, "Copyright (c) 2025 OpenApply"; every `package.json` MIT). | V |
| 18 | Exact reusable files | None. Ideas: rate-limit documents per tool (`tailorRateLimits`, `jobRateLimits`), per-tool usage counters (`toolUsage`), account deletion function. | P |
| 19 | Integration effort / coupling | Very high (Firebase). | — |
| 20 | Recommendation | **Reference only.** | — |
