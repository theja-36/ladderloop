import { t } from "@lingui/core/macro";
import { useLingui } from "@lingui/react";
import { Trans } from "@lingui/react/macro";
import { useQuery } from "@tanstack/react-query";
import { rowsToCsv } from "@reactive-resume/schema/applications/csv";
import { Button } from "@reactive-resume/ui/components/button";
import { downloadWithAnchor } from "@reactive-resume/utils/file";
import { SettingsSection } from "../section";
import { aiActionLabel } from "@/features/ai/usage";
import { orpc } from "@/libs/orpc/client";

/** What AI requests are estimated to have cost, month by month. Nothing shows until a request has been made. */
export function AiCostsSection() {
	const { i18n } = useLingui();
	const query = useQuery(orpc.ai.routing.costs.queryOptions({ input: {} }));
	const title = <Trans>AI cost, last six months</Trans>;
	if (query.isError)
		return (
			<SettingsSection title={title} id="ai-costs">
				<p role="alert" className="text-sm text-danger-text">
					<Trans>The cost report couldn't be loaded.</Trans>
				</p>
			</SettingsSection>
		);
	if (!query.data) return null;
	const rows = query.data;
	const dollars = (micros: number) => i18n.number(micros / 1_000_000, { style: "currency", currency: "USD" });
	const months = [...new Set(rows.map((row) => row.month))];

	const download = () => {
		const csv = rowsToCsv(
			[
				"month",
				"feature",
				"provider",
				"model",
				"local",
				"requests",
				"input_tokens",
				"output_tokens",
				"estimated_usd",
				"requests_without_price",
			],
			rows.map((row) => [
				row.month,
				row.action,
				row.provider,
				row.model,
				row.isLocal ? "yes" : "no",
				String(row.requests),
				String(row.inputTokens),
				String(row.outputTokens),
				(row.costMicros / 1_000_000).toFixed(6),
				String(row.unpriced),
			]),
		);
		downloadWithAnchor(new Blob([csv], { type: "text/csv" }), "ai-cost.csv");
	};

	return (
		<SettingsSection title={title} id="ai-costs">
			<p className="pb-2 text-[13px]/[18px] text-ink-3">
				<Trans>
					Estimated from this server's price list, not a bill. Months are counted in UTC. Local requests have no
					estimate.
				</Trans>
			</p>
			{rows.length === 0 ? (
				<p className="py-3 text-[13px]/[18px] text-ink-3">
					<Trans>No AI request has been made, so there is nothing to cost.</Trans>
				</p>
			) : (
				<>
					{months.map((month) => {
						const inMonth = rows.filter((row) => row.month === month);
						const name = i18n.date(new Date(`${month}-15T12:00:00Z`), {
							month: "long",
							year: "numeric",
							timeZone: "UTC",
						});
						const total = dollars(inMonth.reduce((sum, row) => sum + row.costMicros, 0));
						const unpriced = inMonth.reduce((sum, row) => sum + row.unpriced, 0);
						return (
							<details key={month} className="border-b border-line py-2.5 text-[13px]/[18px]">
								<summary className="cursor-pointer font-medium text-ink">
									{name} · {total}
									{unpriced > 0 && (
										<span className="font-normal text-warn-text">
											{" "}
											<Trans>(plus {unpriced} without a price)</Trans>
										</span>
									)}
								</summary>
								<ul className="grid gap-2 pt-3">
									{inMonth.map((row) => (
										<li key={`${row.action}:${row.provider}:${row.model}:${row.isLocal}`} className="grid">
											<span className="text-ink">
												{aiActionLabel(row.action)} ·{" "}
												<span className="font-mono [overflow-wrap:anywhere]">{row.model}</span>
											</span>
											<span className="text-ink-3">
												<Trans>
													{row.requests} requests · {row.inputTokens} tokens in, {row.outputTokens} out
												</Trans>{" "}
												· {row.isLocal ? t`local` : dollars(row.costMicros)}
											</span>
										</li>
									))}
								</ul>
							</details>
						);
					})}
					<Button variant="secondary" className="mt-3 w-fit" onClick={download}>
						<Trans>Download as CSV</Trans>
					</Button>
				</>
			)}
		</SettingsSection>
	);
}
