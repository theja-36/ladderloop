import type { AutopilotCounts, AutopilotItem, AutopilotRunResult } from "@reactive-resume/schema/autopilot";
import { t } from "@lingui/core/macro";
import { useLingui } from "@lingui/react";
import { Plural, Trans } from "@lingui/react/macro";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { Badge } from "@reactive-resume/ui/components/badge";
import { Button, buttonVariants } from "@reactive-resume/ui/components/button";
import { EmptyState } from "@reactive-resume/ui/components/empty-state";
import { Icon } from "@reactive-resume/ui/components/icon";
import { SegmentedControl, SegmentedControlItem } from "@reactive-resume/ui/components/segmented-control";
import { cn } from "@reactive-resume/utils/style";
import { ItemDetail } from "./item-detail";
import { itemsForView, pendingProposals, remainingWork, type InboxView } from "./logic";
import { SendingSection, SentList } from "./sent-list";
import { AutopilotSettingsPanel } from "./settings-panel";
import { Doodle } from "@/components/art/doodle";
import { Stamp } from "@/components/art/stamp";
import { Page, PageBody, RootHeader } from "@/components/calm/page";
import { SectionHeading } from "@/components/calm/section-heading";
import { SectionNav } from "@/components/calm/section-nav";
import { CareerLoadError, CareerLoading } from "@/features/career/load-state";
import { monogram } from "@/features/discover/format";
import { toastError } from "@/libs/error-message";
import { orpc } from "@/libs/orpc/client";

/** Why a run did nothing, in words. The API gives a short reason code. */
export function skipText(reason: string | null): string {
	switch (reason) {
		case "off":
			return t`Autopilot is off.`;
		case "paused":
			return t`Autopilot is paused. Resume it to prepare anything.`;
		case "quiet-hours":
			return t`It is inside your quiet hours.`;
		case "daily-limit":
			return t`You have reached today's limit.`;
		case "rate-limited":
			return t`It already looked a moment ago. Try again in about ten minutes.`;
		default:
			return t`Nothing was prepared this time.`;
	}
}

function runText(result: AutopilotRunResult): string {
	if (result.status === "skipped") return skipText(result.reason);
	if (result.prepared === 0 && result.needsInput === 0)
		return t`Looked at ${result.considered} listings. Nothing new matched your settings.`;
	return t`Prepared ${result.prepared}, ${result.needsInput} need your input. Nothing has been sent.`;
}

