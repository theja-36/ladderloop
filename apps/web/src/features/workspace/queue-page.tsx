import type { ApplicationPacket } from "@reactive-resume/schema/applications/autofill";
import type {
	QueueBlocker,
	QueueItem,
	QueueOverview,
	QueueRefusal,
	QueueWarning,
} from "@reactive-resume/schema/applications/queue";
import { Trans, useLingui } from "@lingui/react/macro";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { QUEUE_LIMITS } from "@reactive-resume/schema/applications/queue";
import { Badge } from "@reactive-resume/ui/components/badge";
import { Button } from "@reactive-resume/ui/components/button";
import { Checkbox } from "@reactive-resume/ui/components/checkbox";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@reactive-resume/ui/components/dialog";
import { EmptyState } from "@reactive-resume/ui/components/empty-state";
import { toast } from "@reactive-resume/ui/components/toast";
import { APP_NAME as appName } from "@reactive-resume/utils/brand";
import { instantDate } from "./format";
import { Boundary } from "./parts";
import { Doodle } from "@/components/art/doodle";
import { Stamp } from "@/components/art/stamp";
import { Page, PageBody, RootHeader } from "@/components/calm/page";
import { SectionHeading } from "@/components/calm/section-heading";
import { SectionNav } from "@/components/calm/section-nav";
import { applicationDetailQueryOptions, applicationsListQueryOptions } from "@/features/applications/queries";
import { CareerLoadError, CareerLoading } from "@/features/career/load-state";
import { PacketForm, PacketReady } from "@/features/career/workspace/application-packet";
import { monogram } from "@/features/discover/format";
import { toastError } from "@/libs/error-message";
import { client, orpc } from "@/libs/orpc/client";

function useReasons() {
	const { t } = useLingui();
	const blockers: Record<QueueBlocker, string> = {
		"no-resume": t`No resume chosen on the application.`,
		"no-address": t`No form address saved on the application.`,
		"not-saved": t`Already past Saved.`,
		"deadline-passed": t`The closing date has passed.`,
		"applied-at-address": t`You've already applied at this address.`,
	};
	const warnings: Record<QueueWarning, string> = {
		"manual-site": t`The helper has no field list for this site: copy it by hand.`,
		"no-letter": t`No cover letter chosen.`,
		"applied-same-role": t`You've already applied for a role with this title at this employer.`,
	};
	const refusals: Record<QueueRefusal, string> = {
		"not-found": t`That application couldn't be found.`,
		"not-saved": t`Only applications still in Saved can be queued.`,
		queued: t`That posting is already in the queue.`,
		full: t`The queue is full.`,
		"applied-at-address": t`You've already applied at that address.`,
	};
	return { blockers, warnings, refusals };
}

const host = (address: string | null) => {
	try {
		return address ? new URL(address).host : "";
	} catch {
		return "";
	}
};

