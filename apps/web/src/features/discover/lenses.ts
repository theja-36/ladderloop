import type { ListingQuery } from "@reactive-resume/schema/listings";
import { t } from "@lingui/core/macro";

/**
 * Quick views over the same search. A lens only sets a few criteria; it never hides how it narrowed the list, because
 * the active criteria are shown beside it. "Graduate" uses the experience level a person chose, not a guess about a
 * listing: a listing that doesn't state a level is kept or hidden by the unknowns choice, as for any filter.
 */
export type LensId = "all" | "new" | "internships" | "graduate" | "experienced" | "remote" | "closing";

export const LENS_IDS: LensId[] = ["all", "new", "internships", "graduate", "experienced", "remote", "closing"];

export const lensLabel = (id: LensId): string =>
	({
		all: t`All`,
		new: t`New`,
		internships: t`Internships`,
		graduate: t`Graduate & entry`,
		experienced: t`Experienced`,
		remote: t`Remote`,
		closing: t`Closing soon`,
	})[id];

export const lensQuery = (id: LensId, lastVisitAt: string | null): ListingQuery => {
	switch (id) {
		case "new": {
			return lastVisitAt ? { newSince: lastVisitAt } : {};
		}
		case "internships": {
			return { kind: "internship" };
		}
		case "graduate": {
			return { experienceLevel: "recent-graduate" };
		}
		case "experienced": {
			return { experienceLevel: "experienced" };
		}
		case "remote": {
			return { arrangements: ["remote"] };
		}
		case "closing": {
			return { deadlineWithinDays: 14 };
		}
		default: {
			return {};
		}
	}
};

/** Whether a lens can do anything yet. "New" needs a previous visit to measure from. */
export const lensAvailable = (id: LensId, lastVisitAt: string | null) => id !== "new" || lastVisitAt !== null;

/** The lens whose criteria the query currently holds, so the chip shows as selected. */
export function activeLens(query: ListingQuery, lastVisitAt: string | null): LensId {
	for (const id of LENS_IDS) {
		if (id === "all") continue;
		const lens = lensQuery(id, lastVisitAt);
		const keys = Object.keys(lens) as (keyof ListingQuery)[];
		if (keys.length > 0 && keys.every((key) => JSON.stringify(query[key]) === JSON.stringify(lens[key]))) return id;
	}
	return "all";
}