/** On, paused or off, today's numbers, the kill switch and Run now. */
function StatusCard({ counts, onSettings }: { counts: AutopilotCounts; onSettings: () => void }) {
	const { i18n } = useLingui();
	const queryClient = useQueryClient();
	const refresh = () => queryClient.invalidateQueries({ queryKey: orpc.autopilot.key() });
	const pause = useMutation({
		...orpc.autopilot.pause.mutationOptions(),
		onSuccess: refresh,
		onError: (error) => toastError(error, t`Couldn't pause autopilot. Try again.`),
	});
	const resume = useMutation({
		...orpc.autopilot.resume.mutationOptions(),
		onSuccess: refresh,
		onError: (error) => toastError(error, t`Couldn't resume autopilot. Try again.`),
	});
	const run = useMutation({
		...orpc.autopilot.runNow.mutationOptions(),
		onSuccess: refresh,
		onError: (error) => toastError(error, t`Couldn't look for matches. Try again.`),
	});
	const state = !counts.enabled ? "off" : counts.paused ? "paused" : "on";
	return (
		<section aria-labelledby="autopilot-status" className="grid gap-3 card p-4 sm:p-5">
			<div className="flex flex-wrap items-center justify-between gap-3">
				<div className="flex items-center gap-2">
					<h2 id="autopilot-status" className="font-display text-lg/6 font-bold text-ink">
						<Trans>Autopilot</Trans>
					</h2>
					<Badge
						variant={state === "on" ? "solid" : state === "paused" ? "warn" : "neutral"}
						data-testid="autopilot-state"
					>
						{state === "on" ? <Trans>On</Trans> : state === "paused" ? <Trans>Paused</Trans> : <Trans>Off</Trans>}
					</Badge>
				</div>
				<div className="flex flex-wrap items-center gap-2">
					{state === "on" && (
						<Button variant="secondary" size="sm" loading={pause.isPending} onClick={() => pause.mutate({})}>
							<Icon name="pause" />
							<Trans>Pause autopilot</Trans>
						</Button>
					)}
					{state === "paused" && (
						<Button size="sm" loading={resume.isPending} onClick={() => resume.mutate({})}>
							<Icon name="play" />
							<Trans>Resume autopilot</Trans>
						</Button>
					)}
					{state === "on" && (
						<Button variant="secondary" size="sm" loading={run.isPending} onClick={() => run.mutate({})}>
							<Trans>Look for matches now</Trans>
						</Button>
					)}
					{state === "off" && (
						<Button size="sm" onClick={onSettings}>
							<Trans>Set it up</Trans>
						</Button>
					)}
				</div>
			</div>
			<p className="text-sm/6 text-ink-2">
				{state === "off" ? (
					<Trans>
						Autopilot is off. When you turn it on it looks at new listings that match your saved searches, writes draft
						letters from your own saved facts and lines up a packet for each. It starts from that moment, not from
						listings seen earlier.
					</Trans>
				) : state === "paused" ? (
					<Trans>
						Paused: nothing is prepared and no notice is written until you resume. Packets already prepared are still
						here.
					</Trans>
				) : (
					<Trans>
						Prepared today: {counts.preparedToday} of {counts.maxPerDay}. {counts.remainingToday} left for today.
					</Trans>
				)}
			</p>
			{counts.lastRunAt && state !== "off" && (
				<p className="text-[13px]/[18px] text-ink-3">
					<Trans>Last looked {new Date(counts.lastRunAt).toLocaleString(i18n.locale)}.</Trans>
				</p>
			)}
			<div aria-live="polite" className="text-[13px]/[18px] text-ink-2">
				{run.data && <p data-testid="autopilot-run-result">{runText(run.data)}</p>}
			</div>
		</section>
	);
}

function ItemRow({ item, selected, onOpen }: { item: AutopilotItem; selected: boolean; onOpen: () => void }) {
	const work = remainingWork(item);
	return (
		<li>
			<button
				type="button"
				onClick={onOpen}
				aria-current={selected || undefined}
				className={cn(
					"grid w-full grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 rounded-2xl border-[1.5px] bg-raised p-3 text-start transition-[border-color,background-color] duration-(--d1) hover:bg-sunken focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink dark:bg-surface",
					selected ? "border-outline bg-accent-soft" : "border-line",
				)}
			>
				<Stamp seed={item.listing.company} size={40}>
					{monogram(item.listing.company)}
				</Stamp>
				<span className="grid min-w-0 gap-0.5">
					<span className="font-display text-base/5 font-bold [overflow-wrap:anywhere] text-ink">
						{item.listing.title}
					</span>
					<span className="text-[13px]/[18px] [overflow-wrap:anywhere] text-ink-2">
						{[item.listing.company, item.listing.place].filter(Boolean).join(" · ")}
					</span>
				</span>
				<span className="col-start-2 flex flex-wrap items-center gap-1">
					<Badge variant={item.state === "needs-input" ? "warn" : "accent"}>
						{item.state === "needs-input" ? <Trans>Needs your input</Trans> : <Trans>Ready to review</Trans>}
					</Badge>
					{work.questions > 0 && (
						<Badge variant="outline">
							<Plural value={work.questions} one="# question" other="# questions" />
						</Badge>
					)}
					{pendingProposals(item).length > 0 && (
						<Badge variant="outline">
							<Plural value={pendingProposals(item).length} one="# draft" other="# drafts" />
						</Badge>
					)}
				</span>
			</button>
		</li>
	);
}