function AddApplications({ queued }: { queued: ReadonlySet<string> }) {
	const { t } = useLingui();
	const { refusals } = useReasons();
	const applications = useQuery(applicationsListQueryOptions());
	const [chosen, setChosen] = useState<string[]>([]);
	const [refused, setRefused] = useState<{ name: string; reason: QueueRefusal }[]>([]);
	const choices = (applications.data ?? []).filter(
		(application) => application.status === "saved" && !queued.has(application.id),
	);
	const add = useMutation({
		...orpc.applications.queue.add.mutationOptions(),
		onSuccess: (result) => {
			setRefused(
				result.refused.map((entry) => {
					const application = applications.data?.find((row) => row.id === entry.applicationId);
					return {
						name: application ? `${application.role} · ${application.company}` : "",
						reason: entry.reason,
					};
				}),
			);
			setChosen([]);
		},
		onError: (error) => toastError(error, t`Couldn't add those. Try again.`),
	});

	return (
		<section aria-label={t`Add to the queue`} className="mt-5 grid gap-3 card p-4">
			{applications.isPending ? (
				<CareerLoading />
			) : applications.isError ? (
				<CareerLoadError onRetry={() => void applications.refetch()} />
			) : choices.length === 0 ? (
				<p className="text-sm text-ink-2">
					<Trans>Every saved application is queued, or none is saved yet.</Trans>{" "}
					<Link to="/dashboard/applications" className="font-medium text-accent-text">
						<Trans>Open your pipeline</Trans>
					</Link>
				</p>
			) : (
				<>
					<fieldset className="grid max-h-72 gap-1 overflow-y-auto">
						<legend className="pb-1.5 text-[13px]/[18px] font-medium text-ink-2">
							<Trans>Saved applications</Trans>
						</legend>
						{choices.map((application) => (
							<label
								key={application.id}
								htmlFor={`queue-${application.id}`}
								className="flex items-center gap-3 py-1.5"
							>
								<Checkbox
									id={`queue-${application.id}`}
									checked={chosen.includes(application.id)}
									onCheckedChange={(checked) =>
										setChosen(checked ? [...chosen, application.id] : chosen.filter((id) => id !== application.id))
									}
								/>
								<span className="min-w-0 text-sm [overflow-wrap:anywhere] text-ink">
									{application.role} · {application.company}
								</span>
							</label>
						))}
					</fieldset>
					<Button
						className="w-fit"
						disabled={chosen.length === 0 || chosen.length > QUEUE_LIMITS.items}
						loading={add.isPending}
						onClick={() => add.mutate({ applicationIds: chosen })}
					>
						<Trans>Add to queue</Trans>
					</Button>
				</>
			)}
			<ul role="status" className="grid gap-1 text-[13px]/[18px] text-warn-text empty:hidden">
				{refused.map((entry) => (
					<li key={`${entry.name}:${entry.reason}`} className="[overflow-wrap:anywhere]">
						{entry.name && `${entry.name}: `}
						{refusals[entry.reason]}
					</li>
				))}
			</ul>
		</section>
	);
}

type Dialogs = { kind: "review"; item: QueueItem } | { kind: "packet"; item: QueueItem; packet: ApplicationPacket };

function Review({ item, onDone }: { item: QueueItem; onDone: () => void }) {
	const { t } = useLingui();
	const queryClient = useQueryClient();
	const application = useQuery(applicationDetailQueryOptions(item.applicationId));
	if (application.isError) return <CareerLoadError onRetry={() => void application.refetch()} />;
	if (!application.data) return <CareerLoading />;
	return (
		<PacketForm
			application={application.data}
			initial={item.selection}
			onClose={onDone}
			approveOnly={async (selection, fingerprint) => {
				await client.applications.queue.approve({ itemId: item.id, selection, fingerprint, reviewed: true });
				await queryClient.invalidateQueries({ queryKey: orpc.applications.queue.overview.key() });
				toast.add({ type: "success", description: t`Approved. Take it when you're ready to fill the form.` });
				onDone();
			}}
		/>
	);
}

type CardProps = {
	item: QueueItem;
	paused: boolean;
	onReview: () => void;
	onTake: () => void;
	taking: boolean;
};

