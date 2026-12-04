import type { AutopilotSettings } from "@reactive-resume/schema/autopilot";
import { useLingui } from "@lingui/react";
import { Trans } from "@lingui/react/macro";
import { useQuery } from "@tanstack/react-query";
import { Badge } from "@reactive-resume/ui/components/badge";
import { SendingPanel } from "./sending-panel";
import { SectionHeading } from "@/components/calm/section-heading";
import { CareerLoadError, CareerLoading } from "@/features/career/load-state";
import { orpc } from "@/libs/orpc/client";

/** Applications autopilot sent by email (D-084), each with where it went, the follow-up and any reply. */
export function SentList() {
	const { i18n } = useLingui();
	const sent = useQuery(orpc.autopilot.sent.queryOptions({ input: {} }));
	const date = (iso: string) => new Date(iso).toLocaleDateString(i18n.locale, { day: "numeric", month: "short" });
	return (
		<>
			<SectionHeading id="autopilot-sent">
				<Trans>Sent for you</Trans>
			</SectionHeading>
			{sent.isPending ? (
				<CareerLoading />
			) : sent.isError ? (
				<CareerLoadError onRetry={() => void sent.refetch()} />
			) : sent.data.length === 0 ? (
				<p className="text-[13px]/[18px] text-ink-3">
					<Trans>Nothing sent yet. Only applications to employers that ask for them by email are sent for you.</Trans>
				</p>
			) : (
				<ul className="grid gap-2">
					{sent.data.map((item) => (
						<li key={item.id} className="flex flex-wrap items-center justify-between gap-2 card p-3">
							<div className="min-w-0">
								<p className="text-sm font-semibold [overflow-wrap:anywhere] text-ink">
									{item.listing.title} · {item.listing.company}
								</p>
								{item.sent && (
									<p className="text-[13px]/[18px] text-ink-2">
										<Trans>
											Sent to {item.sent.to} on {date(item.sent.at)}
										</Trans>
										{item.scores && (
											<>
												{" · "}
												<Trans>
													match {item.scores.match}, format {item.scores.format}
												</Trans>
											</>
										)}
									</p>
								)}
							</div>
							{item.sent?.replyAt ? (
								<Badge variant="accent">
									<Trans>Replied {date(item.sent.replyAt)}</Trans>
								</Badge>
							) : item.sent?.followUpAt ? (
								<Badge variant="info">
									<Trans>Followed up {date(item.sent.followUpAt)}</Trans>
								</Badge>
							) : (
								<Badge variant="neutral">
									<Trans>Waiting for a reply</Trans>
								</Badge>
							)}
						</li>
					))}
				</ul>
			)}
		</>
	);
}

export function SendingSection() {
	const settings = useQuery(orpc.autopilot.settings.get.queryOptions({ input: {} }));
	return (
		<>
			<SectionHeading id="autopilot-sending">
				<Trans>Sending, follow-ups and design</Trans>
			</SectionHeading>
			<div className="card p-4 sm:p-5">
				{settings.isPending ? (
					<CareerLoading />
				) : settings.isError ? (
					<CareerLoadError onRetry={() => void settings.refetch()} />
				) : (
					<SendingPanel key={settingsKey(settings.data)} saved={settings.data} />
				)}
			</div>
		</>
	);
}

const settingsKey = (settings: AutopilotSettings) => `${settings.autoSend.minMatch}:${settings.autoSend.minFormat}`;