/** "Review next": the oldest item that needs a decision, one at a time. Read only; approval is on the queue. */
function ReviewNext({ onStop }: { onStop: () => void }) {
	const next = useQuery({ ...orpc.autopilot.reviewNext.queryOptions({ input: {} }), refetchOnWindowFocus: false });
	return (
		<section aria-labelledby="review-next" className="grid gap-3">
			<div className="flex flex-wrap items-center justify-between gap-2">
				<h2 id="review-next" className="font-display text-lg/6 font-bold text-ink">
					<Trans>Review next</Trans>
				</h2>
				<Button variant="ghost" size="sm" onClick={onStop}>
					<Trans>Stop reviewing</Trans>
				</Button>
			</div>
			{next.isPending ? (
				<CareerLoading />
			) : next.isError ? (
				<CareerLoadError onRetry={() => void next.refetch()} />
			) : next.data.item === null ? (
				<EmptyState
					art={<Doodle name="paperclip" width={72} />}
					title={<Trans>Nothing is waiting for a decision.</Trans>}
					description={
						<Trans>
							Packets that are ready are approved one at a time on the queue. Nothing is sent until you do it.
						</Trans>
					}
					action={
						<Link to="/dashboard/applications/queue" className={buttonVariants({ size: "sm" })}>
							<Trans>Open the queue</Trans>
						</Link>
					}
				/>
			) : (
				<>
					<p role="status" className="text-[13px]/[18px] text-ink-3">
						<Plural
							value={next.data.remaining}
							one="# item waiting for you, oldest first."
							other="# items waiting for you, oldest first."
						/>
					</p>
					<ItemDetail key={next.data.item.id} item={next.data.item} />
				</>
			)}
		</section>
	);
}

const VIEW_ORDER: InboxView[] = ["ready", "needs-input", "proposals"];

