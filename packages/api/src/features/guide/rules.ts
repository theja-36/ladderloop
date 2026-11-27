/**
 * The readiness rules: plain functions over what the person and the posting actually say. No model, no database.
 * A rule that cannot tell stays silent or says "unknown"; it never fills a gap with a guess.
 */
import type { GuideFinding, GuideRule } from "@reactive-resume/schema/guide";

export type ApplicationFacts = {
	status: "saved" | "applied" | "screening" | "interview" | "offer" | "closed";
	company: string;
	/** YYYY-MM-DD as stated, or null. */
	deadline: string | null;
	sourceUrl: string | null;
	postingText: string | null;
	/** Today in the person's time zone, YYYY-MM-DD. */
	today: string;
	/** Null when the application did not start from a listing. */
	listing: { closed: boolean; lastCheckedAt: Date; sourceLabel: string } | null;
	/** Sponsorship wording found in the listing or the saved posting text, each with the words that say it. */
	sponsorship: { state: "offers" | "denies"; quote: string }[];
	now: Date;
	/** Another application with the same company and role that was already sent. */
	alreadyApplied: boolean;
	/** Null when no fit check is saved. */
	fit: { missing: string[] } | null;
	/** The resume chosen for this application, as plain text, or null when none is. */
	resume: { text: string; email: string; phone: string } | null;
	letter: { text: string } | null;
	/** Names of the other companies the person is applying to. */
	otherCompanies: string[];
	sponsorshipNeed: "yes" | "no" | "unsure" | "prefer-not-to-say" | null;
};

const finding = (
	rule: GuideRule,
	level: GuideFinding["level"],
	basis: GuideFinding["basis"],
	target: GuideFinding["target"],
	detail: string | null = null,
): GuideFinding => ({ rule, level, basis, target, detail: detail?.slice(0, 400) ?? null });

// A bracketed slot such as "[Company name]", or filler. Whole words only, so "[Excel]" or "a todo app" don't count.
const PLACEHOLDERS = [
	/\[[^\]\n]{0,30}\b(?:your|insert|company|role|position|name|date|number|metric|x{1,3})\b[^\]\n]{0,30}\]/i,
	/\{\{[^{}\n]{1,40}\}\}/,
	/<[^<>\n]{0,20}\b(?:your|insert|company|role|position|name|date)\b[^<>\n]{0,20}>/i,
	/\bX{1,3}%|[$£€]X{1,3}\b|\bXX+(?=\s*(?:percent|years|users|customers)\b)/,
	/\blorem ipsum\b/i,
	/\b(?:TODO|TBD|FIXME)\b/,
];

export function findPlaceholder(text: string) {
	// Typed angle brackets are stored escaped in rich text.
	const typed = text.replaceAll("&lt;", "<").replaceAll("&gt;", ">");
	for (const pattern of PLACEHOLDERS) {
		const found = pattern.exec(typed);
		if (found) return found[0];
	}
	return null;
}

const escapeRegex = (value: string) => value.replaceAll(/[.*+?^${}()|[\]\\]/g, "\\$&");
const SUFFIX = /[\s,]+(inc|incorporated|llc|ltd|limited|plc|gmbh|pvt|private|co|corp|corporation|bv|ag)\.?$/i;
const shortName = (company: string) => company.trim().replace(SUFFIX, "").replace(SUFFIX, "").trim();

