# What runs on its own if this repository is pushed

Reviewed **2026-11-27**. The repository has no remote, so nothing runs today. This is what would happen on GitHub, from
the files, not from a run.

| Workflow                 | Starts on                             | Can it publish, deploy or send?                           |
| ------------------------ | ------------------------------------- | --------------------------------------------------------- |
| `ci.yml`                 | Pull request, push to `main`, by hand | No deploy or publish credential or step. Tests and builds |
| `autofix.yml`            | By hand only                          | No. Reports what would change                             |
| `issue-maintenance.yml`  | By hand only                          | When run by hand: comments on and closes inactive issues  |
| `docker-publish.yml`     | By hand only                          | When run by hand: publishes images and deploys            |
| `mobile-release.yml`     | By hand only                          | When run by hand: uploads to TestFlight and Google Play   |
| `mobile-android-apk.yml` | By hand only                          | When run by hand: creates a GitHub release with an APK    |

## What changed

- `autofix.yml` ran on every push and pull request and sent code changes to autofix.ci, which committed them back.
  The trigger and that step are removed.
- `issue-maintenance.yml` labelled new issues and, daily, commented on and closed inactive ones. Both triggers removed.
- `ci.yml`: removed the upload to an outside build cache and the identity token it needed; tool telemetry is off.
- `vercel.json`: `git.deploymentEnabled` is `false`, so connecting a Vercel project would not deploy on push.

## What `ci.yml` still does

It stores caches and browser test reports (synthetic data, kept 7 days) inside GitHub, and downloads dependencies,
browsers and the Vercel CLI to build locally with placeholder project values. Its deployment smoke test runs only when
started by hand with that box ticked.

## Outside these files

A push would still reach anything connected in a service's own dashboard, which no file here can see or stop:
Cloudflare Workers Builds (`wrangler.jsonc`), Crowdin's GitHub integration (`crowdin.yml`), or an installed GitHub app.
None is connected by this work. `.github/FUNDING.yml` still names the upstream author's sponsorship pages; it shows a
button and sends nothing.