export function AutopilotPage() {
	const counts = useQuery(orpc.autopilot.counts.queryOptions({ input: {} }));
	const inbox = useQuery(orpc.autopilot.inbox.queryOptions({ input: { limit: 50 } }));
	const [view, setView] = useState<InboxView>("ready");
	const [selectedId, setSelectedId] = useState<string | null>(null);
	const [reviewing, setReviewing] = useState(false);
	const [settingsOpen, setSettingsOpen] = useState(false);

	const items = inbox.data ?? [];
	const shown = itemsForView(items, view);
	const selected = items.find((item) => item.id === selectedId && item.state !== "dismissed") ?? null;
	const label = (value: InboxView) =>
		value === "ready" ? t`Ready to send` : value === "needs-input" ? t`Needs your input` : t`Drafts to review`;
	const count = (value: InboxView) =>
		counts.data
			? { ready: counts.data.ready, "needs-input": counts.data.needsInput, proposals: counts.data.proposalsPending }[
					value
				]
			: null;
	const waiting = (counts.data?.needsInput ?? 0) + (counts.data?.proposalsPending ?? 0);
	const showSettings = settingsOpen || counts.data?.enabled === false;

	return (
		<Page>
			<PageBody>
				<SectionNav section="applications" />
				<RootHeader
					art={<Doodle name="paperclip" width={64} />}
					title={<Trans>Autopilot</Trans>}
					subtitle={<Trans>Applications prepared for you, waiting for your say.</Trans>}
					actions={
						waiting > 0 && !reviewing ? (
							<Button size="sm" onClick={() => setReviewing(true)}>
								<Trans>Review next</Trans>
							</Button>
						) : undefined
					}
				/>
				<p
					role="note"
					className="mt-4 flex items-start gap-2.5 rounded-xl border-[1.5px] border-outline bg-sunken px-3.5 py-3 text-[13px]/[19px] text-ink-2"
				>
					<Icon name="info" size={16} className="mt-px shrink-0 text-ink-3" />
					<span>
						<Trans>
							LadderLoop prepares, you send. Autopilot finds matches and drafts the packet from your own saved facts. It
							never sends an application, signs in anywhere, or answers visa, work-authorisation or sensitive questions.
							You approve each packet yourself, one at a time, on the queue.
						</Trans>
					</span>
				</p>

				<div className="mt-4 grid gap-4">
					{counts.isPending ? (
						<CareerLoading />
					) : counts.isError ? (
						<CareerLoadError onRetry={() => void counts.refetch()} />
					) : (
						<StatusCard counts={counts.data} onSettings={() => setSettingsOpen(true)} />
					)}
				</div>

				{reviewing ? (
					<div className="mt-6">
						<ReviewNext onStop={() => setReviewing(false)} />
					</div>
				) : (
					<>
						<SectionHeading>
							<Trans>Your inbox</Trans>
						</SectionHeading>
						<SegmentedControl
							className="max-w-full"
							aria-label={t`Which items`}
							value={view}
							onValueChange={(value) => {
								setView(value as InboxView);
								setSelectedId(null);
							}}
						>
							{VIEW_ORDER.map((value) => (
								<SegmentedControlItem key={value} value={value}>
									{label(value)}
									{count(value) ? <span className="font-mono text-xs">{count(value)}</span> : null}
								</SegmentedControlItem>
							))}
						</SegmentedControl>

						<div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)] lg:items-start">
							<div className={cn("min-w-0", selected && "max-lg:hidden")}>
								{inbox.isPending ? (
									<CareerLoading />
								) : inbox.isError ? (
									<CareerLoadError onRetry={() => void inbox.refetch()} />
								) : shown.length === 0 ? (
									<EmptyState
										variant="compact"
										title={
											view === "ready" ? (
												counts.data?.enabled ? (
													<Trans>Nothing is ready yet. New matches appear here once autopilot has prepared them.</Trans>
												) : (
													<Trans>Nothing is ready yet. Autopilot is off, so nothing is being prepared.</Trans>
												)
											) : view === "needs-input" ? (
												<Trans>Nothing needs your input.</Trans>
											) : (
												<Trans>No drafts are waiting for you.</Trans>
											)
										}
									/>
								) : (
									<ul data-stagger aria-label={label(view)} className="grid gap-2.5">
										{shown.map((item) => (
											<ItemRow
												key={item.id}
												item={item}
												selected={item.id === selected?.id}
												onOpen={() => setSelectedId(item.id)}
											/>
										))}
									</ul>
								)}
							</div>
							<div className="min-w-0">
								{selected ? (
									<div className="grid gap-3">
										<Button variant="ghost" size="sm" className="w-fit lg:hidden" onClick={() => setSelectedId(null)}>
											<Icon name="arrow-left" />
											<Trans>Back to the list</Trans>
										</Button>
										<ItemDetail item={selected} onDismissed={() => setSelectedId(null)} />
									</div>
								) : (
									shown.length > 0 && (
										<p className="rounded-2xl border-[1.5px] border-dashed border-line-2 p-6 text-center text-sm/6 text-ink-3 max-lg:hidden">
											<Trans>Choose an item to read what was prepared and why.</Trans>
										</p>
									)
								)}
							</div>
						</div>
					</>
				)}

				<SectionHeading
					id="autopilot-settings"
					action={
						counts.data?.enabled !== false && (
							<button type="button" aria-expanded={showSettings} onClick={() => setSettingsOpen((open) => !open)}>
								{showSettings ? <Trans>Hide</Trans> : <Trans>Show</Trans>}
							</button>
						)
					}
				>
					<Trans>Autopilot settings</Trans>
				</SectionHeading>
				{showSettings ? (
					<div className="card p-4 sm:p-5">
						<AutopilotSettingsPanel />
					</div>
				) : (
					<p className="text-[13px]/[18px] text-ink-3">
						<Trans>Daily limit, strength, kinds of role, countries, quiet hours and excluded employers.</Trans>
					</p>
				)}

				<SendingSection />
				<SentList />
			</PageBody>
		</Page>
	);
}
