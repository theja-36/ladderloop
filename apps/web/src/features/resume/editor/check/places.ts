import type { Passage, Proposal } from "@reactive-resume/resume/proposals";
import { additionAfter } from "@reactive-resume/resume/proposals";

/** Where a new bullet can go: an entry, with the last passage it already holds. */
export type Place = { key: string; label: string; passage: Passage; value: string };

/** One place per visible entry (or role), anchored on its last passage so the addition lands at the end. */
export function placesFor(passages: readonly Passage[], fieldValue: (passage: Passage) => string | undefined) {
	const places = new Map<string, Place>();
	for (const passage of passages) {
		const { sectionId, itemId, roleId } = passage.target;
		if (!itemId) continue;
		const value = fieldValue(passage);
		if (value === undefined) continue;
		const key = [sectionId, itemId, roleId ?? ""].join("|");
		// The location ends in "bullet 2" or "paragraph 1"; the entry is everything before it.
		const label = passage.location.split(" · ").slice(0, -1).join(" › ");
		places.set(key, { key, label, passage, value });
	}
	return [...places.values()];
}

/**
 * The person's own sentence, word for word, as a new line after an entry's last one. Nothing is rewritten, so nothing
 * can be claimed that they didn't say. `undefined` when the entry's text can't be placed into safely.
 */
export function factProposal(input: { factId: string; text: string; place: Place; why: string }): Proposal | undefined {
	const { factId, text, place, why } = input;
	const addition = additionAfter(place.value, place.passage.html, text);
	if (!addition) return undefined;
	return {
		// The wording is part of the id, so a decision on older wording never covers newer.
		id: `fact:${factId}:${place.passage.id}:${text}`,
		target: place.passage.target,
		location: place.label,
		before: addition.before,
		after: addition.after,
		why,
		status: "pending",
		source: "check",
		evidence: [{ kind: "fact", id: factId }],
	};
}
