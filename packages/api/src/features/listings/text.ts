import { createHash } from "node:crypto";

const ENTITIES: Record<string, string> = {
	amp: "&",
	lt: "<",
	gt: ">",
	quot: '"',
	apos: "'",
	nbsp: " ",
	ndash: "–",
	mdash: "—",
	rsquo: "’",
	lsquo: "‘",
	ldquo: "“",
	rdquo: "”",
	hellip: "…",
};

function decodeEntities(input: string): string {
	return input.replaceAll(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, body: string) => {
		if (body.startsWith("#x") || body.startsWith("#X")) {
			const code = Number.parseInt(body.slice(2), 16);
			return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : whole;
		}
		if (body.startsWith("#")) {
			const code = Number.parseInt(body.slice(1), 10);
			return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : whole;
		}
		return ENTITIES[body.toLowerCase()] ?? whole;
	});
}

/**
 * Turns an HTML job description into plain text. The result is stored and shown as text only; tags are removed, not
 * sanitised for rendering, so script or markup in a posting can never run. Vendors sometimes send the HTML
 * entity-escaped, so entities are decoded once before the tags are removed.
 */
export function htmlToPlainText(html: string, max = 60_000): string {
	const decoded = /&lt;\s*\/?[a-z]/i.test(html) ? decodeEntities(html) : html;
	const withBreaks = decoded
		.replaceAll(/<\s*(script|style)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, " ")
		.replaceAll(/<\s*br\s*\/?\s*>/gi, "\n")
		.replaceAll(/<\s*\/\s*(p|div|h[1-6]|ul|ol|tr)\s*>/gi, "\n\n")
		.replaceAll(/<\s*li[^>]*>/gi, "\n- ")
		.replaceAll(/<[^>]*>/g, " ");
	return decodeEntities(withBreaks)
		.replaceAll(/\r/g, "")
		.replaceAll(/[ \t\f\v]+/g, " ")
		.replaceAll(/ *\n */g, "\n")
		.replaceAll(/\n{3,}/g, "\n\n")
		.trim()
		.slice(0, max);
}

const LEGAL_SUFFIX =
	/\b(inc|incorporated|ltd|limited|llc|plc|gmbh|ag|bv|b\.v|sa|s\.a|pty|co|corp|corporation|company)\b\.?/gi;

/** Lower case, accents and punctuation removed, legal suffixes dropped. Equality of this form is the only exact match. */
export function normalizeName(input: string): string {
	return input
		.normalize("NFKD")
		.replaceAll(/\p{M}/gu, "")
		.toLowerCase()
		.replaceAll("&", " and ")
		.replaceAll(LEGAL_SUFFIX, " ")
		.replaceAll(/[^a-z0-9]+/g, " ")
		.trim()
		.replaceAll(/\s+/g, " ");
}

export function dedupeKey(listing: { company: string; title: string; country: string | null; city: string | null }) {
	return [
		normalizeName(listing.company),
		normalizeName(listing.title),
		listing.country ?? "",
		normalizeName(listing.city ?? ""),
	].join("|");
}

/** Stable hash of the fields a change would matter for; used to tell "checked again" from "changed". */
export function contentHash(parts: unknown): string {
	return createHash("sha256").update(JSON.stringify(parts)).digest("hex").slice(0, 32);
}
