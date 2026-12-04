import type { SavedSearchNotify } from "@reactive-resume/schema/listings";
import { t } from "@lingui/core/macro";
import { Plural, Trans } from "@lingui/react/macro";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Badge } from "@reactive-resume/ui/components/badge";
import { Button, buttonVariants } from "@reactive-resume/ui/components/button";
import { NativeSelect } from "@reactive-resume/ui/components/native-select";
import { APP_NAME as appName } from "@reactive-resume/utils/brand";
import { cn } from "@reactive-resume/utils/style";
import { SettingsSection } from "./section";
import { Doodle } from "@/components/art/doodle";
import { InstantAlertNote } from "@/features/autopilot/instant-note";
import { CareerLoadError, CareerLoading } from "@/features/career/load-state";
import { DigestEmail, EmployerPreferences } from "@/features/discover/discover-page";
import { toastError } from "@/libs/error-message";
import { orpc } from "@/libs/orpc/client";

/** One line of status the page states as a fact about this environment, with a tone the eye can find. */
function Status({ ok, children }: { ok: boolean; children: React.ReactNode }) {
	return (
		<li className="flex items-start gap-2.5 text-sm/5">
			<span aria-hidden="true" className={cn("mt-1.5 size-2 shrink-0 rounded-full", ok ? "bg-accent" : "bg-ink-3")} />
			<span className="text-ink-2">{children}</span>
		</li>
	);
}

function SavedSearchAlerts() {
	const queryClient = useQueryClient();
	const list = useQuery(orpc.discover.savedSearches.list.queryOptions({ input: {} }));
	const refresh = () => queryClient.invalidateQueries({ queryKey: orpc.discover.savedSearches.key() });
	const update = useMutation({
		...orpc.discover.savedSearches.update.mutationOptions(),
		onSuccess: refresh,
		onError: (error) => toastError(error, t`Couldn't update this search. Try again.`),
	});
	const remove = useMutation({
		...orpc.discover.savedSearches.delete.mutationOptions(),
		onSuccess: refresh,
		onError: (error) => toastError(error, t`Couldn't delete this search. Try again.`),
	});
	if (list.isPending) return <CareerLoading />;
	if (list.isError) return <CareerLoadError onRetry={() => void list.refetch()} />;
	if (list.data.length === 0)
		return (
			<div className="flex flex-col gap-4 card p-5 text-sm/6 text-ink-2 sm:flex-row sm:items-center sm:gap-5">
				<Doodle name="globe" width={64} motion="land" className="shrink-0 max-sm:hidden" />
				<div className="grid gap-3">
					<p>
						<Trans>
							No saved searches yet. Set filters in Discover and save them, then choose here how often a summary of new
							matches is written for you.
						</Trans>
					</p>
					<Link to="/dashboard/discover" className={cn(buttonVariants({ variant: "secondary", size: "sm" }), "w-fit")}>
						<Trans>Open Discover</Trans>
					</Link>
				</div>
			</div>
		);
	return (
		<div className="grid gap-3">
			<ul data-stagger className="grid gap-2.5">
				{list.data.map((search) => (
					<li key={search.id} className="grid gap-2 card p-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
						<div className="grid min-w-0 gap-0.5">
							<span className="flex flex-wrap items-center gap-2 text-sm font-medium [overflow-wrap:anywhere] text-ink">
								{search.name}
								{search.pausedAt && (
									<Badge variant="neutral">
										<Trans>Paused</Trans>
									</Badge>
								)}
							</span>
							<span className="text-[13px]/[18px] text-ink-3">
								{search.lastRunAt ? t`Last checked ${new Date(search.lastRunAt).toLocaleString()}` : t`Not checked yet`}
							</span>
						</div>
						<div className="flex flex-wrap items-center gap-2">
							<label className="sr-only" htmlFor={`alerts-notify-${search.id}`}>
								<Trans>Summary for {search.name}</Trans>
							</label>
							<NativeSelect
								id={`alerts-notify-${search.id}`}
								className="h-9 w-auto text-[13px]"
								value={search.notify}
								onChange={(event) => update.mutate({ id: search.id, notify: event.target.value as SavedSearchNotify })}
							>
								<option value="off">{t`No summary`}</option>
								<option value="instant">{t`Instant alert`}</option>
								<option value="daily">{t`Daily summary`}</option>
								<option value="weekly">{t`Weekly summary`}</option>
							</NativeSelect>
							<Button
								variant="ghost"
								size="sm"
								onClick={() => update.mutate({ id: search.id, paused: !search.pausedAt })}
							>
								{search.pausedAt ? <Trans>Resume</Trans> : <Trans>Pause</Trans>}
							</Button>
							<Button variant="ghost" size="sm" onClick={() => remove.mutate({ id: search.id })}>
								<Trans>Delete</Trans>
							</Button>
						</div>
					</li>
				))}
			</ul>
			<InstantAlertNote />
		</div>
	);
}

