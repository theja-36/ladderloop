import type { MarketState } from "./use-market";
import { i18n } from "@lingui/core";
import { t } from "@lingui/core/macro";
import { Plural, Trans } from "@lingui/react/macro";
import { marketResumeProfileFor } from "@reactive-resume/schema/resume/market-profile";
import { Badge } from "@reactive-resume/ui/components/badge";
import { Icon } from "@reactive-resume/ui/components/icon";
import { countryName } from "@reactive-resume/utils/region";
import { fitStatus } from "./market-logic";

type MarketFitChipProps = { market: MarketState; onOpen: () => void };

/**
 * "Fits Germany": the paper size, date style and length the page has, against what readers in the chosen countries
 * usually expect. It says only that, never that the resume will be accepted; it opens Check → Market for the detail.
 */
export function MarketFitChip({ market, onOpen }: MarketFitChipProps) {
	// A country with no conventions on file is left out, so the chip never claims a fit it didn't check.
	const known = market.countries.filter((code) => marketResumeProfileFor(code));
	if (market.loading || known.length === 0) return null;
	const places = known.map((code) => countryName(code, i18n.locale)).join(", ");
	const status = fitStatus(market.findings, known);

	return (
		<button
			type="button"
			onClick={onOpen}
			data-market-fit={status.kind}
			title={t`Paper size, date style and length, checked against what readers there usually expect. Open the Market tab for details.`}
			className="touch-target w-fit max-w-full rounded-sm text-start"
		>
			{status.kind === "fits" ? (
				<Badge variant="accent" className="h-auto min-h-6 max-w-full py-0.5 whitespace-normal">
					<Icon name="check-circle" size={14} />
					<Trans>Fits {places}</Trans>
				</Badge>
			) : (
				<Badge variant="warn" className="h-auto min-h-6 max-w-full py-0.5 whitespace-normal">
					<Icon name="warning-circle" size={14} />
					<Plural value={status.count} one={`# difference for ${places}`} other={`# differences for ${places}`} />
				</Badge>
			)}
		</button>
	);
}
