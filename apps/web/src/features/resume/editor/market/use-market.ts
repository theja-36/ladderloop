import type { MarketFinding } from "@reactive-resume/resume/market-check";
import type { ResumeData } from "@reactive-resume/schema/resume/data";
import type { MarketSectionKey } from "@reactive-resume/schema/resume/market-profile";
import { useQuery } from "@tanstack/react-query";
import { useRouteContext } from "@tanstack/react-router";
import { useEffect, useMemo } from "react";
import { getResumeSectionTitle } from "@reactive-resume/pdf/section-title";
import { marketResumeCheck } from "@reactive-resume/resume/market-check";
import { useEditorStore } from "../store";
import { fitStatus } from "./market-logic";
import { useMarketStore } from "./market-store";
import { useResumeStore } from "@/features/resume/builder/draft";
import { orpc } from "@/libs/orpc/client";

export type MarketState = {
	/** The countries being checked: the ones picked in this visit, else the saved target countries. */
	countries: string[];
	/** The saved target countries are still loading. */
	loading: boolean;
	/** The saved target countries couldn't be read. Picking by hand still works. */
	savedFailed: boolean;
	/** The country the person says they live in. Only ever used to decide whether to ask about relocating. */
	residence: string | null;
	findings: MarketFinding[];
	fit: ReturnType<typeof fitStatus>;
};

/** What Check → Market reads: target countries (never residence), the engine's findings and the fit status. */
export function useMarket(data: ResumeData | undefined): MarketState {
	const resumeId = useResumeStore((state) => state.resume?.id ?? null);
	useEffect(() => useMarketStore.getState().bind(resumeId), [resumeId]);

	const picked = useMarketStore((state) => state.countries);
	const profile = useQuery(orpc.career.profile.queryOptions());
	const { session } = useRouteContext({ strict: false });
	const residence = session?.user.residenceCountry ?? null;
	const pageCount = useEditorStore((state) => state.fitRendered.pageCount);

	const saved = profile.data?.searchRegions;
	const countries = useMemo(() => (picked ?? saved ?? []).slice(0, 3), [picked, saved]);

	const findings = useMemo(
		() =>
			!data || countries.length === 0
				? []
				: marketResumeCheck(data, countries, {
						includeInfo: true,
						// Zero means no render yet; the authored page count is used until there is one.
						...(pageCount > 0 ? { renderedPageCount: pageCount } : {}),
						// The heading the page prints for a section with no title of its own, in the resume's language.
						defaultSectionTitle: (key: MarketSectionKey) => getResumeSectionTitle(data, key),
					}),
		[data, countries, pageCount],
	);

	return {
		countries,
		loading: picked === null && profile.isPending,
		savedFailed: picked === null && profile.isError,
		residence,
		findings,
		fit: fitStatus(findings, countries),
	};
}