function Card({ item, paused, onReview, onTake, taking }: CardProps) {
	const { t } = useLingui();
	const { blockers, warnings } = useReasons();
	const remove = useMutation({
		...orpc.applications.queue.remove.mutationOptions(),
		onError: (error) => toastError(error, t`Couldn't remove it. Try again.`),
	});
	const states = {
		"needs-review": t`Needs review`,
		approved: t`Approved`,
		taken: t`Taken`,
		recorded: t`Recorded as sent`,
	};
	const ready = item.state === "approved" || item.state === "taken";
	const stopped = item.blockers.length > 0;
	const name = `${item.role} · ${item.company}`;

	return (
		<li aria-label={name} className="grid gap-2.5 card p-4">
			<div className="flex flex-wrap items-center justify-between gap-2">
				<div className="flex min-w-0 items-center gap-3">
					<Stamp seed={item.company} size={36}>
						{monogram(item.company)}
					</Stamp>
					<p className="min-w-0 t-heading [overflow-wrap:anywhere] text-ink">{name}</p>
				</div>
				<Badge variant={stopped ? "warn" : "neutral"}>{states[item.state]}</Badge>
			</div>
			{item.targetUrl && <p className="text-xs/4 [overflow-wrap:anywhere] text-ink-3">{host(item.targetUrl)}</p>}
			{(item.blockers.length > 0 || item.warnings.length > 0) && (
				<ul className="grid gap-1 text-[13px]/[18px]">
					{item.blockers.map((code) => (
						<li key={code} className="text-warn-text">
							{blockers[code]}
						</li>
					))}
					{item.warnings.map((code) => (
						<li key={code} className="text-ink-2">
							{warnings[code]}
						</li>
					))}
				</ul>
			)}
			<div className="flex flex-wrap items-center gap-x-3 gap-y-2">
				{item.state !== "recorded" && (
					<>
						{ready && (
							<Button size="sm" disabled={stopped || paused} loading={taking} onClick={onTake}>
								{item.state === "taken" ? <Trans>Open packet again</Trans> : <Trans>Take packet</Trans>}
							</Button>
						)}
						<Button size="sm" variant={ready ? "ghost" : "secondary"} disabled={stopped} onClick={onReview}>
							{ready ? <Trans>Review again</Trans> : <Trans>Review and approve</Trans>}
						</Button>
					</>
				)}
				<Link
					to="/dashboard/applications/$applicationId/{-$tab}"
					params={{ applicationId: item.applicationId, tab: item.state === "taken" ? "apply" : undefined }}
					className="text-[13px]/[18px] font-medium text-accent-text"
				>
					{item.state === "taken" ? <Trans>Record it as sent</Trans> : <Trans>Open application</Trans>}
				</Link>
				{item.state === "taken" && item.targetUrl && (
					<a
						href={item.targetUrl}
						target="_blank"
						rel="noreferrer"
						className="text-[13px]/[18px] font-medium text-accent-text"
					>
						<Trans>Open the form</Trans>
					</a>
				)}
				<Button size="sm" variant="ghost" loading={remove.isPending} onClick={() => remove.mutate({ itemId: item.id })}>
					<Trans>Remove</Trans>
				</Button>
			</div>
		</li>
	);
}

function Log({ events }: { events: QueueOverview["events"] }) {
	const { i18n, t } = useLingui();
	const actions = {
		added: t`Added`,
		approved: t`Approved`,
		taken: t`Taken`,
		removed: t`Removed`,
		paused: t`Queue paused`,
		resumed: t`Queue resumed`,
	};
	if (events.length === 0) return null;
	return (
		<details className="mt-6 card p-4">
			<summary className="cursor-pointer text-[13px]/[18px] font-medium text-accent-text">
				<Trans>What happened</Trans>
			</summary>
			<ul className="mt-2 grid divide-y divide-line">
				{events.map((event) => (
					<li key={event.id} className="flex flex-wrap justify-between gap-x-3 py-1.5 text-[13px]/[18px] text-ink-2">
						<span className="min-w-0 [overflow-wrap:anywhere]">
							{[actions[event.action], event.label].filter(Boolean).join(": ")}
						</span>
						<span className="text-ink-3">{instantDate(event.at.toISOString(), i18n.locale)}</span>
					</li>
				))}
			</ul>
		</details>
	);
}

