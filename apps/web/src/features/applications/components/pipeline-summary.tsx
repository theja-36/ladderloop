import type { ApplicationSummary } from "../types";
import { t } from "@lingui/core/macro";
import { useLingui } from "@lingui/react";
import { Plural, Trans } from "@lingui/react/macro";
import { getStageColor, getStageLabel, PIPELINE } from "../stages";

/**
 * The pipeline at a glance: how many applications sit at each stage, drawn as proportional bars. These are the person's
 * own records counted as they are; nothing is predicted, ranked or compared with other people.
 */
export function PipelineSummary({
	applications,
	owedCount,
}: {
	applications: ApplicationSummary[];
	owedCount: number;
}) {
	const { i18n } = useLingui();
	const counts = PIPELINE.map((status) => ({
		status,
		count: applications.filter((application) => application.status === status).length,
	}));
	const closed = applications.filter((application) => application.status === "closed").length;
	const peak = Math.max(1, ...counts.map((entry) => entry.count));
	return (
		<section aria-label={t`Pipeline`} className="pt-5">
			<ol className="grid grid-cols-5 gap-1.5 sm:gap-3">
				{counts.map(({ status, count }) => (
					<li
						key={status}
						className="grid gap-2 rounded-lg border border-line bg-raised px-1.5 py-2.5 sm:px-3.5 sm:py-3"
					>
						<span className="flex items-center gap-1.5 text-[10.5px]/[14px] font-medium text-ink-2 sm:text-[13px]/[18px]">
							<span
								aria-hidden="true"
								className="hidden size-2 shrink-0 rounded-full sm:block"
								style={{ background: getStageColor(status) }}
							/>
							<span className="sm:truncate">{getStageLabel(status)}</span>
						</span>
						<span className="t-big-number text-ink max-sm:text-2xl">{i18n.number(count)}</span>
						<span aria-hidden="true" className="h-1 overflow-hidden rounded-full bg-sunken">
							<span
								className="block h-full rounded-full transition-[width] duration-(--d2)"
								style={{ width: `${(count / peak) * 100}%`, background: getStageColor(status) }}
							/>
						</span>
					</li>
				))}
			</ol>
			<p className="pt-2.5 text-[13px]/[18px] text-ink-3">
				{owedCount > 0 ? (
					<Plural value={owedCount} one="# application needs you." other="# applications need you." />
				) : (
					<Trans>Nothing is waiting on you.</Trans>
				)}
				{closed > 0 && (
					<>
						{" "}
						<Plural value={closed} one="# closed." other="# closed." />
					</>
				)}{" "}
				<Trans>Counts are your own records, not predictions.</Trans>
			</p>
		</section>
	);
}
