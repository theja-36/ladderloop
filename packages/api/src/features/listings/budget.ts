/**
 * Per-host request budgets. Several boards can share one host (every Greenhouse board is on one API host), so the
 * limit is on the host, not the board: at most `maxPerTick` reads of a host in one poll tick and at least
 * `minIntervalMs` between two requests to it. Defaults are deliberately slower than the one stated crawl delay we know
 * of (Lever's robots.txt asks for 1 s). Robots.txt is a crawler convention, not permission; these are courtesy limits.
 */

export type RequestPolicy = { maxPerTick: number; minIntervalMs: number };

const DEFAULT_POLICY: RequestPolicy = { maxPerTick: 2, minIntervalMs: 2000 };
const POLICIES: Record<string, RequestPolicy> = {
	// Rate limits are not stated by OPM and it may limit without notice: one read per tick, spaced out.
	usajobs: { maxPerTick: 1, minIntervalMs: 5000 },
	// One list read plus up to 20 detail calls for new postings; SmartRecruiters states 10 requests a second per credential.
	smartrecruiters: { maxPerTick: 21, minIntervalMs: 500 },
	// One feed page plus up to 20 ads; NAV states no rate limit.
	"nav-norway": { maxPerTick: 21, minIntervalMs: 500 },
	// Jooble's free tier is 100 requests a day per key: one read per tick, and boards should poll every few hours.
	jooble: { maxPerTick: 1, minIntervalMs: 5000 },
	// The open-data portal caps anonymous use per day across all users of it.
	"le-forem": { maxPerTick: 1, minIntervalMs: 5000 },
};

export const requestPolicyFor = (registryId: string): RequestPolicy => POLICIES[registryId] ?? DEFAULT_POLICY;

export type Sleep = (ms: number) => Promise<void>;
export const realSleep: Sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Tracks one tick. `acquire` returns false when the host's budget for this tick is spent, otherwise waits out the spacing. */
export function createHostGate(now: () => number, sleep: Sleep) {
	const counts = new Map<string, number>();
	const last = new Map<string, number>();
	return {
		async acquire(host: string, policy: RequestPolicy): Promise<boolean> {
			const used = counts.get(host) ?? 0;
			if (used >= policy.maxPerTick) return false;
			const previous = last.get(host);
			if (previous !== undefined) {
				const wait = previous + policy.minIntervalMs - now();
				if (wait > 0) await sleep(wait);
			}
			counts.set(host, used + 1);
			last.set(host, now());
			return true;
		},
	};
}
