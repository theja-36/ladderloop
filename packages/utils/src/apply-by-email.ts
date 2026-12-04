/**
 * Finds the address a posting asks applications to be emailed to (D-084), and only when it is clearly the employer's.
 *
 * An address counts only when the posting says to apply or send a CV to it (or the apply link is a `mailto:`), its
 * domain is not a free-mail provider (a classic sign of a fake posting), and the domain belongs to the employer: it is
 * the listing's own site, or it carries the employer's name. Anything doubtful is null, and the person applies as
 * usual. Pure: the same posting always gives the same answer.
 */
const FREE_MAIL = new Set([
	"gmail.com",
	"googlemail.com",
	"yahoo.com",
	"yahoo.co.uk",
	"ymail.com",
	"outlook.com",
	"hotmail.com",
	"hotmail.co.uk",
	"live.com",
	"msn.com",
	"aol.com",
	"icloud.com",
	"me.com",
	"proton.me",
	"protonmail.com",
	"gmx.com",
	"gmx.de",
	"mail.com",
	"mail.ru",
	"yandex.com",
	"yandex.ru",
	"qq.com",
	"163.com",
	"rediffmail.com",
	"zoho.com",
]);

const EMAIL = /[a-z0-9._%+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+/gi;
/** Words that ask for an application by email, followed closely by the address. */
const CUE =
	/\b(?:apply|applications?|send|email|e-mail|mail|submit|forward)\b[^.\n]{0,80}?\b(?:cv|resume|résumé|application|applications|cover letter|by email|via email|to)\b/gi;
const LEGAL = new Set([
	"ltd",
	"limited",
	"inc",
	"llc",
	"llp",
	"plc",
	"gmbh",
	"ag",
	"bv",
	"sa",
	"co",
	"corp",
	"the",
	"and",
]);

const registrable = (host: string) => {
	const parts = host
		.toLowerCase()
		.replace(/^www\./, "")
		.split(".");
	// "jobs.northwind.co.uk" -> "northwind.co.uk"; "careers.northwind.com" -> "northwind.com"
	const twoLevel = parts.length >= 3 && parts.at(-2)?.length !== undefined && (parts.at(-2) ?? "").length <= 3;
	return parts.slice(twoLevel ? -3 : -2).join(".");
};

const hostOf = (url: string | null | undefined) => {
	if (!url) return null;
	try {
		return new URL(url).hostname;
	} catch {
		return null;
	}
};

const nameWords = (company: string) =>
	company
		.toLowerCase()
		.normalize("NFKD")
		.replaceAll(/\p{M}/gu, "")
		.split(/[^a-z0-9]+/)
		.filter((word) => word.length >= 3 && !LEGAL.has(word));

export function belongsToEmployer(domain: string, input: { company: string; listingUrl?: string | null }) {
	const own = registrable(domain);
	const listingHost = hostOf(input.listingUrl);
	if (listingHost && registrable(listingHost) === own) return true;
	const label = own.split(".")[0] ?? "";
	return nameWords(input.company).some((word) => label.includes(word));
}

export type ApplyByEmail = { address: string; reason: "mailto" | "posting" };

export function applyByEmail(input: {
	description: string;
	company: string;
	listingUrl?: string | null;
	applyUrl?: string | null;
}): ApplyByEmail | null {
	const accept = (raw: string, reason: ApplyByEmail["reason"]): ApplyByEmail | null => {
		const address = raw
			.trim()
			.toLowerCase()
			.replace(/[.,;:)]+$/, "");
		const domain = address.split("@")[1] ?? "";
		if (!domain || FREE_MAIL.has(domain)) return null;
		if (!belongsToEmployer(domain, input)) return null;
		return { address, reason };
	};

	if (input.applyUrl?.toLowerCase().startsWith("mailto:")) {
		const raw = decodeURIComponent(input.applyUrl.slice("mailto:".length).split("?")[0] ?? "");
		const found = accept(raw, "mailto");
		if (found) return found;
	}

	const text = input.description.slice(0, 60_000);
	for (const cue of text.matchAll(CUE)) {
		const after = text.slice(cue.index, cue.index + cue[0].length + 120);
		for (const email of after.matchAll(EMAIL)) {
			const found = accept(email[0], "posting");
			if (found) return found;
		}
	}
	return null;
}
