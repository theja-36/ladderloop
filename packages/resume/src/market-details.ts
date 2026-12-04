import type { ResumeData } from "@reactive-resume/schema/resume/data";
import type { ConventionLevel } from "@reactive-resume/schema/resume/market-profile";
import { marketResumeProfileFor } from "@reactive-resume/schema/resume/market-profile";
import { normalizeTargets, placeName } from "./market-utils";
import { blockText } from "./proposals";

export type DetailPromptTopic =
	| "relocation"
	| "work-authorization"
	| "availability"
	| "phone-country-code"
	| "languages"
	| "extra";

/**
 * An optional question about something worth stating in a target country. It is only ever a prompt: there is no
 * value, nothing is filled in, it never changes the resume, and answering "no" or ignoring it is always fine.
 */
export type DetailPrompt = {
	id: string;
	topic: DetailPromptTopic;
	/** The target country it is for. */
	market: string;
	/** Why it's shown: for the target alone, or because the target is not where the person says they live now. */
	reason: "target" | "target-differs-from-residence" | "residence-unknown";
	level: ConventionLevel | "sometimes" | "uncommon";
	/** The question, in plain words. */
	question: string;
	/** What to keep in mind. Always says to write only what is true and that leaving it out is fine. */
	guidance: string;
	/** A shape the person can fill, with placeholders in brackets. It is never a suggested value. */
	template?: string;
	/** Already covered by the resume's own text, so it can be shown as done. */
	alreadyOnResume: boolean;
	neverAutoFilled: true;
	safeToLeaveBlank: true;
};

export type DetailPromptInput = {
	targetCountries: readonly string[];
	/** The person's country of residence setting (D-009), if they set one. Never inferred from anything. */
	residenceCountry?: string | null | undefined;
	/** The resume, only to avoid asking about what it already says. */
	resume?: ResumeData | undefined;
};

const TRUE_ONLY = "Write only what is true, and leave it out if you're unsure.";

function resumeText(resume: ResumeData | undefined): string {
	if (!resume) return "";
	const parts = [resume.basics.headline, resume.basics.location, blockText(resume.summary.content)];
	for (const field of resume.basics.customFields) parts.push(field.text);
	return parts.join("\n").toLowerCase();
}

/**
 * Details worth thinking about for each target country, as optional prompts. Nothing is inferred: not from
 * nationality, not from where the person lives, not from the countries they target (D-009). Residence only decides
 * whether to ask about relocating, and when it's unset the question is worded to hold either way.
 */
export function marketDetailPrompts(input: DetailPromptInput): DetailPrompt[] {
	const residence = input.residenceCountry?.trim().toUpperCase() || undefined;
	const text = resumeText(input.resume);
	const prompts: DetailPrompt[] = [];

	for (const market of normalizeTargets(input.targetCountries)) {
		const profile = marketResumeProfileFor(market);
		if (!profile) continue;
		const place = placeName(market);
		const differs = residence !== undefined && residence !== market;
		const reason = residence === undefined ? "residence-unknown" : differs ? "target-differs-from-residence" : "target";
		const base = { market, neverAutoFilled: true as const, safeToLeaveBlank: true as const };

		if (residence === undefined || differs)
			prompts.push({
				...base,
				id: `${market}:relocation`,
				topic: "relocation",
				reason,
				level: "optional",
				question: `If you don't already live in ${place}, would you like to say whether you're planning or open to a move there?`,
				guidance: `${TRUE_ONLY} This is your choice; the product never adds it for you.`,
				template: `[Open to relocating to ${place} / planning to move in [month, year]]`,
				alreadyOnResume: /relocat|willing to move|open to move/.test(text),
			});

		const authorization = profile.workAuthorization;
		prompts.push({
			...base,
			id: `${market}:work-authorization`,
			topic: "work-authorization",
			reason,
			level: authorization,
			question:
				authorization === "common"
					? `A work-authorization or permit line is common on resumes in ${place}. Would you like to add one?`
					: authorization === "sometimes"
						? `Some people in ${place} state their work-authorization status, though application forms usually ask for it. Would you like to?`
						: `A work-authorization line is rarely on resumes in ${place}; forms ask for it. You can skip this.`,
			guidance: `${TRUE_ONLY} Only you know your status: it is never guessed from your nationality, where you live or where you're applying, and it isn't promised or checked.`,
			template: "[the status you hold, or the status you are applying for]",
			alreadyOnResume: /work authori[sz]ation|right to work|visa|work permit|citizen|permanent resident/.test(text),
		});

		if (profile.availability === "common")
			prompts.push({
				...base,
				id: `${market}:availability`,
				topic: "availability",
				reason,
				level: profile.availability,
				question: `A notice period or earliest start date is common in ${place}. Would you like to state yours?`,
				guidance: `${TRUE_ONLY} If it depends on an offer, say that instead.`,
				template: "[Available from [date] / notice period [length]]",
				alreadyOnResume: /notice period|available from|earliest start|availability/.test(text),
			});

		const phone = input.resume?.basics.phone.trim();
		if (differs || (phone !== undefined && phone !== "" && !phone.startsWith("+")))
			prompts.push({
				...base,
				id: `${market}:phone-country-code`,
				topic: "phone-country-code",
				reason: differs ? "target-differs-from-residence" : reason,
				level: "optional",
				question: `Employers in ${place} may call from abroad. Does your phone number include the country code?`,
				guidance: "Use the number you actually answer, written with the + and country code.",
				template: "+[country code] [number]",
				alreadyOnResume: phone !== undefined && phone.startsWith("+"),
			});

		if (profile.sections.prominent.includes("languages"))
			prompts.push({
				...base,
				id: `${market}:languages`,
				topic: "languages",
				reason,
				level: "common",
				question: `Readers in ${place} look at languages early. Which languages do you speak, and at what level?`,
				guidance: `${TRUE_ONLY} A level scale such as CEFR (A1 to C2) is widely understood.`,
				template: "[language] ([level])",
				alreadyOnResume: input.resume ? input.resume.sections.languages.items.some((item) => !item.hidden) : false,
			});

		for (const extra of profile.extras) {
			if (extra.level === "discouraged") continue;
			prompts.push({
				...base,
				id: `${market}:extra:${extra.id}`,
				topic: "extra",
				reason,
				level: extra.level,
				question: `${extra.label}: ${extra.detail}`,
				guidance: `This is a habit in ${place}, not a requirement. ${TRUE_ONLY} The product never writes it for you.`,
				alreadyOnResume: false,
			});
		}
	}
	return prompts;
}