function HowChecking() {
	const coverage = useQuery(orpc.discover.coverage.queryOptions({ input: {} }));
	if (coverage.isPending) return <CareerLoading />;
	if (coverage.isError) return <CareerLoadError onRetry={() => void coverage.refetch()} />;
	const data = coverage.data;
	return (
		<ul className="grid gap-2.5">
			<Status ok={data.liveTotal > 0}>
				{data.liveTotal > 0 ? (
					<Plural value={data.liveTotal} one="# live listing is held." other="# live listings are held." />
				) : (
					<Trans>
						No live listings are held, so there is nothing to alert you about yet. That is a coverage gap, not a sign
						that nothing is out there.
					</Trans>
				)}
			</Status>
			<Status ok={data.schedulerEnabled}>
				{data.schedulerEnabled ? (
					<Trans>A background worker is running and reads approved sources on their own schedule.</Trans>
				) : (
					<Trans>
						No background worker is running in this environment, so nothing is checked on a schedule. Continuous
						checking happens only in a deployed service.
					</Trans>
				)}
			</Status>
			<Status ok={data.fetchEnabled}>
				{data.fetchEnabled ? (
					<Trans>Reading sources is switched on by the operator. A source is still read only if it is approved.</Trans>
				) : (
					<Trans>Reading job sources is switched off by the operator.</Trans>
				)}
			</Status>
			<Status ok={false}>
				<Trans>
					Sample listings never produce a summary or an email, so sample data never looks like a live alert.
				</Trans>
			</Status>
		</ul>
	);
}

/** Where alerts come from, who gets them and how to stop them. Everything here is private to the signed-in person. */
export function AlertsSettings() {
	return (
		<>
			<SettingsSection
				title={<Trans>Saved searches</Trans>}
				description={
					<Trans>A summary is written for you inside the app when a saved search has new live listings.</Trans>
				}
			>
				<SavedSearchAlerts />
			</SettingsSection>

			<SettingsSection
				title={<Trans>Autopilot</Trans>}
				description={<Trans>Prepares applications for you to review. It never sends them.</Trans>}
			>
				<div className="grid gap-3 card p-4 text-sm/6 text-ink-2 sm:flex sm:items-center sm:justify-between">
					<p className="max-w-[52ch]">
						<Trans>
							Autopilot is off until you turn it on, and starts from that moment. Its choices, daily limit and pause
							switch are on its own page.
						</Trans>
					</p>
					<Link to="/dashboard/autopilot" className={cn(buttonVariants({ variant: "secondary", size: "sm" }), "w-fit")}>
						<Trans>Open Autopilot</Trans>
					</Link>
				</div>
			</SettingsSection>

			<SettingsSection title={<Trans>Email</Trans>}>
				<DigestEmail />
				<p className="pt-2 text-[13px]/[18px] text-ink-3">
					<Trans>Email is off until you switch it on and your address is verified. {appName} sends nothing else.</Trans>
				</p>
			</SettingsSection>

			<SettingsSection
				title={<Trans>Employers you follow or hide</Trans>}
				description={
					<Trans>
						Following moves an employer's roles to the top of your lists. It does not send alerts or check anything on
						its own. Hiding keeps its roles out of your lists until you undo it. Only you can see these choices.
					</Trans>
				}
			>
				<EmployerPreferences />
				<p className="pt-2 text-[13px]/[18px] text-ink-3">
					<Trans>Follow or hide an employer from any listing in Discover.</Trans>
				</p>
			</SettingsSection>

			<SettingsSection title={<Trans>How checking works here</Trans>}>
				<HowChecking />
			</SettingsSection>
		</>
	);
}
