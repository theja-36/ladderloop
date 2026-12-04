import { useLingui } from "@lingui/react";
import { Trans } from "@lingui/react/macro";
import { hasVerifiedJobCoverage } from "@reactive-resume/schema/markets";
import { APP_NAME as appName } from "@reactive-resume/utils/brand";
import { countryName } from "@reactive-resume/utils/region";

/**
 * Says plainly which chosen countries have no connected job source. Today that is every country: nothing is shown as
 * "covered" until a source integration has been verified (docs/region-support.md), and no jobs are made up to look
 * supported. Pasting or typing a job works in every country.
 */
export function CoverageNote({ countries, className }: { countries: readonly string[]; className?: string }) {
	const { i18n } = useLingui();
	const uncovered = countries.filter((code) => !hasVerifiedJobCoverage(code));
	if (uncovered.length === 0) return null;
	const names = new Intl.ListFormat(i18n.locale, { style: "long", type: "conjunction" }).format(
		uncovered.map((code) => countryName(code, i18n.locale)),
	);
	return (
		<p
			role="note"
			data-testid="coverage-note"
			className={className ? `text-xs/4 text-ink-3 ${className}` : "text-xs/4 text-ink-3"}
		>
			<Trans>
				No job feed is connected for {names} yet, so {appName} doesn't list jobs there. Paste or type a job to save it:
				resumes, applications and follow-ups work the same.
			</Trans>
		</p>
	);
}
