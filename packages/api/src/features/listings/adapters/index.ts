import type { AdapterId, SourceAdapter } from "./types";
import { adzuna } from "./adzuna";
import { apprenticeships } from "./apprenticeships";
import { arbeitnow } from "./arbeitnow";
import { ashby } from "./ashby";
import { greenhouse } from "./greenhouse";
import { himalayas } from "./himalayas";
import { jobicy } from "./jobicy";
import { jobtech } from "./jobtech";
import { jooble } from "./jooble";
import { leForem } from "./le-forem";
import { lever } from "./lever";
import { nav } from "./nav";
import { nhsJobs } from "./nhs-jobs";
import { personio } from "./personio";
import { recruitee } from "./recruitee";
import { reed } from "./reed";
import { smartrecruiters } from "./smartrecruiters";
import { usajobs } from "./usajobs";
import { workable } from "./workable";

export type NetworkAdapterId =
	| "greenhouse"
	| "lever"
	| "ashby"
	| "usajobs"
	| "himalayas"
	| "adzuna"
	| "reed"
	| "arbeitnow"
	| "jobicy"
	| "jobtech"
	| "recruitee"
	| "workable"
	| "apprenticeships"
	| "personio"
	| "smartrecruiters"
	| "nav"
	| "le-forem"
	| "nhs-jobs"
	| "jooble";

export const NETWORK_ADAPTERS: Record<NetworkAdapterId, SourceAdapter> = {
	greenhouse,
	lever,
	ashby,
	usajobs,
	himalayas,
	adzuna,
	reed,
	arbeitnow,
	jobicy,
	jobtech,
	recruitee,
	workable,
	apprenticeships,
	personio,
	smartrecruiters,
	nav,
	"le-forem": leForem,
	"nhs-jobs": nhsJobs,
	jooble,
};

export function getNetworkAdapter(id: string): SourceAdapter | null {
	return Object.hasOwn(NETWORK_ADAPTERS, id) ? NETWORK_ADAPTERS[id as NetworkAdapterId] : null;
}
export type { AdapterId, SourceAdapter };
