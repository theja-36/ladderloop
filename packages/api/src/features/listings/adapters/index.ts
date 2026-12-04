import type { AdapterId, SourceAdapter } from "./types";
import { adzuna } from "./adzuna";
import { arbeitnow } from "./arbeitnow";
import { ashby } from "./ashby";
import { greenhouse } from "./greenhouse";
import { himalayas } from "./himalayas";
import { lever } from "./lever";
import { reed } from "./reed";
import { usajobs } from "./usajobs";

export type NetworkAdapterId =
	| "greenhouse"
	| "lever"
	| "ashby"
	| "usajobs"
	| "himalayas"
	| "adzuna"
	| "reed"
	| "arbeitnow";

export const NETWORK_ADAPTERS: Record<NetworkAdapterId, SourceAdapter> = {
	greenhouse,
	lever,
	ashby,
	usajobs,
	himalayas,
	adzuna,
	reed,
	arbeitnow,
};

export function getNetworkAdapter(id: string): SourceAdapter | null {
	return Object.hasOwn(NETWORK_ADAPTERS, id) ? NETWORK_ADAPTERS[id as NetworkAdapterId] : null;
}
export type { AdapterId, SourceAdapter };