/** Several applications lined up, each approved and taken one at a time. There is no submit. */
export function ApplicationQueuePage() {
	const { t } = useLingui();
	const queryClient = useQueryClient();
	const overview = useQuery(orpc.applications.queue.overview.queryOptions({ input: {} }));
	const [dialog, setDialog] = useState<Dialogs | null>(null);
	const pause = useMutation({
		...orpc.applications.queue.pause.mutationOptions(),
		onError: (error) => toastError(error, t`Couldn't change the queue. Try again.`),
	});
	const take = useMutation({
		mutationFn: async (item: QueueItem) => ({
			item,
			packet: await client.applications.queue.take({ itemId: item.id }),
		}),
		onSuccess: ({ item, packet }) => setDialog({ kind: "packet", item, packet }),
		onError: (error) => toastError(error, t`Couldn't take that packet. Review it again.`, { allowServerMessage: true }),
		onSettled: () => queryClient.invalidateQueries({ queryKey: orpc.applications.queue.overview.key() }),
	});
	const items = overview.data?.items ?? [];
	const open = items.filter((item) => item.state !== "recorded");
	const done = items.filter((item) => item.state === "recorded");
	const paused = overview.data?.paused ?? false;
	const taken = overview.data?.takenToday ?? 0;
	const limit = overview.data?.takenPerDay ?? QUEUE_LIMITS.takenPerDay;
	const card = (item: QueueItem) => (
		<Card
			key={item.id}
			item={item}
			paused={paused}
			taking={take.isPending && take.variables?.id === item.id}
			onReview={() => setDialog({ kind: "review", item })}
			onTake={() => take.mutate(item)}
		/>
	);

	return (
		<Page>
			<PageBody>
				<SectionNav section="applications" />
				<RootHeader
					art={<Doodle name="paperclip" width={64} />}
					title={<Trans>Application queue</Trans>}
					subtitle={<Trans>Line applications up, approve each one, then fill them yourself.</Trans>}
				/>
				<Boundary className="mt-4">
					<Trans>
						{appName} submits nothing: no site has permitted it to. You approve each packet, take it, fill the form (the
						browser helper can fill Greenhouse, Lever and Ashby fields) and press submit yourself.
					</Trans>
				</Boundary>
				{overview.isPending ? (
					<CareerLoading />
				) : overview.isError ? (
					<CareerLoadError onRetry={() => void overview.refetch()} />
				) : (
					<>
						<div className="mt-4 flex flex-wrap items-center justify-between gap-3">
							<p role="status" className="text-[13px]/[18px] text-ink-2">
								<Trans>
									Taken in the last day: {taken} of {limit}
								</Trans>
								{paused && (
									<>
										{" · "}
										<Trans>Paused: nothing can be taken.</Trans>
									</>
								)}
							</p>
							<Button
								size="sm"
								variant="secondary"
								loading={pause.isPending}
								onClick={() => pause.mutate({ paused: !paused })}
							>
								{paused ? <Trans>Resume queue</Trans> : <Trans>Pause queue</Trans>}
							</Button>
						</div>
						<AddApplications queued={new Set(items.map((item) => item.applicationId))} />
						<SectionHeading>
							<Trans>In the queue</Trans>
						</SectionHeading>
						{open.length === 0 ? (
							<EmptyState variant="compact" title={<Trans>Nothing is queued.</Trans>} />
						) : (
							<ul data-stagger aria-label={t`In the queue`} className="grid gap-3">
								{open.map(card)}
							</ul>
						)}
						{done.length > 0 && (
							<>
								<SectionHeading>
									<Trans>Done</Trans>
								</SectionHeading>
								<ul data-stagger aria-label={t`Done`} className="grid gap-3">
									{done.map(card)}
								</ul>
							</>
						)}
						<Log events={overview.data.events} />
					</>
				)}
				<Dialog open={dialog !== null} onOpenChange={(value) => !value && setDialog(null)}>
					<DialogContent closeLabel={t`Close`} className="max-h-[85svh] overflow-y-auto sm:max-w-[560px]">
						<DialogHeader>
							<DialogTitle>{dialog && `${dialog.item.role} · ${dialog.item.company}`}</DialogTitle>
						</DialogHeader>
						{dialog?.kind === "review" && <Review item={dialog.item} onDone={() => setDialog(null)} />}
						{dialog?.kind === "packet" && <PacketReady packet={dialog.packet} />}
					</DialogContent>
				</Dialog>
			</PageBody>
		</Page>
	);
}
