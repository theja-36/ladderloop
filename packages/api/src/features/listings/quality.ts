/**
 * Parse-quality checks (docs/product-v2/ingestion-architecture.md). A feed whose layout changed often still answers
 * 200 and parses to zero rows, which looks exactly like "no jobs". Without this, that read would be stored and, after
 * three of them, would close every open listing. A read that fails these checks is quarantined: nothing is stored.
 */

export type ReadQuality = {
	/** Entries the vendor sent; null when the container the adapter expects was not in the payload at all. */
	entries: number | null;
	/** Entries that became valid listings. */
	parsed: number;
};

export type QualityVerdict = { ok: true } | { ok: false; reason: QuarantineReason };
export type QuarantineReason = "unrecognised-shape" | "no-yield" | "low-yield";

/** Below this share of entries parsing into listings, the parser and the feed no longer agree. */
export const MIN_PARSE_YIELD = 0.5;
/** Too few entries to judge a ratio: one odd posting in three is not a broken feed. */
export const MIN_ENTRIES_FOR_RATIO = 4;

export function assessRead(quality: ReadQuality): QualityVerdict {
	if (quality.entries === null) return { ok: false, reason: "unrecognised-shape" };
	if (quality.entries === 0) return { ok: true };
	if (quality.parsed === 0) return { ok: false, reason: "no-yield" };
	if (quality.entries >= MIN_ENTRIES_FOR_RATIO && quality.parsed / quality.entries < MIN_PARSE_YIELD)
		return { ok: false, reason: "low-yield" };
	return { ok: true };
}
