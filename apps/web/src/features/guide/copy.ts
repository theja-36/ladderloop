import type { GuideBasis, GuideFinding, GuideLevel } from "@reactive-resume/schema/guide";
import { t } from "@lingui/core/macro";
import { APP_NAME as appName } from "@reactive-resume/utils/brand";
import { isolate } from "@reactive-resume/utils/string";

/** One finding in words: what was noticed, and what the person might do about it. Never a decision for them. */
export function guideCopy(finding: GuideFinding, locale: string): { title: string; body: string } {
	const detail = finding.detail ?? "";
	const quoted = isolate(detail);
	const date = () =>
		new Intl.DateTimeFormat(locale, { day: "numeric", month: "long", timeZone: "UTC" }).format(
			new Date(`${detail}T00:00:00Z`),
		);
	switch (finding.rule) {
		case "deadline-passed": {
			const day = date();
			return {
				title: t`The deadline has passed`,
				body: t`It was ${day}. Check the posting before spending more time.`,
			};
		}
		case "deadline-soon": {
			const day = date();
			return { title: t`Due ${day}`, body: t`Leave time to check your documents before then.` };
		}
		case "listing-closed":
			return {
				title: t`This listing looks closed`,
				body: t`${quoted} no longer lists it. Open the employer's page to check.`,
			};
		case "listing-stale":
			return {
				title: t`Not checked recently`,
				body: t`${quoted} hasn't been read for two weeks or more, so the role may have changed or closed.`,
			};
		case "already-applied":
			return {
				title: t`You may have applied already`,
				body: t`Another application for this role at ${quoted} is marked as sent.`,
			};
		case "posting-text-missing":
			return {
				title: t`The posting text isn't saved`,
				body: t`Paste it into the details. Fit checks and wording warnings read from it, and postings disappear.`,
			};
		case "posting-link-missing":
			return { title: t`No link to the posting`, body: t`Add it so you can check the role is still open.` };
		case "fit-not-checked":
			return {
				title: t`Fit not checked`,
				body: t`A fit check shows which requirements your saved facts support, and which they don't.`,
			};
		case "fit-gaps":
			return {
				title: t`Requirements without evidence`,
				body: t`Your fit check found nothing supporting: ${quoted}. Add a fact if you have one. Don't claim what you haven't done.`,
			};
		case "sponsorship-denied":
			return {
				title: t`The posting appears to rule out sponsorship`,
				body: t`It says: “${quoted}” Read it yourself; ${appName} doesn't decide whether you're eligible.`,
			};
		case "sponsorship-stated":
			return {
				title: t`Sponsorship is mentioned`,
				body: t`It says: “${quoted}” That isn't a promise for this role or for you.`,
			};
		case "sponsorship-unknown":
			return {
				title: t`Sponsorship unknown`,
				body: t`No clear wording was found either way. Unknown isn't a no: check the posting or ask the employer.`,
			};
		case "resume-missing":
			return { title: t`No resume attached`, body: t`Choose the one you plan to send, so it's kept with this job.` };
		case "resume-contact-missing":
			return {
				title: detail.includes("email") ? t`Your resume has no email address` : t`Your resume has no phone number`,
				body: detail.includes("email")
					? t`The employer may have no way to answer you. Add it in the resume.`
					: t`Add one if you want to be called.`,
			};
		case "resume-placeholder":
			return { title: t`Unfinished text in your resume`, body: t`Found “${quoted}”. Replace or remove it.` };
		case "letter-placeholder":
			return { title: t`Unfinished text in your letter`, body: t`Found “${quoted}”. Replace or remove it.` };
		case "letter-other-company":
			return {
				title: t`Your letter may be for another employer`,
				body: t`It names ${quoted} and not this one. Check it isn't a copy.`,
			};
		case "letter-company-missing":
			return {
				title: t`Your letter doesn't name the employer`,
				body: t`${quoted} isn't mentioned. That can be fine; check it reads as written for them.`,
			};
		case "answers-yourself":
			return {
				title: t`Answer eligibility questions yourself`,
				body: t`Work authorisation, sponsorship and declarations are never guessed. Check each answer on the employer's form.`,
			};
		case "setup-incomplete":
			return {
				title: t`Finish setting up your search`,
				body: t`Roles, places and needs decide what Discover shows you. Every question can be skipped.`,
			};
		case "no-resume":
			return { title: t`Add a resume`, body: t`Import the one you have, or start a blank one.` };
		case "no-saved-search":
			return {
				title: t`Save a search`,
				body: t`Keep filters you use often and see what's new. Alerts stay off unless you turn them on.`,
			};
		case "no-application":
			return {
				title: t`Save your first job`,
				body: t`Find one in Discover, or paste a link to one you found elsewhere.`,
			};
	}
}

export const guideLevelLabel = (level: GuideLevel) => ({ fix: t`Fix`, check: t`Check`, note: t`Note` })[level];

export const guideBasisLabel = (basis: GuideBasis) =>
	({
		"your-application": t`From this application`,
		"your-resume": t`From the attached resume`,
		"your-letter": t`From the attached letter`,
		"your-profile": t`From your search setup`,
		"your-fit-check": t`From your fit check`,
		"the-posting": t`From the posting`,
		"the-listing": t`From the job source`,
		"your-account": t`From your account`,
	})[basis];