/** Whether a text names a company, as a whole word and ignoring legal endings. */
export function mentionsCompany(text: string, company: string) {
	const name = shortName(company);
	if (name.length < 2) return false;
	// Two-letter names ("EY", "HP") must match their case, or ordinary words would count.
	const flags = name.length === 2 ? "u" : "iu";
	return new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegex(name)}(?![\\p{L}\\p{N}])`, flags).test(text);
}

const STALE_AFTER_MS = 14 * 86_400_000;

const daysBetween = (from: string, to: string) =>
	Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);

const LEVEL_ORDER = { fix: 0, check: 1, note: 2 } as const;

/** Most urgent first. Only an application not yet sent has anything to get ready. */
export function applicationFindings(facts: ApplicationFacts): GuideFinding[] {
	if (facts.status !== "saved") return [];
	const out: GuideFinding[] = [];

	if (facts.listing?.closed)
		out.push(finding("listing-closed", "fix", "the-listing", "details", facts.listing.sourceLabel));
	else if (facts.listing && facts.now.getTime() - facts.listing.lastCheckedAt.getTime() > STALE_AFTER_MS)
		out.push(finding("listing-stale", "check", "the-listing", "details", facts.listing.sourceLabel));

	if (facts.deadline) {
		const days = daysBetween(facts.today, facts.deadline);
		if (days < 0) out.push(finding("deadline-passed", "fix", "your-application", "details", facts.deadline));
		else if (days <= 7) out.push(finding("deadline-soon", "check", "your-application", "apply", facts.deadline));
	}
	if (facts.alreadyApplied) out.push(finding("already-applied", "check", "your-application", "details", facts.company));

	if (!facts.sourceUrl) out.push(finding("posting-link-missing", "note", "your-application", "details"));
	if (!facts.postingText?.trim()) out.push(finding("posting-text-missing", "check", "your-application", "details"));
	else if (!facts.fit) out.push(finding("fit-not-checked", "check", "your-application", "fit"));
	if (facts.fit && facts.fit.missing.length > 0)
		out.push(finding("fit-gaps", "check", "your-fit-check", "fit", facts.fit.missing.slice(0, 3).join(" · ")));

	// Sponsorship: report what is said, never whether the person qualifies.
	if (facts.sponsorshipNeed === "yes" || facts.sponsorshipNeed === "unsure") {
		// A posting that says both is shown as a refusal first: the person should read the words either way.
		const denies = facts.sponsorship.find((entry) => entry.state === "denies");
		const offers = facts.sponsorship.find((entry) => entry.state === "offers");
		if (denies) out.push(finding("sponsorship-denied", "fix", "the-posting", "details", denies.quote));
		else if (offers) out.push(finding("sponsorship-stated", "note", "the-posting", "details", offers.quote));
		else out.push(finding("sponsorship-unknown", "check", "the-posting", "details"));
	}

	if (!facts.resume) out.push(finding("resume-missing", "fix", "your-application", "apply"));
	else {
		const missing = [facts.resume.email.trim() ? null : "email", facts.resume.phone.trim() ? null : "phone"].filter(
			Boolean,
		);
		if (missing.length)
			out.push(
				finding(
					"resume-contact-missing",
					missing.includes("email") ? "fix" : "note",
					"your-resume",
					"resume",
					missing.join(","),
				),
			);
		const placeholder = findPlaceholder(facts.resume.text);
		if (placeholder) out.push(finding("resume-placeholder", "fix", "your-resume", "resume", placeholder));
	}

	if (facts.letter) {
		const placeholder = findPlaceholder(facts.letter.text);
		if (placeholder) out.push(finding("letter-placeholder", "fix", "your-letter", "letter", placeholder));
		const named = mentionsCompany(facts.letter.text, facts.company);
		// Another employer's name in a letter that never names this one is the classic copy-and-send mistake.
		const other = facts.otherCompanies.find(
			(company) =>
				shortName(company).toLowerCase() !== shortName(facts.company).toLowerCase() &&
				mentionsCompany(facts.letter?.text ?? "", company),
		);
		if (other && !named) out.push(finding("letter-other-company", "fix", "your-letter", "letter", other));
		else if (!named && shortName(facts.company).length >= 2)
			out.push(finding("letter-company-missing", "check", "your-letter", "letter", facts.company));
	}

	out.push(finding("answers-yourself", "note", "your-application", "apply"));
	return out.sort((a, b) => LEVEL_ORDER[a.level] - LEVEL_ORDER[b.level]);
}

export type AccountFacts = {
	setupDone: boolean;
	hasResume: boolean;
	hasSavedSearch: boolean;
	hasApplication: boolean;
};

export function setupFindings(facts: AccountFacts): GuideFinding[] {
	const out: GuideFinding[] = [];
	if (!facts.setupDone) out.push(finding("setup-incomplete", "check", "your-profile", "setup"));
	if (!facts.hasResume) out.push(finding("no-resume", "check", "your-account", "documents"));
	if (!facts.hasApplication) out.push(finding("no-application", "note", "your-account", "discover"));
	else if (!facts.hasSavedSearch) out.push(finding("no-saved-search", "note", "your-account", "discover"));
	return out;
}
