import { careerService } from "../career/service";

/**
 * The countries a search should target: exactly the target employment countries the user chose (career profile
 * `searchRegions`). Unset or `[]` targets no country. They are never inferred from a time zone, locale or country of
 * residence (docs/decisions.md D-009).
 */
export function resolveRegions(stored: string[] | null | undefined): string[] {
	return stored ?? [];
}

/** A user's target countries and preferred locations, from one profile read. */
export async function searchScope(userId: string): Promise<{ regions: string[]; locations: string[] }> {
	const profile = await careerService.profile(userId);
	return { regions: resolveRegions(profile.searchRegions), locations: profile.locations };
}
